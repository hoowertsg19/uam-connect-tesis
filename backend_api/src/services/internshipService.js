'use strict';

const { domainError, lockApplication } = require('./applicationIntegrityService');

const pilot = require('../config/academicPilot');
const enabled = () => process.env.INTERNSHIP_LIFECYCLE_ENABLED === 'true';
const enabledFor = user => enabled() && (!pilot.enabled() || pilot.isPilotAccount(user) || pilot.mayOperate(user));
const liveStatuses = ['ACCEPTED_PENDING_START', 'ACTIVE'];
const kindValues = ['CURRICULAR', 'NON_CURRICULAR'];
const acceptedInternships = {
  status: 'ACCEPTED',
  OR: [
    { jobVersion: { opportunityType: 'INTERNSHIP' } },
    { jobVersionId: null, job: { opportunityType: 'INTERNSHIP' } },
  ],
};
const pendingHistorical = {
  ...acceptedInternships,
  AND: [{ OR: [{ internship: null }, { internship: { status: null, reconciledAt: null } }] }],
};

const conflict = (message, code) => domainError(message, 409, code);
const needsClassification = () => conflict('La versión de la pasantía requiere clasificación institucional.', 'INTERNSHIP_CLASSIFICATION_REQUIRED');
const needsEnrollment = () => conflict('Selecciona una matrícula verificada para continuar. Actualiza tu aplicación si esta opción no aparece.', 'INTERNSHIP_ENROLLMENT_REQUIRED');

async function lockPerson(tx, userId) {
  // Job → Application (si existe) → User. Compatible con las comprobaciones de FK.
  await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${userId} FOR NO KEY UPDATE`;
}

async function verifiedEnrollments(db, userId) {
  const { academicIdentityFor, enrollmentId } = require('../controllers/academicEnrollmentsController');
  const identity = await academicIdentityFor(userId, db);
  if (identity.status !== 'VERIFIED') return [];
  const observations = await db.academicEnrollmentObservation.findMany({
    where: { institutionalRecordId: identity.identityId, rosterVersionId: identity.source.id },
    select: { institutionalRecordId: true, programCode: true, programName: true },
    orderBy: [{ programName: 'asc' }, { programCode: 'asc' }],
  });
  return observations.map((row) => ({ ...row, id: enrollmentId(row.institutionalRecordId, row.programCode) }));
}

async function applicationKind(db, application, job) {
  const version = application.jobVersionId ? await db.jobVersion.findFirst({
    where: { id: application.jobVersionId, jobId: job.id },
    select: { opportunityType: true, internshipClassification: { select: { kind: true } } },
  }) : null;
  if ((version?.opportunityType ?? job.opportunityType) !== 'INTERNSHIP') return false;
  return version?.internshipClassification?.kind ?? null;
}

async function reservedOrHistorical(db, userId, except) {
  const reserved = await db.internshipPlacement.findFirst({
    where: { userId, status: { in: liveStatuses }, ...(except ? { applicationId: { not: except } } : {}) },
  });
  if (reserved) return { placement: reserved, code: 'INTERNSHIP_ALREADY_COMMITTED' };
  const old = await db.application.findFirst({
    where: { ...pendingHistorical, userId, ...(except ? { id: { not: except } } : {}) },
    select: { id: true },
  });
  if (old) return { applicationId: old.id, code: 'INTERNSHIP_HISTORY_REVIEW_REQUIRED' };
  return null;
}

function exclusion(block, company = false) {
  const active = block.code === 'INTERNSHIP_ALREADY_COMMITTED';
  return conflict(active
    ? company ? 'La persona ya tiene un compromiso de pasantía vigente.' : 'Ya tienes una pasantía aceptada o activa.'
    : 'Hay una pasantía histórica pendiente de conciliación administrativa.', block.code);
}

async function selectable(db, userId, kind) {
  const enrollments = await verifiedEnrollments(db, userId);
  if (kind !== 'CURRICULAR' || !enrollments.length) return enrollments;
  const completed = await db.internshipPlacement.findMany({
    where: { institutionalRecordId: enrollments[0].institutionalRecordId, kind, status: 'COMPLETED' },
    select: { programCode: true },
  });
  const used = new Set(completed.map(({ programCode }) => programCode));
  return enrollments.map((row) => ({ ...row, completed: used.has(row.programCode) }));
}

function pick(rows, id, stored) {
  const { enrollmentId } = require('../controllers/academicEnrollmentsController');
  const key = stored?.programCode ? enrollmentId(stored.institutionalRecordId, stored.programCode) : id;
  const eligible = rows.filter((row) => !row.completed);
  const selection = key ? rows.find((row) => row.id === key) : (rows.length === 1 ? rows[0] : null);
  if (selection?.completed || (rows.length && !eligible.length)) {
    throw conflict('Ya completaste la pasantía curricular de esa matrícula.', 'CURRICULAR_INTERNSHIP_COMPLETED');
  }
  if (!selection) throw needsEnrollment();
  return { institutionalRecordId: selection.institutionalRecordId, programCode: selection.programCode };
}

async function classForVersion(db, versionId) {
  const row = await db.internshipClassification.findUnique({ where: { jobVersionId: versionId } });
  return row?.kind ?? null;
}

async function prepareApplication(tx, userId, version, enrollmentKey) {
  if (version.opportunityType !== 'INTERNSHIP') return null;
  await lockPerson(tx, userId);
  const block = await reservedOrHistorical(tx, userId);
  if (block) throw exclusion(block);
  const kind = await classForVersion(tx, version.id);
  if (!kind) throw needsClassification();
  return { userId, kind, ...pick(await selectable(tx, userId, kind), enrollmentKey) };
}

async function planAcceptance(db, application, job) {
  const kind = await applicationKind(db, application, job);
  if (kind === false) return null;
  const block = await reservedOrHistorical(db, application.userId, application.id);
  if (block) throw exclusion(block, true);
  if (!kind) throw needsClassification();
  const placement = await db.internshipPlacement.findUnique({ where: { applicationId: application.id } });
  const selection = pick(await selectable(db, application.userId, kind), null, placement);
  return { userId: application.userId, kind, ...selection };
}

async function makeReservation(tx, application, plan, actorUserId, reason = null) {
  const state = { ...plan, status: 'ACCEPTED_PENDING_START', reservedAt: new Date() };
  let row;
  try {
    row = await tx.internshipPlacement.upsert({
      where: { applicationId: application.id },
      update: state,
      create: { ...state, applicationId: application.id },
    });
  } catch (error) {
    if (error.code === 'P2002') throw conflict('La persona ya tiene un compromiso o completó una pasantía curricular para esta matrícula.', 'INTERNSHIP_RESERVATION_CONFLICT');
    throw error;
  }
  await audit(tx, actorUserId, application, row, reason ? 'RECONCILE_RESERVE' : 'RESERVE', reason);
  return row;
}

async function audit(tx, actorUserId, app, row, action, reason = null) {
  await tx.activityLog.create({ data: {
    userId: actorUserId, subjectUserId: app.userId, institutionalRecordId: row?.institutionalRecordId ?? null,
    entityName: 'InternshipPlacement', actionType: action,
    details: JSON.stringify({ applicationId: app.id, status: row?.status ?? null, programCode: row?.programCode ?? null, reason }),
  } });
}

function statusView(row) {
  return row ? {
    kind: row.kind, status: row.status, cancelRequested: !!row.cancelRequestedAt,
    reconciled: !!row.reconciledAt,
    reservedAt: row.reservedAt, startedAt: row.startedAt, endedAt: row.endedAt,
  } : null;
}

function nextStatus(current, action) {
  if (current === 'ACCEPTED_PENDING_START' && action === 'START') return 'ACTIVE';
  if (current === 'ACTIVE' && action === 'COMPLETE') return 'COMPLETED';
  if (liveStatuses.includes(current) && action === 'CANCEL') return 'CANCELLED';
  throw conflict('El estado actual no admite esta acción.', 'INVALID_INTERNSHIP_TRANSITION');
}

async function withApplication(db, applicationId, action, companyUserId) {
  return db.$transaction(async (tx) => {
    if (companyUserId) {
      const owner = await tx.companyProfile.findUnique({ where: { userId: companyUserId }, select: { id: true } });
      if (!owner) throw domainError('Postulación no encontrada.', 404, 'APPLICATION_NOT_FOUND');
      await require('./companyOperationPolicy').lockOperatingCompany(tx, owner.id);
    }
    const { application, job } = await lockApplication(tx, applicationId);
    await lockPerson(tx, application.userId);
    return action(tx, application, job);
  });
}

module.exports = { enabledFor,
  enabled, liveStatuses, kindValues, acceptedInternships, pendingHistorical, lockPerson, verifiedEnrollments,
  applicationKind, reservedOrHistorical, exclusion, needsClassification, needsEnrollment, selectable, pick,
  classForVersion, prepareApplication, planAcceptance, makeReservation, audit, statusView, nextStatus, withApplication,
};
