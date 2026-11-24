'use strict';
const crypto = require('crypto');
const { domainError } = require('./applicationIntegrityService');

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
function applicationIntent(req) {
  const jobId = req.params.jobId;
  const userId = req.user.userId || req.user.id;
  const jobVersionId = String(req.body?.jobVersionId || '').trim().toLowerCase();
  const bodyKey = String(req.body?.idempotencyId || '').trim().toLowerCase();
  const headerKey = String(req.headers['x-idempotency-key'] || '').trim().toLowerCase();
  const idempotencyId = bodyKey || headerKey;
  const cvDocumentId = String(req.body?.cvDocumentId || '').trim().toLowerCase();
  const buffer = req.file?.buffer;
  if (!UUID.test(jobVersionId) || !UUID.test(idempotencyId) || (bodyKey && headerKey && bodyKey !== headerKey)) {
    throw domainError('Debes enviar jobVersionId e idempotencyId UUID válidos.', 400, 'INVALID_APPLICATION_INTENT');
  }
  if (Boolean(buffer) === Boolean(cvDocumentId) || (cvDocumentId && !UUID.test(cvDocumentId))) {
    throw domainError('Usa tu CV guardado o adjunta un archivo. Elige una sola opción.', 400, 'AMBIGUOUS_CV_SOURCE');
  }
  const cv = buffer ? { sha256: crypto.createHash('sha256').update(buffer).digest('hex'), byteSize: buffer.length } : { cvDocumentId };
  const enrollmentKey = req.body?.internshipEnrollmentId;
  if (enrollmentKey !== undefined && (typeof enrollmentKey !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(enrollmentKey))) {
    throw domainError('Identificador de matrícula inválido.', 400, 'INVALID_INTERNSHIP_ENROLLMENT');
  }
  const requestHash = crypto.createHash('sha256').update(JSON.stringify({
    jobId, jobVersionId, cv, ...(enrollmentKey ? { enrollmentKey } : {}),
  })).digest('hex');
  return { jobId, userId, jobVersionId, idempotencyId, cvDocumentId: cvDocumentId || null, requestHash, enrollmentKey };
}

function assertSameIntent(row, intent) {
  if (row.userId !== intent.userId || row.jobId !== intent.jobId || row.jobVersionId !== intent.jobVersionId || row.requestHash !== intent.requestHash) {
    throw domainError('La clave de intención ya corresponde a otra petición.', 409, 'IDEMPOTENCY_CONFLICT');
  }
}

async function beginApplicationAttempt(db, intent) {
  let existing = await db.applicationAttempt.findUnique({ where: { id: intent.idempotencyId } });
  if (!existing) {
    try {
      await db.applicationAttempt.create({ data: {
        id: intent.idempotencyId, userId: intent.userId, jobId: intent.jobId,
        jobVersionId: intent.jobVersionId, requestHash: intent.requestHash, state: 'PENDING',
      } });
      return null;
    } catch (error) {
      if (error.code !== 'P2002') throw error;
      existing = await db.applicationAttempt.findUnique({ where: { id: intent.idempotencyId } });
      if (!existing) throw error;
    }
  }
  assertSameIntent(existing, intent);
  const application = await db.application.findUnique({ where: { idempotencyId: intent.idempotencyId } });
  if (application) {
    assertSameIntent(application, intent);
    await db.applicationAttempt.update({ where: { id: intent.idempotencyId }, data: { state: 'SUCCEEDED', applicationId: application.id, errorCode: null } });
    return application;
  }
  throw domainError('La intención está en proceso o requiere reconciliación. Consulta su estado antes de crear otra.',
    existing.state === 'UNKNOWN' ? 503 : 409,
    existing.state === 'FAILED' ? 'APPLICATION_ATTEMPT_FAILED' : 'APPLICATION_ATTEMPT_PENDING');
}

async function readApplicationAttempt(db, { idempotencyId, userId, jobId }) {
  if (!UUID.test(String(idempotencyId)) || !jobId) throw domainError('Debes enviar una intención UUID y jobId.', 400, 'INVALID_APPLICATION_INTENT');
  const attempt = await db.applicationAttempt.findUnique({ where: { id: idempotencyId } });
  if (!attempt || attempt.userId !== userId || attempt.jobId !== jobId) {
    // UNKNOWN no confirma ausencia: el cliente conserva la misma intención.
    return { state: 'UNKNOWN' };
  }
  const application = await db.application.findUnique({ where: { idempotencyId } });
  if (application && application.userId === userId && application.jobId === jobId && application.requestHash === attempt.requestHash) {
    await db.applicationAttempt.update({ where: { id: idempotencyId }, data: { state: 'SUCCEEDED', applicationId: application.id, errorCode: null } });
    return { state: 'SUCCEEDED', applicationId: application.id };
  }
  return { state: ['PENDING', 'FAILED', 'UNKNOWN'].includes(attempt.state) ? attempt.state : 'UNKNOWN', ...(attempt.errorCode ? { errorCode: attempt.errorCode } : {}) };
}

// Cancelación explícita: Job serializa contra cualquier postulación todavía en vuelo.
async function reconcileApplicationAttempt(db,{idempotencyId,userId,jobId,jobVersionId}) {
  if (![idempotencyId,jobId,jobVersionId].every(value=>UUID.test(String(value||'')))) throw domainError('Identificadores de intención inválidos.',400,'INVALID_APPLICATION_INTENT');
  return db.$transaction(async tx=>{
    const jobs=await tx.$queryRaw`SELECT * FROM "Job" WHERE id = ${jobId} FOR UPDATE`;
    const job=jobs[0];if(!job)throw domainError('Oportunidad no encontrada.',404,'JOB_NOT_FOUND');
    const version=await tx.jobVersion.findFirst({where:{id:jobVersionId,jobId}});
    if(!version)throw domainError('Versión no encontrada.',404,'JOB_VERSION_NOT_FOUND');
    const existing=await tx.applicationAttempt.findUnique({where:{id:idempotencyId}});
    if(existing&&(existing.userId!==userId||existing.jobId!==jobId||existing.jobVersionId!==jobVersionId))throw domainError('Intención no encontrada.',404,'APPLICATION_ATTEMPT_NOT_FOUND');
    if(existing)await tx.$queryRaw`SELECT id FROM "ApplicationAttempt" WHERE id = ${idempotencyId} FOR UPDATE`;
    const application=await tx.application.findUnique({where:{idempotencyId}});
    if(application){
      if(application.userId!==userId||application.jobId!==jobId)throw domainError('Intención no encontrada.',404,'APPLICATION_ATTEMPT_NOT_FOUND');
      if(existing)await tx.applicationAttempt.update({where:{id:idempotencyId},data:{state:'SUCCEEDED',applicationId:application.id,errorCode:null}});
      return {state:'SUCCEEDED',applicationId:application.id};
    }
    const errorCode=job.currentVersionId!==jobVersionId?'JOB_VERSION_CHANGED':'APPLICATION_ATTEMPT_CANCELLED';
    const data={state:'FAILED',errorCode};
    if(existing)await tx.applicationAttempt.update({where:{id:idempotencyId},data});
    else await tx.applicationAttempt.create({data:{id:idempotencyId,userId,jobId,jobVersionId,requestHash:crypto.createHash('sha256').update(`cancelled:${userId}:${idempotencyId}`).digest('hex'),...data}});
    return {state:'FAILED',errorCode};
  });
}

module.exports = { applicationIntent, assertSameIntent, beginApplicationAttempt, readApplicationAttempt, reconcileApplicationAttempt };
