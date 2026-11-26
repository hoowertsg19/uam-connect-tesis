'use strict';

const { z } = require('zod');
const prisma = require('../config/prisma');
const { logFailure } = require('../utils/logFailure');
const { domainError } = require('../services/applicationIntegrityService');
const t = require('../services/internshipService');
const pilot = require('../config/academicPilot');

const actor = (req) => req.user.userId || req.user.id;
const key = z.string().regex(/^[A-Za-z0-9_-]{43}$/);
const reason = z.string().trim().min(3).max(1000);
const kind = z.enum(['CURRICULAR', 'NON_CURRICULAR']);
const summary = (rows) => rows.map(({ id, programName, completed }) => ({ id, programName, completed: !!completed }));

function endpoint(work) {
  return async (req, res) => {
    if (!t.enabledFor(req.user)) return res.status(404).json({ success: false, code: 'INTERNSHIPS_DISABLED', message: 'El seguimiento de pasantías está desactivado.' });
    try {
      const data = await work(req);
      return res.json({ success: true, data });
    } catch (error) {
      if (error instanceof z.ZodError) return res.status(400).json({ success: false, message: 'Revisa los datos de la solicitud de pasantía.' });
      if (!error.statusCode) logFailure('[internship] request', error);
      return res.status(error.statusCode || 500).json({ success: false, code: error.code,
        message: error.statusCode ? error.message : 'No se pudo comprobar el estado de la pasantía.' });
    }
  };
}

async function applyOptions(db, versionId, userId) {
  const classification = await t.classForVersion(db, versionId);
  const blocked = await t.reservedOrHistorical(db, userId);
  if (blocked) return { kind: classification, eligible: false, message: t.exclusion(blocked).message,
    applicationId: blocked.placement?.applicationId ?? blocked.applicationId, commitment: t.statusView(blocked.placement) };
  if (!classification) return { kind: null, eligible: false, message: t.needsClassification().message };
  const enrollments = await t.selectable(db, userId, classification);
  const eligible = enrollments.some((row) => !row.completed);
  return { kind: classification, eligible, enrollments: summary(enrollments), ...(!eligible ? {
    message: enrollments.length ? 'Ya completaste la pasantía curricular de tus matrículas disponibles.' : t.needsEnrollment().message,
  } : {}) };
}

async function appFor(db, id, where) {
  const app = await db.application.findFirst({ where: { id, AND: [pilot.applicationWhere(), where || {}] }, include: { job: true, internship: true } });
  if (!app) throw domainError('Postulación no encontrada.', 404, 'APPLICATION_NOT_FOUND');
  return app;
}

const isSelectable = (app) => ['PENDING', 'REVIEWING'].includes(app.status);

const participantState = endpoint(async (req) => {
  const app = await appFor(prisma, req.params.applicationId, { userId: actor(req) });
  const classification = await t.applicationKind(prisma, app, app.job);
  if (classification === false) return { applicable: false };
  const canSelect = !!classification && isSelectable(app);
  const enrollments = canSelect ? await t.selectable(prisma, app.userId, classification) : [];
  const selectionRequired = canSelect && !enrollments.some((row) => !row.completed &&
    row.programCode === app.internship?.programCode && row.institutionalRecordId === app.internship?.institutionalRecordId);
  return {
    applicable: true,
    historical: app.status === 'ACCEPTED' && !app.internship?.status && !app.internship?.reconciledAt,
    commitment: t.statusView(app.internship),
    selectionRequired,
    enrollments: selectionRequired ? summary(enrollments) : [],
    ...(isSelectable(app) && !classification ? { message: t.needsClassification().message } : {}),
  };
});

const selectEnrollment = endpoint(async (req) => {
  const input = z.strictObject({ internshipEnrollmentId: key }).parse(req.body);
  return t.withApplication(prisma, req.params.applicationId, async (tx, app, job) => {
    if (app.userId !== actor(req)) throw domainError('Postulación no encontrada.', 404, 'APPLICATION_NOT_FOUND');
    await pilot.assertApplicationScope(tx, app.userId, job.companyProfileId, { requirePilot: true });
    if (!isSelectable(app)) throw domainError('La postulación ya no permite elegir una matrícula.');
    const classification = await t.applicationKind(tx, app, job);
    if (!classification) throw t.needsClassification();
    const selection = t.pick(await t.selectable(tx, app.userId, classification), input.internshipEnrollmentId);
    const current = await tx.internshipPlacement.findUnique({ where: { applicationId: app.id } });
    if (current?.programCode === selection.programCode && current.institutionalRecordId === selection.institutionalRecordId) {
      return t.statusView(current);
    }
    const data = { userId: app.userId, kind: classification, ...selection };
    const row = await tx.internshipPlacement.upsert({ where: { applicationId: app.id }, update: data, create: { ...data, applicationId: app.id } });
    await t.audit(tx, actor(req), app, row, 'SELECT_ENROLLMENT');
    return t.statusView(row);
  });
});

const companyOwner = (userId) => ({ job: { companyProfile: { userId, approvalStatus: 'APPROVED' } } });

const companyState = endpoint(async (req) => {
  const app = await appFor(prisma, req.params.applicationId, companyOwner(actor(req)));
  const classification = await t.applicationKind(prisma, app, app.job);
  if (classification === false) return { applicable: false };
  const data = { applicable: true, commitment: t.statusView(app.internship), eligible: false };
  if (app.status === 'ACCEPTED' && !app.internship?.status && !app.internship?.reconciledAt) {
    return { ...data, message: 'La pasantía histórica está pendiente de conciliación administrativa.' };
  }
  if (app.status !== 'REVIEWING') return data;
  try {
    await t.planAcceptance(prisma, app, app.job);
    const version = await prisma.jobVersion.findFirst({
      where: { id: app.job.currentVersionId ?? '', jobId: app.jobId }, select: { slotsAvailable: true },
    });
    const taken = await prisma.application.count({ where: { jobId: app.jobId, status: 'ACCEPTED' } });
    if (!version || taken >= version.slotsAvailable) return { ...data, message: version
      ? 'Esta oportunidad ya completó todos sus cupos disponibles.' : 'No existe una versión publicada válida.' };
    return { ...data, eligible: true };
  } catch (error) {
    if (error.statusCode === 409) return { ...data, message: error.message };
    throw error;
  }
});

const requestCancellation = endpoint(async (req) => {
  const input = z.strictObject({ reason }).parse(req.body);
  return t.withApplication(prisma, req.params.applicationId, async (tx, app, job) => {
    const company = await tx.companyProfile.findUnique({ where: { id: job.companyProfileId }, select: { userId: true, approvalStatus: true } });
    if (company?.userId !== actor(req) || company.approvalStatus !== 'APPROVED') throw domainError('Postulación no encontrada.', 404, 'APPLICATION_NOT_FOUND');
    await pilot.assertApplicationScope(tx, app.userId, job.companyProfileId, { requirePilot: true });
    const current = await tx.internshipPlacement.findUnique({ where: { applicationId: app.id } });
    if (current?.cancelRequestedAt) return t.statusView(current);
    if (!t.liveStatuses.includes(current?.status)) throw domainError('La pasantía no admite una solicitud de cancelación.');
    const row = await tx.internshipPlacement.update({ where: { applicationId: app.id }, data: { cancelRequestedAt: new Date() } });
    await t.audit(tx, actor(req), app, row, 'REQUEST_CANCEL', input.reason);
    return t.statusView(row);
  }, actor(req));
});

const adminQueue = endpoint(async (req) => {
  const mode = z.enum(['commitments', 'historical', 'classification']).default('commitments').parse(req.query.mode);
  const page = z.coerce.number().int().min(1).max(10000).default(1).parse(req.query.page);
  const paging = { skip: (page - 1) * 25, take: 26 };
  const employmentEnabled = require('../services/internshipEmployment').enabled();
  if (mode === 'classification') {
    const rows = await prisma.jobVersion.findMany({
      where: { opportunityType: 'INTERNSHIP', internshipClassification: null,
        ...(pilot.enabled() && { job: { companyProfile: { user: pilot.companyWhere() } } }) },
      select: { id: true, title: true, versionNumber: true, job: { select: { companyProfile: { select: { companyName: true } } } } },
      orderBy: [{ createdAt: 'desc' }, { id: 'asc' }], ...paging,
    });
    return { rows: rows.slice(0, 25), hasNext: rows.length > 25 };
  }
  const rows = await prisma.application.findMany({
    where: { AND: [pilot.applicationWhere(), mode === 'historical' ? t.pendingHistorical
      : { internship: { is: { OR: [{ status: { not: null } }, { reconciledAt: { not: null } }] } } }] },
    select: { id: true, appliedAt: true, internship: true, jobVersion: { select: { title: true } },
      job: { select: { title: true, companyProfile: { select: { companyName: true, operationStatus: true, ...(employmentEnabled ? { approvalStatus: true } : {}) } } } },
      user: { select: { studentProfile: { select: { firstName: true, lastName: true } } } } },
    orderBy: [{ appliedAt: 'desc' }, { id: 'asc' }], ...paging,
  });
  return { rows: rows.slice(0, 25).map(({ internship, user, job, jobVersion, ...app }) => ({
    ...app, commitment: t.statusView(internship), programCode: internship?.programCode,
    participant: [user.studentProfile?.firstName, user.studentProfile?.lastName].filter(Boolean).join(' '),
    title: jobVersion?.title ?? job.title, companyName: job.companyProfile.companyName,
    ...(internship?.status === 'ACTIVE' && (job.companyProfile.operationStatus === 'SUSPENDED' || (employmentEnabled && job.companyProfile.approvalStatus !== 'APPROVED'))
      ? { administrativeFollowUp: true } : {}),
  })), hasNext: rows.length > 25,
    ...(employmentEnabled ? { employmentEnabled: true } : {}) };
});

const classify = endpoint(async (req) => {
  const input = z.strictObject({ kind, reason }).parse(req.body);
  const id = req.params.versionId;
  return prisma.$transaction(async (tx) => {
    const version = await tx.jobVersion.findFirst({ where: { id,
      ...(pilot.enabled() && { job: { companyProfile: { user: pilot.companyWhere() } } }) },
      select: { jobId: true, opportunityType: true } });
    if (version?.opportunityType !== 'INTERNSHIP') throw domainError('Versión de pasantía no encontrada.', 404);
    await tx.$queryRaw`SELECT id FROM "Job" WHERE id = ${version.jobId} FOR UPDATE`;
    const existing = await t.classForVersion(tx, id);
    if (existing === input.kind) return { kind: existing };
    if (existing) throw domainError('Esta versión ya está clasificada. La reclasificación requiere una nueva versión.');
    await tx.internshipClassification.create({ data: { jobVersionId: id, kind: input.kind } });
    await tx.activityLog.create({ data: { userId: actor(req), actionType: 'CLASSIFY', entityName: 'InternshipClassification',
      details: JSON.stringify({ jobVersionId: id, kind: input.kind, reason: input.reason }) } });
    return { kind: input.kind };
  });
});

const adminCase = endpoint(async (req) => {
  const app = await appFor(prisma, req.params.applicationId);
  const classification = await t.applicationKind(prisma, app, app.job);
  if (classification === false) throw domainError('Pasantía no encontrada.', 404);
  const historical = app.status === 'ACCEPTED' && !app.internship?.status && !app.internship?.reconciledAt;
  const cancellation = app.internship?.cancelRequestedAt ? await prisma.activityLog.findFirst({
    where: { entityName: 'InternshipPlacement', actionType: 'REQUEST_CANCEL', subjectUserId: app.userId,
      details: { contains: JSON.stringify({ applicationId: app.id }).slice(1, -1) } },
    select: { details: true }, orderBy: { createdAt: 'desc' },
  }) : null;
  return {
    historical, kind: classification, commitment: t.statusView(app.internship),
    ...(cancellation?.details ? { cancellationReason: JSON.parse(cancellation.details).reason } : {}),
    enrollments: historical ? summary(await t.verifiedEnrollments(prisma, app.userId)) : [],
  };
});

const adminDecision = endpoint(async (req) => {
  const input = z.strictObject({
    action: z.enum(['START', 'COMPLETE', 'CANCEL', 'DENY_CANCEL', 'RECONCILE_RESERVE', 'RECONCILE_DISMISS']),
    reason, kind: kind.optional(), internshipEnrollmentId: key.optional(),
  }).parse(req.body);
  return t.withApplication(prisma, req.params.applicationId, async (tx, app, job) => {
    await pilot.assertApplicationScope(tx, app.userId, job.companyProfileId, { requirePilot: true });
    const classification = await t.applicationKind(tx, app, job);
    if (app.status !== 'ACCEPTED' || classification === false) throw domainError('Pasantía aceptada no encontrada.', 404);
    const current = await tx.internshipPlacement.findUnique({ where: { applicationId: app.id } });
    const action = input.action;
    if (action === 'RECONCILE_RESERVE' || action === 'RECONCILE_DISMISS') {
      if (current?.reconciledAt && action === 'RECONCILE_DISMISS') return t.statusView(current);
      if (current?.status && action === 'RECONCILE_RESERVE') {
        const original = await tx.activityLog.findFirst({ where: {
          entityName: 'InternshipPlacement', actionType: 'RECONCILE_RESERVE', subjectUserId: app.userId,
          details: { contains: JSON.stringify({ applicationId: app.id }).slice(1, -1) },
        }, select: { id: true } });
        if (original) return t.statusView(current);
      }
      if (current?.status || current?.reconciledAt) throw domainError('La pasantía ya fue conciliada.');
      if (action === 'RECONCILE_RESERVE') {
        const block = await tx.internshipPlacement.findFirst({ where: { userId: app.userId, status: { in: t.liveStatuses } } });
        if (block) throw t.exclusion({ code: 'INTERNSHIP_ALREADY_COMMITTED' }, true);
        const confirmedKind = classification ?? input.kind;
        if (!confirmedKind) throw t.needsClassification();
        const selection = t.pick(await t.selectable(tx, app.userId, confirmedKind), input.internshipEnrollmentId);
        return t.statusView(await t.makeReservation(tx, app, { ...selection, userId: app.userId, kind: confirmedKind }, actor(req), input.reason));
      }
      const data = { reconciledAt: new Date(), institutionalRecordId: null, programCode: null, kind: null };
      const row = await tx.internshipPlacement.upsert({ where: { applicationId: app.id }, update: data,
        create: { ...data, userId: app.userId, applicationId: app.id } });
      await t.audit(tx, actor(req), app, row, action, input.reason);
      return t.statusView(row);
    }
    if (action === 'DENY_CANCEL') {
      if (!t.liveStatuses.includes(current?.status)) throw domainError('La pasantía no tiene un compromiso vigente.');
      if (!current.cancelRequestedAt) return t.statusView(current);
      const row = await tx.internshipPlacement.update({ where: { applicationId: app.id }, data: { cancelRequestedAt: null } });
      await t.audit(tx, actor(req), app, row, action, input.reason);
      return t.statusView(row);
    }
    const target = { START: 'ACTIVE', COMPLETE: 'COMPLETED', CANCEL: 'CANCELLED' }[action];
    if (current?.status === target) return t.statusView(current);
    if (current?.cancelRequestedAt && t.liveStatuses.includes(current.status) && action !== 'CANCEL') throw domainError(
      'Resuelve la solicitud de cancelación antes de continuar.', 409, 'INTERNSHIP_CANCELLATION_PENDING',
    );
    const status = t.nextStatus(current?.status, action);
    const row = await tx.internshipPlacement.update({ where: { applicationId: app.id },
      data: { status, ...(action === 'START' ? { startedAt: new Date() } : { endedAt: new Date() }) } });
    await t.audit(tx, actor(req), app, row, action, input.reason);
    return t.statusView(row);
  });
});

module.exports = {
  applyOptions, participantState, selectEnrollment, companyState, requestCancellation,
  adminQueue, classify, adminCase, adminDecision,
};
