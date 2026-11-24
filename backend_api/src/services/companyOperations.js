'use strict';
const { z } = require('zod');
const { requiredText } = require('./companyProfilePolicy');
const { canReview, lockReviewAccount } = require('./companyIdentityChanges');
const { operationSelection, operationState, domain } = require('./companyOperationPolicy');
const { enqueueNotification } = require('./notificationOutboxService');
const { logFailure } = require('../utils/logFailure');

const transition = z.strictObject({
  target: z.enum(['ENABLED', 'SUSPENDED']),
  revision: z.int().min(0).max(2147483646),
  requestKey: z.string().regex(/^[a-f0-9]{32}$/),
  reason: requiredText(1000).pipe(z.string().min(5)),
});
const selection = { ...operationSelection, id: true, userId: true, companyName: true, approvalStatus: true };

function createCompanyOperationHandlers(db) {
  async function company(tx, id) {
    const row = await tx.companyProfile.findUnique({ where: { id }, select: selection });
    if (!row) throw domain('No encontramos esa empresa.', 404, 'COMPANY_NOT_FOUND');
    return row;
  }

  const endpoint = (callback, admin = true) => async (req, res) => {
    res.set('Cache-Control', 'private, no-store');
    try {
      if (admin && !await canReview(db, req.user)) {
        throw domain('Se requiere una cuenta administradora activa.', 403, 'COMPANY_OPERATION_FORBIDDEN');
      }
      return res.json({ success: true, data: await callback(req) });
    } catch (error) {
      if (!error.statusCode) logFailure('[companyOperations]', error);
      return res.status(error.statusCode || 500).json({
        success: false, data: null, code: error.statusCode ? error.code : 'COMPANY_OPERATION_FAILED',
        message: error.statusCode ? error.message : 'No se pudo completar la operación empresarial.',
      });
    }
  };

  const state = endpoint(async (req) => {
    const row = await db.companyProfile.findUnique({ where: { userId: req.user.userId }, select: selection });
    if (!row) throw domain('No encontramos esa empresa.', 404, 'COMPANY_NOT_FOUND');
    return operationState(row);
  }, false);

  const dossier = endpoint((req) => db.$transaction(async (tx) => {
    const before = req.query.before;
    if (before !== undefined && (typeof before !== 'string' || !/^[1-9]\d{0,9}$/.test(before) || Number(before) > 2147483647)) {
      throw domain('La página de historial no es válida.', 400, 'COMPANY_OPERATION_INVALID');
    }
    const row = await company(tx, req.params.id);
    const companyProfileId = row.id;
    const applications = { job: { companyProfileId } };
    const activeVacancies = await tx.job.count({ where: { companyProfileId, status: 'OPEN', reactivationReviewRequired: false } });
    const vacanciesRequiringReview = await tx.job.count({ where: { companyProfileId, reactivationReviewRequired: true, status: { notIn: ['CLOSED', 'ARCHIVED'] } } });
    const pendingApplications = await tx.application.count({ where: { ...applications, status: { in: ['PENDING', 'REVIEWING'] } } });
    const activeInternships = await tx.internshipPlacement.count({ where: { application: applications, status: 'ACTIVE' } });
    const reservedInternships = await tx.internshipPlacement.count({ where: { application: applications, status: 'ACCEPTED_PENDING_START' } });
    const events = await tx.companyOperationEvent.findMany({ take: 51,
      where: { companyProfileId, ...(before && { revision: { lt: Number(before) } }) },
      orderBy: { revision: 'desc' }, include: { admin: { select: { id: true, email: true } } } });
    const lastSuspension = await tx.companyOperationEvent.findFirst({ where: { companyProfileId, toStatus: 'SUSPENDED' }, orderBy: { revision: 'desc' },
      select: { reason: true } });
    const history = events.slice(0, 50).map(({ requestKey, adminUserId, companyProfileId, ...event }) => event);
    return { id: row.id, companyName: row.companyName, ...operationState(row), history,
      nextBefore: events.length > 50 ? history.at(-1).revision : null, lastSuspensionReason: lastSuspension?.reason ?? null,
      impact: { activeVacancies, vacanciesRequiringReview, pendingApplications, activeInternships, reservedInternships } };
  }, { isolationLevel: 'RepeatableRead' }));

  const change = endpoint(async (req) => {
    const input = transition.safeParse(req.body);
    if (!input.success) throw domain('Indica la acción, su revisión y un motivo válido de 5 a 1000 caracteres.', 400, 'COMPANY_OPERATION_INVALID');
    const { requestKey, target, reason, revision } = input.data;
    return db.$transaction(async (tx) => {
      const id = req.params.id;
      await tx.$queryRaw`SELECT id FROM "CompanyProfile" WHERE id = ${id} FOR UPDATE`;
      await lockReviewAccount(tx, req.user);
      const row = await company(tx, id);
      if (row.userId === req.user.userId) throw domain('Esta cuenta no puede resolver su propia empresa.', 403, 'COMPANY_OPERATION_FORBIDDEN');

      const existing = await tx.companyOperationEvent.findUnique({ where: { companyProfileId_requestKey: { companyProfileId: id, requestKey } } });
      if (existing) {
        if (existing.adminUserId === req.user.userId && existing.reason === reason && existing.toStatus === target && existing.revision === revision + 1) {
          return { ...operationState(row), eventId: existing.id, replayed: true };
        }
        throw domain('La referencia ya corresponde a otra operación.', 409, 'COMPANY_OPERATION_CONFLICT');
      }
      if (row.approvalStatus !== 'APPROVED' || row.operationRevision !== revision || row.operationStatus === target) {
        throw domain('La empresa cambió de estado o todavía requiere aprobación institucional. Recarga el expediente.', 409, 'COMPANY_OPERATION_CONFLICT');
      }
      const date = new Date();
      const updated = await tx.companyProfile.update({ where: { id }, data: { operationStatus: target,
        operationRevision: { increment: 1 }, ...(target === 'SUSPENDED' && { lastSuspendedAt: date }) }, select: selection });
      if (target === 'SUSPENDED') {
        // Conserva incluso updatedAt. Solo la nueva revisión institucional elimina la barrera.
        await tx.$executeRaw`UPDATE "Job" SET "reactivationReviewRequired" = TRUE
          WHERE "companyProfileId" = ${id} AND status IN ('OPEN', 'PAUSED') AND NOT "reactivationReviewRequired"`;
      }
      const event = await tx.companyOperationEvent.create({ data: { companyProfileId: id, adminUserId: req.user.userId,
        requestKey, reason, revision: updated.operationRevision, fromStatus: row.operationStatus, toStatus: target, createdAt: date } });
      await tx.activityLog.create({ data: { userId: req.user.userId, entityName: 'CompanyProfile',
        actionType: target === 'SUSPENDED' ? 'Empresa suspendida' : 'Empresa reactivada',
        details: JSON.stringify({ companyProfileId: id, eventId: event.id, fromStatus: event.fromStatus, toStatus: target, revision: event.revision }) } });
      await enqueueNotification(tx, { eventKey: 'company-operation:' + event.id, userId: row.userId,
        type: 'COMPANY_OPERATION_STATUS',
        message: target === 'SUSPENDED'
          ? 'Tu empresa fue suspendida administrativamente. Contacta con la administración de UAM Connect si necesitas asistencia.'
          : 'Tu empresa fue reactivada. Las vacantes afectadas requieren revisión antes de volver al catálogo.',
        metadata: { operationStatus: target } });
      return { ...operationState(updated), eventId: event.id, replayed: false };
    });
  });

  return { state, dossier, change };
}

module.exports = { transition, createCompanyOperationHandlers };
