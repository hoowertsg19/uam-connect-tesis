'use strict';

const prisma = require('../config/prisma');
const { recordJobEvent } = require('./auditService');
const { enqueueNotification } = require('./notificationOutboxService');
const { lockOperatingCompany } = require('./companyOperationPolicy');
const { lockCompanyJob } = require('./jobIntegrityService');

class VacancyServiceError extends Error {
  constructor(message, statusCode = 400, code = 'VACANCY_VALIDATION_ERROR') {
    super(message);
    this.name = 'VacancyServiceError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

const normalizeString = (value) =>
  typeof value === 'string' ? value.trim() : '';

const normalizeCondition = (value) => {
  const text = normalizeString(value);
  return /^(no especificad[oa]|no definid[oa])$/i.test(text) ? '' : text;
};

const normalizeBoolean = (value, fallback = false) => {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'string') {
    const lower = value.trim().toLowerCase();
    if (lower === 'true') return true;
    if (lower === 'false') return false;
  }
  return fallback;
};

const normalizeInteger = (value) => {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return Math.round(value);
  }

  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) {
      return Math.round(parsed);
    }
  }

  return null;
};

const normalizeOpportunityType = (value) => {
  const raw = normalizeString(value).toUpperCase();
  if (!raw) return null;
  if (
    raw === 'INTERNSHIP' ||
    raw.includes('PASANT') ||
    raw.includes('PRACTIC') ||
    raw.includes('INTERN')
  ) {
    return 'INTERNSHIP';
  }
  if (
    raw === 'VACANCY' ||
    raw.includes('VACANT') ||
    raw.includes('EMPLEO') ||
    raw.includes('TIEMPO') ||
    raw.includes('JUNIOR') ||
    raw.includes('SENIOR')
  ) {
    return 'VACANCY';
  }
  return null;
};

const normalizeDate = (value) => {
  if (!value) return null;
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value;
  if (typeof value === 'string' && value.trim()) {
    const parsed = new Date(value.trim());
    if (!Number.isNaN(parsed.getTime())) return parsed;
  }
  return 'INVALID_DATE';
};

const ALLOWED_MODALITIES = new Set(['ON_SITE', 'HYBRID', 'REMOTE']);
const SALARY_MIN_ALLOWED = 0;
const SALARY_MAX_ALLOWED = 50000;
const DEFAULT_SLOTS_AVAILABLE = 1;
const DEFAULT_APPLICATION_LIMIT = 25;
const MAX_SLOTS_AVAILABLE = 100;
const MAX_APPLICATION_LIMIT = 500;

const readCapacityInteger = (value, fallback, field, max) => {
  if (value === undefined) return fallback;
  const parsed = typeof value === 'string' && /^\d+$/.test(value.trim())
    ? Number(value.trim())
    : value;
  if (!Number.isSafeInteger(parsed) || parsed < 1 || parsed > max) {
    throw new VacancyServiceError(`${field} debe ser un número entero entre 1 y ${max}.`);
  }
  return parsed;
};

const normalizeTargetCareers = (value) => {
  if (!Array.isArray(value)) return [];
  return value
    .map((career) => normalizeString(career))
    .filter((career) => career.length > 0);
};

/**
 * Sanitiza y valida el payload de una oportunidad laboral o pasantía (RF-03, RN-10, CA-04, Tabla 7).
 */
const sanitizeVacancyPayload = (payload = {}, { isDraft = false, companyEmail = null } = {}) => {
  const title = normalizeString(payload.title);
  const description = normalizeString(payload.description);
  const requirements = normalizeString(payload.requirements);
  const sectorRaw = normalizeString(payload.sector);
  const locationRaw = normalizeString(payload.location);
  const opportunityType = normalizeOpportunityType(payload.opportunityType) || (isDraft ? 'VACANCY' : null);
  const modalityRaw = normalizeString(payload.modality).toUpperCase();
  const targetCareers = normalizeTargetCareers(payload.targetCareers);
  const schedule = normalizeCondition(payload.schedule);
  const contactDetails = normalizeCondition(payload.contactDetails);
  const benefitsConditions = normalizeCondition(payload.benefitsConditions);
  const applicationDeadline = normalizeDate(payload.applicationDeadline);
  const offersSalary = normalizeBoolean(payload.offersSalary, false);
  const salaryMinInput = normalizeInteger(payload.salaryMin);
  const salaryMaxInput = normalizeInteger(payload.salaryMax);
  const salaryRangeRaw = normalizeString(payload.salaryRange);
  const slotsAvailable = readCapacityInteger(
    payload.slotsAvailable, DEFAULT_SLOTS_AVAILABLE, 'slotsAvailable', MAX_SLOTS_AVAILABLE,
  );
  const applicationLimit = readCapacityInteger(
    payload.applicationLimit,
    Math.min(MAX_APPLICATION_LIMIT, Math.max(DEFAULT_APPLICATION_LIMIT, slotsAvailable * 10)),
    'applicationLimit',
    MAX_APPLICATION_LIMIT,
  );
  if (applicationLimit < slotsAvailable) {
    throw new VacancyServiceError('applicationLimit debe ser mayor o igual a slotsAvailable.');
  }

  const titleWasEmpty = title.length === 0;

  if (applicationDeadline === 'INVALID_DATE') {
    throw new VacancyServiceError(
      'El campo applicationDeadline no tiene un formato de fecha válido (ISO 8601).',
      400,
      'INVALID_DEADLINE_FORMAT',
    );
  }

  if (!isDraft) {
    // 1. Título y descripción (Grupo 1 P2) + requisitos
    if (!title || !description || !requirements) {
      throw new VacancyServiceError(
        'Los campos title, description y requirements son obligatorios para enviar a revisión (RN-10).',
        400,
        'MISSING_MANDATORY_P2_FIELDS',
      );
    }

    if (!opportunityType) {
      throw new VacancyServiceError(
        'El campo opportunityType es obligatorio y debe ser VACANCY o INTERNSHIP.',
        400,
        'INVALID_OPPORTUNITY_TYPE',
      );
    }

    // 2. Perfil o carrera objetivo (Grupo 2 P2)
    if (!Array.isArray(payload.targetCareers) || targetCareers.length === 0) {
      throw new VacancyServiceError(
        'Debes enviar al menos una carrera o perfil académico objetivo en targetCareers (RN-10).',
        400,
        'MISSING_TARGET_CAREERS',
      );
    }

    // 3. Modalidad y ubicación (Grupo 3 P2: ubicación obligatoria salvo modalidad remota)
    if (!modalityRaw || !ALLOWED_MODALITIES.has(modalityRaw)) {
      throw new VacancyServiceError(
        'El campo modality es obligatorio y debe ser ON_SITE, HYBRID o REMOTE.',
        400,
        'INVALID_MODALITY',
      );
    }

    if (modalityRaw !== 'REMOTE' && !locationRaw) {
      throw new VacancyServiceError(
        'El campo location es obligatorio para oportunidades en modalidad presencial (ON_SITE) o híbrida (HYBRID) (RN-10).',
        400,
        'MISSING_LOCATION',
      );
    }

    // 4. Horario o dedicación estimada (Grupo 4 P2)
    if (!schedule) {
      throw new VacancyServiceError(
        'El campo schedule (horario o dedicación estimada) es obligatorio para enviar a revisión (RN-10).',
        400,
        'MISSING_SCHEDULE',
      );
    }

    // 5. Datos de contacto de la oferta (Grupo 5 P2)
    if (!contactDetails) {
      throw new VacancyServiceError(
        'El campo contactDetails (datos de contacto de la oferta) es obligatorio para enviar a revisión (RN-10).',
        400,
        'MISSING_CONTACT_DETAILS',
      );
    }

    // 6. Beneficios, estipendio o condiciones ofrecidas (Grupo 6 P2)
    if (!benefitsConditions) {
      throw new VacancyServiceError(
        'El campo benefitsConditions (beneficios, estipendio o condiciones ofrecidas) es obligatorio para enviar a revisión (RN-10).',
        400,
        'MISSING_BENEFITS_CONDITIONS',
      );
    }

    if (applicationDeadline && applicationDeadline <= new Date()) {
      throw new VacancyServiceError(
        'La fecha límite de postulación (applicationDeadline) debe ser posterior a la fecha actual.',
        400,
        'DEADLINE_IN_PAST',
      );
    }

  }

  let salaryMin = null;
  let salaryMax = null;
  let salaryRange = null;

  if (offersSalary) {
    if (!isDraft) {
      if (salaryMinInput === null || salaryMaxInput === null) {
        throw new VacancyServiceError(
          'Si offersSalary es true, debes enviar salaryMin y salaryMax.',
          400,
        );
      }

      if (
        salaryMinInput < SALARY_MIN_ALLOWED ||
        salaryMaxInput > SALARY_MAX_ALLOWED
      ) {
        throw new VacancyServiceError(
          `El rango salarial debe estar entre ${SALARY_MIN_ALLOWED} y ${SALARY_MAX_ALLOWED}.`,
          400,
        );
      }

      if (salaryMinInput > salaryMaxInput) {
        throw new VacancyServiceError(
          'salaryMin no puede ser mayor que salaryMax.',
          400,
        );
      }

      salaryMin = salaryMinInput;
      salaryMax = salaryMaxInput;
      salaryRange = salaryRangeRaw.length > 0
        ? salaryRangeRaw
        : `USD ${salaryMin} - ${salaryMax}`;
    } else {
      const safeMin = salaryMinInput;
      const safeMax = salaryMaxInput;

      if (
        safeMin !== null &&
        safeMax !== null &&
        safeMin >= SALARY_MIN_ALLOWED &&
        safeMax <= SALARY_MAX_ALLOWED &&
        safeMin <= safeMax
      ) {
        salaryMin = safeMin;
        salaryMax = safeMax;
      }

      salaryRange = salaryRangeRaw.length > 0
        ? salaryRangeRaw
        : (salaryMin !== null && salaryMax !== null
          ? `USD ${salaryMin} - ${salaryMax}`
          : null);
    }
  }

  return {
    title,
    description,
    requirements: requirements || null,
    sector: sectorRaw.length > 0 ? sectorRaw : null,
    location: locationRaw || null,
    opportunityType: opportunityType || 'VACANCY',
    modality: ALLOWED_MODALITIES.has(modalityRaw) ? modalityRaw : 'ON_SITE',
    targetCareers,
    schedule: schedule.length > 0 ? schedule : null,
    contactDetails: contactDetails.length > 0 ? contactDetails : null,
    benefitsConditions: benefitsConditions.length > 0 ? benefitsConditions : null,
    applicationDeadline: applicationDeadline instanceof Date ? applicationDeadline : null,
    offersSalary,
    salaryMin,
    salaryMax,
    salaryRange,
    slotsAvailable,
    applicationLimit,
    titleWasEmpty,
  };
};

const mergeJobWithPayload = (job, payload = {}) => ({
  title: payload.title ?? job.title,
  description: payload.description ?? job.description,
  requirements: payload.requirements !== undefined ? payload.requirements : job.requirements,
  sector: payload.sector ?? job.sector,
  location: payload.location !== undefined ? payload.location : job.location,
  opportunityType: payload.opportunityType ?? job.opportunityType,
  modality: payload.modality ?? job.modality,
  targetCareers: Array.isArray(payload.targetCareers)
    ? payload.targetCareers
    : (job.targetCareers ?? []),
  schedule: payload.schedule ?? job.schedule,
  contactDetails: payload.contactDetails ?? job.contactDetails,
  benefitsConditions: payload.benefitsConditions ?? job.benefitsConditions,
  applicationDeadline: payload.applicationDeadline !== undefined ? payload.applicationDeadline : job.applicationDeadline,
  offersSalary: payload.offersSalary ?? job.offersSalary,
  salaryMin: payload.salaryMin ?? job.salaryMin,
  salaryMax: payload.salaryMax ?? job.salaryMax,
  salaryRange: payload.salaryRange ?? job.salaryRange,
  slotsAvailable: payload.slotsAvailable !== undefined ? payload.slotsAvailable : job.slotsAvailable,
  applicationLimit: payload.applicationLimit !== undefined ? payload.applicationLimit : job.applicationLimit,
});

const buildJobPersistenceData = (sanitizedPayload, status) => ({
  title: sanitizedPayload.title,
  description: sanitizedPayload.description,
  requirements: sanitizedPayload.requirements,
  sector: sanitizedPayload.sector,
  location: sanitizedPayload.location,
  opportunityType: sanitizedPayload.opportunityType,
  modality: sanitizedPayload.modality,
  targetCareers: sanitizedPayload.targetCareers,
  schedule: sanitizedPayload.schedule,
  contactDetails: sanitizedPayload.contactDetails,
  benefitsConditions: sanitizedPayload.benefitsConditions,
  applicationDeadline: sanitizedPayload.applicationDeadline,
  offersSalary: sanitizedPayload.offersSalary,
  salaryMin: sanitizedPayload.salaryMin,
  salaryMax: sanitizedPayload.salaryMax,
  salaryRange: sanitizedPayload.salaryRange,
  slotsAvailable: sanitizedPayload.slotsAvailable,
  applicationLimit: sanitizedPayload.applicationLimit,
  status,
});

const buildImmutableSnapshotFromPayload = (sanitizedPayload) => ({
  title: sanitizedPayload.title,
  description: sanitizedPayload.description,
  requirements: sanitizedPayload.requirements,
  sector: sanitizedPayload.sector,
  location: sanitizedPayload.location,
  opportunityType: sanitizedPayload.opportunityType,
  modality: sanitizedPayload.modality,
  targetCareers: sanitizedPayload.targetCareers,
  schedule: sanitizedPayload.schedule,
  contactDetails: sanitizedPayload.contactDetails,
  benefitsConditions: sanitizedPayload.benefitsConditions,
  applicationDeadline: sanitizedPayload.applicationDeadline
    ? sanitizedPayload.applicationDeadline.toISOString()
    : null,
  offersSalary: sanitizedPayload.offersSalary,
  salaryMin: sanitizedPayload.salaryMin,
  salaryMax: sanitizedPayload.salaryMax,
  salaryRange: sanitizedPayload.salaryRange,
  slotsAvailable: sanitizedPayload.slotsAvailable,
  applicationLimit: sanitizedPayload.applicationLimit,
});

const getCompanyProfileByUserId = async (userId) => {
  return prisma.companyProfile.findUnique({
    where: { userId },
    include: { user: { select: { email: true } } },
  });
};

const enqueueAdminsNewVacancyNotification = async (tx, { companyName, job, eventKeySuffix }) => {
  const admins = await tx.user.findMany({
    where: { role: 'ADMIN' },
    select: { id: true },
  });

  for (const admin of admins) {
    await enqueueNotification(tx, {
      eventKey: `JOB_SUBMIT:${job.id}:${eventKeySuffix}`,
      userId: admin.id,
      type: 'VACANCY_STATUS',
      message: `La empresa ${companyName} envió la oportunidad "${job.title}" para revisión institucional.`,
      metadata: { jobId: job.id, companyName },
    });
  }
};

/**
 * Crea una nueva oportunidad y la envía directamente a `PENDING_APPROVAL`,
 * registrando `EV_JOB_01` (creación) + `EV_JOB_02` (envío a revisión con snapshot inmutable).
 */
const createVacancyForCompany = async ({
  userId,
  payload,
  enforceApprovedCompany = true,
  notifyAdmins = true,
}) => {
  if (!userId) {
    throw new VacancyServiceError('Usuario autenticado inválido.', 401);
  }

  const companyProfile = await getCompanyProfileByUserId(userId);
  if (!companyProfile) {
    throw new VacancyServiceError(
      'No se encontró el perfil de empresa asociado a tu cuenta.',
      404,
    );
  }

  if (enforceApprovedCompany && companyProfile.approvalStatus !== 'APPROVED') {
    throw new VacancyServiceError(
      'Tu empresa debe estar aprobada por el administrador antes de publicar oportunidades (RN-02).',
      403,
      'COMPANY_NOT_APPROVED',
    );
  }

  const sanitizedPayload = sanitizeVacancyPayload(payload, {
    isDraft: false,
    companyEmail: companyProfile.user?.email,
  });
  const submittedSnapshot = buildImmutableSnapshotFromPayload(sanitizedPayload);

  const job = await prisma.$transaction(async (tx) => {
    await lockOperatingCompany(tx, companyProfile.id);
    const created = await tx.job.create({
      data: {
        companyProfileId: companyProfile.id,
        ...buildJobPersistenceData(sanitizedPayload, 'PENDING_APPROVAL'),
      },
    });

    await recordJobEvent(tx, {
      jobId: created.id,
      eventType: 'EV_JOB_01',
      actorUserId: userId,
      previousStatus: null,
      newStatus: 'DRAFT',
      metadata: { source: 'direct_create' },
    });

    const submitEvent = await recordJobEvent(tx, {
      jobId: created.id,
      eventType: 'EV_JOB_02',
      actorUserId: userId,
      previousStatus: 'DRAFT',
      newStatus: 'PENDING_APPROVAL',
      metadata: { submittedSnapshot },
    });

    if (notifyAdmins) {
      await enqueueAdminsNewVacancyNotification(tx, {
        companyName: companyProfile.companyName,
        job: created,
        eventKeySuffix: submitEvent.id,
      });
    }

    return created;
  });

  return { job, companyProfile };
};

/**
 * Guarda o actualiza una oportunidad en estado editable (`DRAFT`, `REJECTED` o `PAUSED`).
 * Bloquea estrictamente cualquier edición mientras esté en `PENDING_APPROVAL` (CA-04, CP-05).
 */
const saveDraftVacancyForCompany = async ({
  userId,
  payload,
  jobId,
}) => {
  if (!userId) {
    throw new VacancyServiceError('Usuario autenticado inválido.', 401);
  }

  const companyProfile = await getCompanyProfileByUserId(userId);
  if (!companyProfile) {
    throw new VacancyServiceError(
      'No se encontró el perfil de empresa asociado a tu cuenta.',
      404,
    );
  }

  let sanitizedPayload;
  let job;

  if (jobId) {
    job = await prisma.$transaction(async (tx) => {
      const existing = await lockCompanyJob(tx, jobId, companyProfile.id);

    if (!existing) {
      throw new VacancyServiceError('Oportunidad no encontrada.', 404);
    }

    if (existing.status === 'PENDING_APPROVAL') {
      throw new VacancyServiceError(
        'No puedes editar una oportunidad mientras se encuentra en revisión institucional (PENDING_APPROVAL) (CA-04).',
        409,
        'JOB_LOCKED_IN_REVIEW',
      );
    }

    if (!['DRAFT', 'REJECTED', 'PAUSED'].includes(existing.status)) {
      throw new VacancyServiceError(
        'Solo puedes editar oportunidades en estado DRAFT, REJECTED o PAUSED (en revisión material).',
        409,
        'JOB_NOT_EDITABLE',
      );
    }

    const merged = mergeJobWithPayload(existing, payload);
    sanitizedPayload = sanitizeVacancyPayload(merged, {
      isDraft: true,
      companyEmail: companyProfile.user?.email,
    });

    const nextStatus = existing.status === 'PAUSED' ? 'PAUSED' : 'DRAFT';

      const updated = await tx.job.update({
        where: { id: existing.id },
        data: buildJobPersistenceData(sanitizedPayload, nextStatus),
      });

      await recordJobEvent(tx, {
        jobId: existing.id,
        eventType: 'EV_JOB_08',
        actorUserId: userId,
        previousStatus: existing.status,
        newStatus: nextStatus,
        previousVersionId: existing.currentVersionId,
        metadata: {
          hasUnapprovedMaterialChanges: Boolean(existing.currentVersionId),
          editedFields: Object.keys(payload || {}),
        },
      });

      return updated;
    });
  } else {
    sanitizedPayload = sanitizeVacancyPayload(payload, {
      isDraft: true,
      companyEmail: companyProfile.user?.email,
    });

    job = await prisma.$transaction(async (tx) => {
      await lockOperatingCompany(tx, companyProfile.id);
      const created = await tx.job.create({
        data: {
          companyProfileId: companyProfile.id,
          ...buildJobPersistenceData(sanitizedPayload, 'DRAFT'),
        },
      });

      await recordJobEvent(tx, {
        jobId: created.id,
        eventType: 'EV_JOB_01',
        actorUserId: userId,
        previousStatus: null,
        newStatus: 'DRAFT',
      });

      return created;
    });
  }

  return {
    job,
    companyProfile,
    titleWasEmpty: sanitizedPayload.titleWasEmpty,
  };
};

/**
 * Envía una oportunidad en estado `DRAFT`, `REJECTED` o `PAUSED` a revisión (`PENDING_APPROVAL`),
 * validando todos los campos obligatorios de P2 y registrando `EV_JOB_02` con snapshot inmutable.
 */
const publishDraftVacancyForCompany = async ({
  userId,
  jobId,
  payload = {},
  enforceApprovedCompany = true,
  notifyAdmins = true,
}) => {
  if (!userId) {
    throw new VacancyServiceError('Usuario autenticado inválido.', 401);
  }

  if (!jobId) {
    throw new VacancyServiceError('jobId es obligatorio para enviar la oportunidad a revisión.', 400);
  }

  const companyProfile = await getCompanyProfileByUserId(userId);
  if (!companyProfile) {
    throw new VacancyServiceError(
      'No se encontró el perfil de empresa asociado a tu cuenta.',
      404,
    );
  }

  if (enforceApprovedCompany && companyProfile.approvalStatus !== 'APPROVED') {
    throw new VacancyServiceError(
      'Tu empresa debe estar aprobada por el administrador antes de publicar oportunidades (RN-02).',
      403,
      'COMPANY_NOT_APPROVED',
    );
  }

  const job = await prisma.$transaction(async (tx) => {
    const existing = await lockCompanyJob(tx, jobId, companyProfile.id);

  if (!existing) {
    throw new VacancyServiceError('Oportunidad no encontrada.', 404);
  }

  if (existing.status === 'PENDING_APPROVAL') {
    throw new VacancyServiceError(
      'La oportunidad ya se encuentra en revisión institucional (PENDING_APPROVAL).',
      409,
      'ALREADY_PENDING_APPROVAL',
    );
  }

  if (!['DRAFT', 'REJECTED', 'PAUSED'].includes(existing.status)) {
    throw new VacancyServiceError(
      'Solo puedes enviar a revisión oportunidades en estado DRAFT, REJECTED o PAUSED.',
      409,
      'INVALID_STATUS_FOR_SUBMISSION',
    );
  }

  const merged = mergeJobWithPayload(existing, payload);
  const sanitizedPayload = sanitizeVacancyPayload(merged, {
    isDraft: false,
    companyEmail: companyProfile.user?.email,
  });
  const submittedSnapshot = buildImmutableSnapshotFromPayload(sanitizedPayload);

    const updated = await tx.job.update({
      where: { id: existing.id },
      data: buildJobPersistenceData(sanitizedPayload, 'PENDING_APPROVAL'),
    });

    const submitEvent = await recordJobEvent(tx, {
      jobId: existing.id,
      eventType: 'EV_JOB_02',
      actorUserId: userId,
      previousStatus: existing.status,
      newStatus: 'PENDING_APPROVAL',
      previousVersionId: existing.currentVersionId,
      metadata: { submittedSnapshot },
    });

    if (notifyAdmins) {
      await enqueueAdminsNewVacancyNotification(tx, {
        companyName: companyProfile.companyName,
        job: updated,
        eventKeySuffix: submitEvent.id,
      });
    }

    return updated;
  });

  return { job, companyProfile };
};

module.exports = {
  VacancyServiceError,
  sanitizeVacancyPayload,
  mergeJobWithPayload,
  buildJobPersistenceData,
  buildImmutableSnapshotFromPayload,
  createVacancyForCompany,
  saveDraftVacancyForCompany,
  publishDraftVacancyForCompany,
};
