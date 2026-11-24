/**
 * src/services/auditService.js
 * Servicio centralizado de auditoría transaccional para los 15 eventos cerrados de trazabilidad (Tabla C4 de la tesis).
 *
 * Todos los métodos reciben un cliente o transacción de Prisma (`tx`) para garantizar que ningún cambio
 * crítico de estado quede sin su respectivo registro de auditoría en la misma transacción.
 */

const getClient = (tx) => tx || require('../config/prisma');

/**
 * Registra un evento de postulación (`EV_APP_01` a `EV_APP_04`) en `ApplicationEvent`.
 */
async function recordApplicationEvent(tx, {
  applicationId,
  eventType,
  actorUserId = null,
  previousStatus = null,
  newStatus = null,
  fromStatus = undefined,
  toStatus = undefined,
  previousCvDocumentId = null,
  newCvDocumentId = null,
  jobVersionId = null,
  metadata = null,
}) {
  const db = getClient(tx);
  const resolvedFromStatus = fromStatus !== undefined ? fromStatus : previousStatus;
  const resolvedToStatus = toStatus !== undefined ? toStatus : newStatus;

  const event = await db.applicationEvent.create({
    data: {
      applicationId,
      eventType,
      actorUserId,
      fromStatus: resolvedFromStatus,
      toStatus: resolvedToStatus,
      previousCvDocumentId,
      newCvDocumentId,
      jobVersionId: jobVersionId || metadata?.jobVersionId || null,
      metadata: metadata || undefined,
    },
  });

  if (actorUserId) {
    await db.activityLog.create({
      data: {
        userId: actorUserId,
        eventType,
        actionType: `${eventType}: Postulación ${applicationId.slice(0, 8)} (${resolvedFromStatus || 'NONE'} -> ${resolvedToStatus || 'UPDATED'})`,
        entityName: 'Application',
        details: JSON.stringify({
          applicationId,
          fromStatus: resolvedFromStatus,
          toStatus: resolvedToStatus,
          previousCvDocumentId,
          newCvDocumentId,
          ...(metadata || {}),
        }),
      },
    });
  }

  return event;
}

/**
 * Registra un evento del ciclo de vida de una oportunidad (`EV_JOB_01` a `EV_JOB_08`) en `JobEvent`.
 */
async function recordJobEvent(tx, {
  jobId,
  eventType,
  actorUserId = null,
  previousStatus = null,
  newStatus = null,
  fromStatus = undefined,
  toStatus = undefined,
  previousVersionId = null,
  newVersionId = null,
  previousJobVersionId = undefined,
  newJobVersionId = undefined,
  reason = null,
  metadata = null,
}) {
  const db = getClient(tx);
  const resolvedFromStatus = fromStatus !== undefined ? fromStatus : previousStatus;
  const resolvedToStatus = toStatus !== undefined ? toStatus : newStatus;
  const resolvedPrevVer =
    previousJobVersionId !== undefined ? previousJobVersionId : previousVersionId;
  const resolvedNewVer =
    newJobVersionId !== undefined ? newJobVersionId : newVersionId;

  const mergedMetadata =
    reason || metadata
      ? {
          ...(metadata || {}),
          ...(reason ? { reason } : {}),
        }
      : undefined;

  const event = await db.jobEvent.create({
    data: {
      jobId,
      eventType,
      actorUserId,
      fromStatus: resolvedFromStatus,
      toStatus: resolvedToStatus,
      previousJobVersionId: resolvedPrevVer,
      newJobVersionId: resolvedNewVer,
      metadata: mergedMetadata,
    },
  });

  if (actorUserId) {
    await db.activityLog.create({
      data: {
        userId: actorUserId,
        eventType,
        actionType: `${eventType}: Oportunidad ${jobId.slice(0, 8)} (${resolvedFromStatus || 'NEW'} -> ${resolvedToStatus || 'UPDATED'})`,
        entityName: 'Job',
        details: JSON.stringify({
          jobId,
          fromStatus: resolvedFromStatus,
          toStatus: resolvedToStatus,
          previousJobVersionId: resolvedPrevVer,
          newJobVersionId: resolvedNewVer,
          reason,
          ...(metadata || {}),
        }),
      },
    });
  }

  return event;
}

/**
 * Registra una decisión administrativa formal (`EV_ID_02`, `EV_CO_01`, `EV_JOB_03`) en `ApprovalDecision`
 * respetando la restricción CHECK de objetivo exclusivo (`companyProfileId` XOR `jobId` XOR `alumniUserId`).
 */
async function recordApprovalDecision(tx, {
  eventType,
  targetType,
  status,
  decision: decisionInput,
  reason = null,
  decidedById,
  decidedByUserId,
  subjectUserId = null,
  companyProfileId = null,
  jobId = null,
  alumniUserId = null,
  reviewRequestEventId = null,
  institutionalRecordId = null,
  metadata = null,
}) {
  const db = getClient(tx);
  const resolvedDecision = decisionInput || status;
  const resolvedDecidedBy = decidedByUserId || decidedById;

  // Respetar estrictamente el CHECK de objetivo exclusivo en ApprovalDecision:
  let exclusiveCompanyProfileId = null;
  let exclusiveJobId = null;
  let exclusiveAlumniUserId = null;

  if (targetType === 'JOB' || (jobId && !targetType)) {
    exclusiveJobId = jobId;
  } else if (targetType === 'COMPANY' || (companyProfileId && !targetType)) {
    exclusiveCompanyProfileId = companyProfileId;
  } else {
    exclusiveAlumniUserId = alumniUserId || subjectUserId;
  }

  const createdDecision = await db.approvalDecision.create({
    data: {
      decision: resolvedDecision,
      reason,
      decidedByUserId: resolvedDecidedBy,
      companyProfileId: exclusiveCompanyProfileId,
      jobId: exclusiveJobId,
      alumniUserId: exclusiveAlumniUserId,
      reviewRequestEventId: exclusiveJobId ? reviewRequestEventId : null,
    },
  });

  await db.activityLog.create({
    data: {
      userId: resolvedDecidedBy,
      eventType,
      subjectUserId: subjectUserId || exclusiveAlumniUserId,
      institutionalRecordId,
      actionType: `${eventType}: Decisión ${resolvedDecision} sobre ${targetType || 'ENTIDAD'}`,
      entityName: targetType || 'ApprovalDecision',
      details: JSON.stringify({
        decisionId: createdDecision.id,
        decision: resolvedDecision,
        reason,
        subjectUserId,
        companyProfileId,
        jobId,
        reviewRequestEventId,
        ...(metadata || {}),
      }),
    },
  });

  return createdDecision;
}

async function institutionalAuditEvidence(tx, user, match) {
  const cif = user.studentProfile?.cif;
  const email = user.email.toLowerCase();
  let link = 'ROSTER_MATCH_NOT_CONFIRMED';
  let institutionalRecordId = null;
  if (cif && user.emailVerifiedAt && match?.record?.cif === cif && match.record.active &&
      match.record.academicStatus === user.role && match.record.institutionalEmail?.toLowerCase() === email) {
    const legacy = await tx.institutionalRecord.findUnique({ where: { cif } });
    link = legacy ? 'INSTITUTIONAL_RECORD_INCONSISTENT' : 'INSTITUTIONAL_RECORD_MISSING';
    if (legacy?.active && legacy.academicStatus === user.role && legacy.institutionalEmail?.toLowerCase() === email) {
      institutionalRecordId = legacy.id;
      link = 'LINKED';
    }
  }
  return {
    institutionalRecordId,
    metadata: {
      sourceVersionId: match?.source.id ?? null,
      sourceSha256: match?.source.sha256 ?? null,
      institutionalRecordId,
      institutionalRecordLink: link,
    },
  };
}

/**
 * Registra el evento `EV_ID_01` (cotejo institucional de estudiante activo contra padrón CIF)
 * en `ActivityLog`.
 */
async function recordStudentVerificationEvent(tx, {
  actorUserId,
  subjectUserId,
  institutionalRecordId = null,
  verificationResult,
  reason = null,
  metadata = null,
}) {
  const db = getClient(tx);
  return db.activityLog.create({
    data: {
      userId: actorUserId,
      eventType: 'EV_ID_01',
      subjectUserId,
      institutionalRecordId,
      verificationResult,
      actionType: `EV_ID_01: Cotejo institucional de estudiante (${verificationResult})`,
      entityName: 'StudentProfile',
      details: JSON.stringify({
        subjectUserId,
        institutionalRecordId,
        verificationResult,
        reason,
        ...(metadata || {}),
      }),
    },
  });
}

module.exports = {
  institutionalAuditEvidence,
  recordApplicationEvent,
  recordJobEvent,
  recordApprovalDecision,
  recordStudentVerificationEvent,
};
