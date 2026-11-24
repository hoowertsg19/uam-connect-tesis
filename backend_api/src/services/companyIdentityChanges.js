'use strict';

const { z } = require('zod');
const { criticalIdentityFields, requiredText, recordProfileAudit } = require('./companyProfilePolicy');
const { assertCompanyEnabled } = require('./companyOperationPolicy');
const { enqueueNotification } = require('./notificationOutboxService');
const { logFailure } = require('../utils/logFailure');

const labels = { companyName: 'Razón social', nif: 'NIF/RUC', contactName: 'Responsable registrado' };
// Conserva los dos formatos de registro vigentes en Flutter y Next.js.
const nifPattern = /^(?:[JNRE]\d{13}|(?!0000)\d{13}[A-Z]|[A-Z]{3}\d{7}-[A-Z])$/;
const nifKey = (value) => value.toUpperCase().replace(/[^A-Z0-9]/g, '');
const valuesSchema = z.strictObject({
  companyName: requiredText(120).optional(),
  nif: z.string().trim().toUpperCase().regex(nifPattern, 'Usa un formato NIF/RUC admitido.').optional(),
  contactName: requiredText(120).optional(),
}).refine((values) => Object.keys(values).length > 0, 'Selecciona al menos un campo.');
const reasonSchema = requiredText(1000).pipe(z.string().min(3, 'Escribe un motivo de al menos 3 caracteres.'));
const createSchema = z.strictObject({
  requestKey: z.string().regex(/^[a-f0-9]{32}$/),
  revision: z.int().min(0).max(2147483647),
  proposed: valuesSchema,
  reason: reasonSchema,
});
const decisionSchema = z.strictObject({
  decision: z.enum(['APPROVED', 'REJECTED']),
  reason: reasonSchema,
});
const states = z.enum(['ALL', 'PENDING', 'APPROVED', 'REJECTED', 'CANCELLED']);
const listSchema = z.strictObject({
  status: states.optional(),
  page: z.string().regex(/^[1-9]\d{0,3}$/).transform(Number).optional(),
  limit: z.string().regex(/^(?:[1-9]|[1-4]\d|50)$/).transform(Number).optional(),
});

class DecisionError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}
const conflict = (code, message) => new DecisionError(409, code, message);
const missing = () => new DecisionError(404, 'IDENTITY_REQUEST_NOT_FOUND', 'No encontramos esta solicitud.');
const denied = () => new DecisionError(403, 'IDENTITY_REVIEW_FORBIDDEN', 'Una cuenta administradora activa debe revisar la solicitud.');
const unavailable = () => new DecisionError(403, 'IDENTITY_COMPANY_NOT_ENABLED', 'La empresa no está habilitada.');
const resolved = () => conflict('IDENTITY_REQUEST_RESOLVED', 'La solicitud ya fue resuelta. Recarga el expediente.');

function parse(schema, input) {
  const result = schema.safeParse(input);
  if (result.success) return result.data;
  const message = result.error.issues.map(({ path, message }) => {
    const field = path.at(-1);
    return field ? (labels[field] || field) + ': ' + message : message;
  }).join(' ');
  // No devolver nombres arbitrarios en errores de claves desconocidas.
  const unknown = result.error.issues.some(({ code }) => code === 'unrecognized_keys');
  throw new DecisionError(400, 'IDENTITY_REQUEST_INVALID', unknown ? 'La petición contiene campos fuera de este trámite.' : message);
}

function snapshot(profile, fields) {
  return Object.fromEntries(fields.map((field) => [field, profile[field]]));
}

function sameProposal(first, second) {
  return criticalIdentityFields.every((field) => first[field] === second[field]);
}

function checkRealChanges(profile, proposed) {
  const unchanged = Object.keys(proposed).filter((field) => field === 'nif'
    ? nifKey(profile.nif) === nifKey(proposed.nif)
    : profile[field].normalize('NFC').trim() === proposed[field]);
  if (unchanged.length) {
    throw new DecisionError(422, 'IDENTITY_NO_CHANGE', 'Ingresa un valor nuevo para ' + unchanged.map((field) => labels[field]).join(', ') + '.');
  }
}

const companySelect = { id: true, companyName: true, nif: true, contactName: true, approvalStatus: true, operationStatus: true, userId: true, profileRevision: true };
const include = { company: { select: companySelect }, requester: { select: { id: true, email: true } }, resolver: { select: { id: true, email: true } } };

function summarize(row) {
  return {
    id: row.id, companyProfileId: row.companyProfileId, companyName: row.company.companyName,
    status: row.status, fields: Object.keys(row.proposed), reason: row.reason,
    createdAt: row.createdAt, resolvedAt: row.resolvedAt, resolutionReason: row.resolutionReason,
  };
}

function isStale(row) {
  return row.company.userId !== row.requestedById ||
    Object.keys(row.proposed).some((field) => row.company[field] !== row.previous[field]);
}

function detail(row, admin) {
  return {
    ...summarize(row), referenceRevision: row.referenceRevision, currentRevision: row.company.profileRevision,
    previous: row.previous, proposed: row.proposed, current: snapshot(row.company, Object.keys(row.proposed)),
    stale: row.status === 'PENDING' && isStale(row),
    ...(admin && { requester: row.requester, resolver: row.resolver, companyStatus: row.company.approvalStatus }),
  };
}

async function lockCompany(tx, filter) {
  if (filter.userId) {
    await tx.$queryRaw`SELECT id FROM "CompanyProfile" WHERE "userId" = ${filter.userId} FOR UPDATE`;
  } else {
    await tx.$queryRaw`SELECT id FROM "CompanyProfile" WHERE id = ${filter.id} FOR UPDATE`;
  }
}

async function ownCompany(db, actor) {
  const profile = await db.companyProfile.findFirst({
    where: { userId: actor.userId, approvalStatus: 'APPROVED',
      user: { role: 'COMPANY', authVersion: actor.authVersion, mustChangePassword: false } },
    select: companySelect,
  });
  if (!profile) throw unavailable();
  return profile;
}

async function canReview(db, actor) {
  return !!(await db.adminProfile.findFirst({
    where: { userId: actor.userId, isActive: true,
      user: { role: 'ADMIN', authVersion: actor.authVersion, mustChangePassword: false } },
    select: { id: true },
  }));
}

async function lockReviewAccount(tx, actor) {
  // Los dos registros se mantienen vigentes durante la decisión.
  await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${actor.userId} FOR SHARE`;
  await tx.$queryRaw`SELECT id FROM "AdminProfile" WHERE "userId" = ${actor.userId} FOR SHARE`;
  if (!(await canReview(tx, actor))) throw denied();
}

async function assertNifAvailable(tx, value, profileId) {
  const key = nifKey(value);
  await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${'uam-company-nif:' + key}, 0))::text AS locked`;
  const duplicate = await tx.$queryRaw`SELECT 1 FROM "CompanyProfile" WHERE id <> ${profileId}
    AND regexp_replace(upper(nif), '[^A-Z0-9]', '', 'g') = ${key} LIMIT 1`;
  if (duplicate.length) {
    throw new DecisionError(422, 'IDENTITY_NIF_DUPLICATE', 'El NIF/RUC propuesto ya está registrado para otra empresa.');
  }
}

const audit = (tx, actor, row, action, revision = row.referenceRevision) => recordProfileAudit(tx, {
  userId: actor.userId, companyProfileId: row.companyProfileId, action,
  requestId: row.id, fields: Object.keys(row.proposed), revision,
});

function createCompanyIdentityHandlers(db) {
  function handle(action, run, { admin = false, decision = false } = {}) {
    return async (req, res) => {
      res.set('Cache-Control', 'private, no-store');
      try {
        if (admin && !(await canReview(db, req.user))) {
          if (decision) {
            await db.activityLog.create({ data: {
              userId: req.user.userId, actionType: 'Decisión de identidad empresarial sin autorización', entityName: 'CompanyProfile',
            } });
          }
          throw denied();
        }
        const { status = 200, data } = await run(req);
        return res.status(status).json({ success: true, data });
      } catch (error) {
        if (error instanceof DecisionError) {
          return res.status(error.status).json({ success: false, data: null, code: error.code, message: error.message });
        }
        if (error.code === 'P2002') {
          return res.status(409).json({ success: false, data: null, code: 'IDENTITY_CONCURRENT_REQUEST',
            message: 'Ya existe una solicitud o una acción concurrente. Recarga el perfil.' });
        }
        logFailure('[companyIdentityChanges] ' + action, error);
        return res.status(500).json({ success: false, data: null, code: 'IDENTITY_OPERATION_FAILED',
          message: 'No se pudo completar la operación. Intenta nuevamente.' });
      }
    };
  }

  const list = (admin) => handle('list', async (req) => {
    const { status = admin ? 'PENDING' : 'ALL', page = 1, limit = 20 } = parse(listSchema, req.query);
    const where = { ...(status !== 'ALL' && { status }) };
    if (!admin) where.companyProfileId = (await ownCompany(db, req.user)).id;
    const { total, rows, pending } = await db.$transaction(async (tx) => {
      const total = await tx.companyIdentityChange.count({ where });
      const rows = await tx.companyIdentityChange.findMany({
        where, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], skip: (page - 1) * limit, take: limit,
        include: { company: { select: { companyName: true } } },
      });
      const pending = admin ? null : await tx.companyIdentityChange.findFirst({
        where: { companyProfileId: where.companyProfileId, status: 'PENDING' }, select: { id: true },
      });
      return { total, rows, pending };
    }, { isolationLevel: 'RepeatableRead' });
    return { data: { rows: rows.map(summarize), ...(!admin && { pendingId: pending?.id ?? null }), pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) } } };
  }, { admin });

  const read = (admin) => handle('read', async (req) => {
    const where = { id: req.params.id };
    if (!admin) where.companyProfileId = (await ownCompany(db, req.user)).id;
    const row = await db.companyIdentityChange.findFirst({ where, include });
    if (!row) throw missing();
    return { data: detail(row, admin) };
  }, { admin });

  const create = handle('create', async (req) => {
    const data = parse(createSchema, req.body);
    return db.$transaction(async (tx) => {
      await lockCompany(tx, { userId: req.user.userId });
      const company = await ownCompany(tx, req.user);
      assertCompanyEnabled(company);
      const previous = await tx.companyIdentityChange.findUnique({
        where: { companyProfileId_requestKey: { companyProfileId: company.id, requestKey: data.requestKey } }, include,
      });
      if (previous) {
        if (previous.requestedById !== req.user.userId || !sameProposal(previous.proposed, data.proposed) ||
            previous.reason !== data.reason || previous.referenceRevision !== data.revision) {
          throw conflict('IDENTITY_REUSED_KEY', 'La referencia de envío ya pertenece a otra propuesta.');
        }
        return { data: detail(previous, false) };
      }
      if (await tx.companyIdentityChange.findFirst({ where: { companyProfileId: company.id, status: 'PENDING' }, select: { id: true } })) {
        throw conflict('IDENTITY_PENDING_EXISTS', 'Ya existe una solicitud pendiente para esta empresa.');
      }
      if (company.profileRevision !== data.revision) {
        throw conflict('IDENTITY_PROFILE_STALE', 'El perfil cambió. Recarga los datos antes de solicitar una modificación.');
      }
      checkRealChanges(company, data.proposed);
      const row = await tx.companyIdentityChange.create({ data: {
        companyProfileId: company.id, requestedById: req.user.userId, requestKey: data.requestKey,
        referenceRevision: company.profileRevision, proposed: data.proposed,
        previous: snapshot(company, Object.keys(data.proposed)), reason: data.reason,
      }, include });
      await audit(tx, req.user, row, 'Solicitud de identidad empresarial creada');
      return { status: 201, data: detail(row, false) };
    });
  });

  const cancel = handle('cancel', (req) => db.$transaction(async (tx) => {
    await lockCompany(tx, { userId: req.user.userId });
    const company = await ownCompany(tx, req.user);
    assertCompanyEnabled(company);
    const row = await tx.companyIdentityChange.findFirst({ where: { id: req.params.id, companyProfileId: company.id } });
    if (!row || row.requestedById !== req.user.userId) throw missing();
    if (row.status !== 'PENDING') throw resolved();
    const updated = await tx.companyIdentityChange.update({ where: { id: row.id, status: 'PENDING' },
      data: { status: 'CANCELLED', resolvedAt: new Date(), resolvedById: req.user.userId }, include });
    await audit(tx, req.user, updated, 'Solicitud de identidad empresarial cancelada');
    return { data: detail(updated, false) };
  }));

  const resolve = handle('resolve', async (req) => {
    const data = parse(decisionSchema, req.body);
    const result = await db.$transaction(async (tx) => {
      const pointer = await tx.companyIdentityChange.findUnique({ where: { id: req.params.id }, select: { companyProfileId: true } });
      if (!pointer) throw missing();
      await lockCompany(tx, { id: pointer.companyProfileId });
      await lockReviewAccount(tx, req.user);
      const row = await tx.companyIdentityChange.findUniqueOrThrow({ where: { id: req.params.id }, include });
      if ([row.requestedById, row.company.userId].includes(req.user.userId)) {
        await audit(tx, req.user, row, 'Intento rechazado de decidir solicitud propia');
        return { unauthorized: true };
      }
      if (row.status !== 'PENDING') throw resolved();
      let revision = row.company.profileRevision;
      if (data.decision === 'APPROVED') {
        if (row.company.approvalStatus !== 'APPROVED') throw unavailable();
        if (isStale(row)) {
          throw conflict('IDENTITY_PROFILE_STALE', 'Los datos de identidad vigentes cambiaron. Recarga el expediente; para aprobar se requiere una nueva solicitud.');
        }
        const proposal = valuesSchema.safeParse(row.proposed);
        if (!proposal.success || !sameProposal(proposal.data, row.proposed)) {
          throw new DecisionError(422, 'IDENTITY_PROPOSAL_INVALID', 'La propuesta ya no cumple las validaciones vigentes.');
        }
        checkRealChanges(row.company, proposal.data);
        if (proposal.data.nif) await assertNifAvailable(tx, proposal.data.nif, row.companyProfileId);
        const { profileRevision } = await tx.companyProfile.update({
          where: { id: row.companyProfileId },
          data: { ...proposal.data, profileRevision: { increment: 1 } }, select: { profileRevision: true },
        });
        revision = profileRevision;
      }
      const updated = await tx.companyIdentityChange.update({ where: { id: row.id, status: 'PENDING' },
        data: { status: data.decision, resolvedAt: new Date(), resolvedById: req.user.userId, resolutionReason: data.reason }, include });
      await audit(tx, req.user, updated, data.decision === 'APPROVED'
        ? 'Identidad empresarial aprobada y aplicada' : 'Solicitud de identidad empresarial rechazada', revision);
      await enqueueNotification(tx, {
        eventKey: 'company-identity:' + row.id + ':' + data.decision, userId: row.requestedById,
        type: 'COMPANY_IDENTITY_CHANGE', message: data.decision === 'APPROVED'
          ? 'Tu solicitud de modificación empresarial fue aprobada. Consulta el resultado en tu perfil.'
          : 'Tu solicitud de modificación empresarial fue rechazada. Consulta el resultado en tu perfil.',
        metadata: { status: data.decision },
      });
      return { data: detail(updated, true) };
    });
    if (result.unauthorized) throw denied();
    return result;
  }, { admin: true, decision: true });

  return { ownList: list(false), ownRead: read(false), create, cancel, adminList: list(true), adminRead: read(true), resolve };
}

module.exports = { createCompanyIdentityHandlers, parse, createSchema, decisionSchema, checkRealChanges, sameProposal, nifKey, canReview, lockReviewAccount };
