'use strict';

const { z } = require('zod');
const { domainError, lockApplication } = require('./applicationIntegrityService');
const internships = require('./internshipService');
const pilot = require('../config/academicPilot');

const enabled = () => internships.enabled() && process.env.INTERNSHIP_EMPLOYMENT_ENABLED === 'true';

const resultSchema = z.discriminatedUnion('status', [
  z.strictObject({ status: z.literal('HIRED'), hiredOn: z.iso.date(), position: z.string().trim().min(1).max(160).optional() }),
  z.strictObject({ status: z.literal('NOT_HIRED') }),
]);
const correctionSchema = z.strictObject({
  expectedRevision: z.number().int().positive().max(2147483646),
  reason: z.string().trim().min(3).max(1000),
  result: resultSchema,
});

function parseResult(input) {
  const result = resultSchema.parse(input);
  return { status: result.status, hiredOn: result.hiredOn ?? null, position: result.position ?? null };
}

function publicResult(row) {
  if (!row) return null;
  return {
    status: row.status,
    hiredOn: row.hiredOn?.toISOString().slice(0, 10) ?? null,
    position: row.position,
    decidedAt: row.decidedAt,
    revision: row.revision,
  };
}

const calendar = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Managua', year: 'numeric', month: '2-digit', day: '2-digit',
});
function localDay(date) {
  const parts = Object.fromEntries(calendar.formatToParts(date).map(({ type, value }) => [type, value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}

function checkHiringDate(hiredOn, endedAt, now) {
  if (hiredOn && (hiredOn < localDay(endedAt) || hiredOn > localDay(now))) {
    throw domainError('La fecha debe estar entre la finalización de la pasantía y hoy.', 400, 'INVALID_HIRING_DATE');
  }
}

const unavailable = () => domainError('Pasantía no encontrada.', 404, 'INTERNSHIP_NOT_FOUND');
const ownerScope = (userId) => ({ job: { companyProfile: { userId, approvalStatus: 'APPROVED' } } });
const statuses = ['ACCEPTED_PENDING_START', 'ACTIVE', 'COMPLETED', 'CANCELLED'];
const commitmentWhere = { internship: { status: { in: statuses } } };
const caseWhere = { OR: [commitmentWhere, internships.pendingHistorical] };

const candidateSelect = {
  id: true, jobId: true, appliedAt: true,
  job: { select: { title: true } },
  jobVersion: { select: { title: true, internshipClassification: { select: { kind: true } } } },
  user: { select: { studentProfile: { select: { firstName: true, lastName: true } } } },
};

const resultChoice = {
  status: true, hiredOn: true, position: true, decidedAt: true, revision: true,
};

function placementSelect(allHistory, companyUserId) {
  return {
    status: true, kind: true, reservedAt: true, startedAt: true, endedAt: true,
    cancelRequestedAt: true, reconciledAt: true, programCode: true,
    enrollment: { select: { observations: {
      take: 1, orderBy: [{ rosterVersion: { activatedAt: 'desc' } }, { rosterVersionId: 'desc' }],
      select: { programName: true },
    } } },
    employmentRevisions: {
      ...(companyUserId ? { where: { company: { userId: companyUserId, approvalStatus: 'APPROVED' } } } : {}),
      orderBy: { revision: allHistory ? 'asc' : 'desc' },
      ...(allHistory ? {} : { take: 1 }),
      select: { ...resultChoice, ...(allHistory ? { reason: true, actorRole: true, ...(!companyUserId ? { actorUserId: true } : {}) } : {}) },
    },
  };
}

function formatCase(record, allHistory, admin = false) {
  const { internship, user, job, jobVersion, id, jobId, appliedAt } = record;
  const history = internship?.employmentRevisions ?? [];
  return {
    applicationId: id, jobId, appliedAt,
    title: jobVersion?.title ?? job.title,
    participant: [user.studentProfile?.firstName, user.studentProfile?.lastName].filter(Boolean).join(' '),
    historical: !internship?.status && !internship?.reconciledAt,
    commitment: internships.statusView(internship),
    kind: internship?.kind ?? jobVersion?.internshipClassification?.kind ?? null,
    enrollment: internship?.programCode ? {
      code: internship.programCode,
      name: internship.enrollment?.observations[0]?.programName ?? null,
    } : null,
    outcome: publicResult(history.at(-1)),
    ...(allHistory ? { history: history.map((row, i) => ({
      previous: publicResult(history[i - 1]), result: publicResult(row), reason: row.reason, actorRole: row.actorRole,
      ...(admin ? { actorUserId: row.actorUserId } : {}),
    })) } : {}),
  };
}

const querySchema = z.strictObject({
  status: z.enum([...statuses, 'HISTORICAL']).optional(),
  page: z.coerce.number().int().min(1).max(10000).default(1),
});

async function listCompany(db, companyUserId, query) {
  const { status, page } = querySchema.parse(query);
  const scope = status === 'HISTORICAL' ? internships.pendingHistorical
    : status ? { internship: { status } } : caseWhere;
  const rows = await db.application.findMany({
    where: { ...ownerScope(companyUserId), AND: [scope, pilot.applicationWhere()] },
    select: { ...candidateSelect, internship: { select: placementSelect(false, companyUserId) } },
    orderBy: [{ appliedAt: 'desc' }, { id: 'asc' }], skip: (page - 1) * 25, take: 26,
  });
  return { rows: rows.slice(0, 25).map(row => formatCase(row, false)), page, hasNext: rows.length > 25 };
}

async function detail(db, id, companyUserId = null) {
  const row = await db.application.findFirst({
    where: { id, ...(companyUserId ? ownerScope(companyUserId) : {}), AND: [caseWhere, pilot.applicationWhere()] },
    select: { ...candidateSelect, internship: { select: placementSelect(true, companyUserId) } },
  });
  if (!row) throw unavailable();
  return formatCase(row, true, !companyUserId);
}

function sameResult(row, requested) {
  const previous = publicResult(row);
  return previous?.status === requested.status && previous.hiredOn === requested.hiredOn && previous.position === requested.position;
}

async function record(db, applicationId, actor, body, correction = false) {
  const edit = correction ? correctionSchema.parse(body) : null;
  const result = parseResult(edit?.result ?? body);
  return db.$transaction(async tx => {
    if (!correction) {
      const owned = await tx.application.findFirst({ where: { id: applicationId, ...ownerScope(actor.userId) },
        select: { job: { select: { companyProfileId: true } } } });
      if (!owned) throw unavailable();
      await require('./companyOperationPolicy').lockOperatingCompany(tx, owned.job.companyProfileId);
    }
    // T07 toma los mismos candados antes de completar la pasantía.
    const { application, job } = await lockApplication(tx, applicationId);
    await pilot.assertApplicationScope(tx, application.userId, job.companyProfileId, { requirePilot: true });
    const session = await tx.user.findUnique({ where: { id: actor.userId }, select: {
      role: true, authVersion: true, mustChangePassword: true, companyProfile: { select: { id: true, approvalStatus: true } },
    } });
    if (!session || session.role !== (correction ? 'ADMIN' : 'COMPANY') || session.authVersion !== actor.authVersion) {
      throw domainError('La sesión fue revocada. Vuelve a iniciar sesión.', 401, 'SESSION_REVOKED');
    }
    if (session.mustChangePassword) throw domainError('Debes cambiar tu contraseña.', 403, 'PASSWORD_CHANGE_REQUIRED');
    if (!correction && (session.companyProfile?.id !== job.companyProfileId || session.companyProfile.approvalStatus !== 'APPROVED')) {
      throw unavailable();
    }
    const placement = await tx.internshipPlacement.findUnique({ where: { applicationId }, select: {
      status: true, endedAt: true, institutionalRecordId: true,
    } });
    if (placement?.status !== 'COMPLETED' || !placement.endedAt) {
      throw domainError('El resultado requiere una pasantía finalizada.', 409, 'INTERNSHIP_NOT_COMPLETED');
    }
    const where = { applicationId, companyProfileId: job.companyProfileId };
    const current = await tx.internshipEmploymentRevision.findFirst({ where, orderBy: { revision: 'desc' } });
    if (!edit && current) {
      const first = current.revision === 1 ? current : await tx.internshipEmploymentRevision.findFirst({ where: { ...where, revision: 1 } });
      if (sameResult(first, result)) return { outcome: publicResult(current), replayed: true };
      throw domainError('El resultado ya existe. Una corrección requiere administración y motivo.', 409, 'EMPLOYMENT_ALREADY_RECORDED');
    }
    if (edit && current?.revision !== edit.expectedRevision) {
      const prior = await tx.internshipEmploymentRevision.findFirst({ where: {
        ...where, revision: edit.expectedRevision + 1, actorUserId: actor.userId,
      } });
      if (prior?.reason === edit.reason && sameResult(prior, result)) return { outcome: publicResult(current), replayed: true };
      throw domainError('El resultado cambió. Actualiza el expediente antes de corregir.', 409, 'EMPLOYMENT_REVISION_CONFLICT');
    }
    if (edit && sameResult(current, result)) throw domainError('Indica un cambio en el resultado.', 409, 'EMPLOYMENT_NO_CHANGE');
    const now = new Date();
    checkHiringDate(result.hiredOn, placement.endedAt, now);
    const row = await tx.internshipEmploymentRevision.create({ data: {
      ...where, status: result.status, position: result.position,
      hiredOn: result.hiredOn ? new Date(result.hiredOn + 'T00:00:00Z') : null,
      revision: (current?.revision ?? 0) + 1, actorUserId: actor.userId, actorRole: session.role,
      reason: edit?.reason ?? null, decidedAt: now,
    } });
    const outcome = publicResult(row);
    await tx.activityLog.create({ data: {
      userId: actor.userId, subjectUserId: application.userId, institutionalRecordId: placement.institutionalRecordId,
      entityName: 'InternshipEmploymentRevision', actionType: edit ? 'CORRECT_EMPLOYMENT' : 'RECORD_EMPLOYMENT',
      details: JSON.stringify({ applicationId, companyProfileId: job.companyProfileId,
        previous: publicResult(current), result: outcome, reason: edit?.reason ?? null }),
    } });
    return { outcome, replayed: false };
  });
}

module.exports = { enabled, parseResult, checkHiringDate, publicResult, listCompany, detail, record };
