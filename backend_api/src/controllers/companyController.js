/**
 * src/controllers/companyController.js
 * Módulo de Empresas — Bolsa de Trabajo UAM (UAM Connect)
 *
 * Alineado con RF-03, RF-04, RF-06, RN-03, RN-04, RN-05, RN-10, RN-11, RN-12, RN-15, CA-04, CA-06.
 */

const prisma = require('../config/prisma');
const { cvMetadataSelect, publicApplicationCv } = require('../utils/cvFormats');
const { sendCvReference } = require('../utils/cvStorage');
const { lockApplication, assertCompanyTransition, domainError } = require('../services/applicationIntegrityService');
const internships = require('../services/internshipService');
const pilot = require('../config/academicPilot');
const { lockOperatingCompany, publicJobWhere } = require('../services/companyOperationPolicy');
const { lockCompanyJob, snapshotData, hasMaterialChanges } = require('../services/jobIntegrityService');
const { reviewVacancyQuality } = require('../services/aiService');
const {
  createVacancyForCompany,
  saveDraftVacancyForCompany,
  publishDraftVacancyForCompany,
  VacancyServiceError,
} = require('../services/vacancyService');
const { recordJobEvent, recordApplicationEvent } = require('../services/auditService');
const { enqueueNotification } = require('../services/notificationOutboxService');
const { readApplicationFilters } = require('../utils/queryFilters');

const COMPANY_JOB_STATUSES = new Set([
  'DRAFT',
  'PENDING_APPROVAL',
  'OPEN',
  'PAUSED',
  'CLOSED',
  'ARCHIVED',
  'REJECTED',
]);

const response = (res, statusCode, success, data, message, extra = {}) =>
  res.status(statusCode).json({ success, data, message, ...extra });

const getCompanyProfile = async (userId) =>
  prisma.companyProfile.findUnique({ where: { userId } });

const readPositiveInt = (value, fallback) => {
  const parsed = Number.parseInt(value, 10);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
};

const buildCapacitySnapshot = ({ job, totalApplications = 0, acceptedApplications = 0 }) => {
  const slotsAvailable = readPositiveInt(job?.slotsAvailable, 1);
  const applicationLimit = Math.max(
    slotsAvailable,
    readPositiveInt(job?.applicationLimit, Math.max(25, slotsAvailable * 10)),
  );
  const availableSlots = Math.max(0, slotsAvailable - acceptedApplications);
  const remainingApplicationSlots = Math.max(0, applicationLimit - totalApplications);
  const deadlinePassed =
    job?.applicationDeadline && new Date(job.applicationDeadline) <= new Date();

  const capacityStatus = availableSlots <= 0
    ? 'FILLED'
    : remainingApplicationSlots <= 0
      ? 'APPLICATION_LIMIT_REACHED'
      : deadlinePassed
        ? 'DEADLINE_EXPIRED'
        : 'ACCEPTING';

  return {
    slotsAvailable,
    applicationLimit,
    acceptedApplications,
    availableSlots,
    remainingApplicationSlots,
    capacityStatus,
    isAcceptingApplications: job?.status === 'OPEN' && capacityStatus === 'ACCEPTING',
  };
};

const serializeJobSummary = (job) => ({
  jobId: job.id,
  id: job.id,
  title: job.title,
  description: job.description,
  requirements: job.requirements,
  sector: job.sector,
  location: job.location,
  modality: job.modality,
  opportunityType: job.opportunityType,
  targetCareers: job.targetCareers,
  schedule: job.schedule,
  contactDetails: job.contactDetails,
  benefitsConditions: job.benefitsConditions,
  applicationDeadline: job.applicationDeadline,
  offersSalary: job.offersSalary,
  salaryMin: job.salaryMin,
  salaryMax: job.salaryMax,
  salaryRange: job.salaryRange,
  slotsAvailable: job.slotsAvailable,
  applicationLimit: job.applicationLimit,
  status: job.status,
  currentVersionId: job.currentVersionId,
  publishedAt: job.publishedAt,
  reactivationReviewRequired: job.reactivationReviewRequired,
  archivedAt: job.archivedAt,
  createdAt: job.createdAt,
  updatedAt: job.updatedAt,
});

/**
 * POST /api/company/jobs
 */
const createJob = async (req, res) => {
  try {
    const userId = req.user.userId || req.user.id;
    const { job } = await createVacancyForCompany({
      userId,
      payload: req.body,
      enforceApprovedCompany: true,
      notifyAdmins: true,
    });

    return response(
      res,
      201,
      true,
      serializeJobSummary(job),
      'Tu oferta está en revisión institucional. Podrá recibir postulaciones cuando sea aprobada.',
    );
  } catch (error) {
    if (error.statusCode) {
      return response(res, error.statusCode, false, null, error.message, { code: error.code });
    }
    console.error('[companyController] createJob:', error);
    return response(res, 500, false, null, 'Error interno al crear la oportunidad.');
  }
};

/**
 * POST /api/company/jobs/drafts
 */
const saveDraftJob = async (req, res) => {
  try {
    const userId = req.user.userId || req.user.id;
    const { jobId, ...payload } = req.body || {};

    const { job, titleWasEmpty } = await saveDraftVacancyForCompany({
      userId,
      payload,
      jobId,
    });

    return response(
      res,
      200,
      true,
      {
        ...serializeJobSummary(job),
        titleWasEmpty,
      },
      titleWasEmpty
        ? 'Borrador guardado. Agrega un título cuando estés listo para publicar.'
        : 'Tu borrador está guardado. Puedes retomarlo desde Vacantes.',
    );
  } catch (error) {
    if (error.statusCode) {
      return response(res, error.statusCode, false, null, error.message, { code: error.code });
    }
    console.error('[companyController] saveDraftJob:', error);
    return response(res, 500, false, null, 'Error interno al guardar el borrador.');
  }
};

/**
 * POST /api/company/jobs/:jobId/publish
 * Alias: POST /api/company/jobs/:jobId/submit
 */
const publishDraftJob = async (req, res) => {
  try {
    const userId = req.user.userId || req.user.id;
    const { jobId } = req.params;

    const { job } = await publishDraftVacancyForCompany({
      userId,
      jobId,
      payload: req.body || {},
      enforceApprovedCompany: true,
      notifyAdmins: true,
    });

    return response(
      res,
      200,
      true,
      serializeJobSummary(job),
      'Oportunidad enviada a revisión institucional del administrador.',
    );
  } catch (error) {
    if (error.statusCode) {
      return response(res, error.statusCode, false, null, error.message, { code: error.code });
    }
    console.error('[companyController] publishDraftJob:', error);
    return response(res, 500, false, null, 'Error interno al enviar la oportunidad a revisión.');
  }
};

/**
 * POST /api/company/jobs/:jobId/revise
 * Inicia una revisión material sobre una oportunidad publicada (`OPEN`),
 * pasándola a `PAUSED` y registrando `EV_JOB_05` (RN-11, CA-04).
 */
const reviseMyJob = async (req, res) => {
  try {
    const userId = req.user.userId || req.user.id;
    const company = await getCompanyProfile(userId);
    if (!company) throw domainError('Perfil de empresa no encontrado.', 404, 'COMPANY_NOT_FOUND');
    const { jobId } = req.params;
    const updated = await prisma.$transaction(async (tx) => {
      const job = await lockCompanyJob(tx, jobId, company.id);
      if (job.status !== 'OPEN' || !job.currentVersionId) throw domainError('Solo puedes iniciar una revisión material de una oportunidad publicada OPEN.', 409, 'INVALID_STATUS_FOR_REVISION');
      const paused = await tx.job.update({ where: { id: jobId }, data: { status: 'PAUSED' } });
      await recordJobEvent(tx, {
        jobId, eventType: 'EV_JOB_05', actorUserId: userId, previousStatus: job.status, newStatus: 'PAUSED', previousVersionId: job.currentVersionId,
        reason: String(req.body?.reason || 'Inicio de revisión material para nueva versión.').trim(), metadata: { materialRevisionStarted: true },
      });
      return paused;
    });
    return response(res, 200, true, serializeJobSummary(updated), 'Oportunidad pausada para revisión material.');
  } catch (error) {
    return response(res, error.statusCode || 500, false, null, error.statusCode ? error.message : 'No se pudo iniciar la revisión.', { code: error.code });
  }
};

/**
 * POST /api/company/jobs/:jobId/discard-revision
 * Descarta cambios materiales no aprobados de una oportunidad en estado `PAUSED`
 * restaurando los campos de su última versión aprobada (`currentVersion`).
 */
const discardJobRevision = async (req, res) => {
  try {
    const userId = req.user.userId || req.user.id;
    const company = await getCompanyProfile(userId);
    if (!company) throw domainError('Perfil de empresa no encontrado.', 404, 'COMPANY_NOT_FOUND');
    const { jobId } = req.params;
    const restored = await prisma.$transaction(async (tx) => {
      const job = await lockCompanyJob(tx, jobId, company.id, { currentVersion: true });
      if (job.status !== 'PAUSED' || !job.currentVersion) throw domainError('Solo puedes descartar una revisión pausada con versión publicada.', 409, 'INVALID_STATUS_FOR_DISCARD');
      const updated = await tx.job.update({ where: { id: jobId }, data: snapshotData(job.currentVersion) });
      await recordJobEvent(tx, {
        jobId, eventType: 'EV_JOB_08', actorUserId: userId, previousStatus: job.status, newStatus: job.status,
        previousVersionId: job.currentVersionId, newVersionId: job.currentVersionId,
        reason: 'Revisión material descartada; restaurada la versión publicada.', metadata: { hasUnapprovedMaterialChanges: false, revisionDiscarded: true },
      });
      return updated;
    });
    return response(res, 200, true, serializeJobSummary(restored), 'Cambios descartados; se restauró la versión aprobada.');
  } catch (error) {
    return response(res, error.statusCode || 500, false, null, error.statusCode ? error.message : 'No se pudo descartar la revisión.', { code: error.code });
  }
};

/**
 * POST /api/company/jobs/quality-review
 * Revisor asistivo de calidad de publicación (RN-15, Sección 4.10.3).
 */
const reviewJobQuality = async (req, res) => {
  try {
    const result = await reviewVacancyQuality(req.body || {});
    return response(
      res,
      200,
      true,
      result,
      result.isReadyForSubmission
        ? 'El anuncio cumple con los campos obligatorios y no presenta contradicciones detectadas.'
        : 'Se detectaron observaciones o campos pendientes antes de enviar a revisión.',
    );
  } catch (error) {
    console.error('[companyController] reviewJobQuality:', error);
    return response(res, 500, false, null, 'Error interno al ejecutar el revisor de calidad.');
  }
};

/**
 * GET /api/company/jobs
 */
const getMyJobs = async (req, res) => {
  try {
    const companyProfile = await getCompanyProfile(req.user.userId || req.user.id);
    if (!companyProfile) {
      return response(res, 404, false, null, 'Perfil de empresa no encontrado.');
    }

    const statusFilter = String(req.query.status || '').trim().toUpperCase();
    if (statusFilter && !COMPANY_JOB_STATUSES.has(statusFilter)) {
      return response(
        res,
        400,
        false,
        null,
        `Filtro status inválido. Usa: ${Array.from(COMPANY_JOB_STATUSES).join(', ')}.`,
      );
    }

    const jobs = await prisma.job.findMany({
      where: {
        companyProfileId: companyProfile.id,
        ...(statusFilter ? { status: statusFilter } : {}),
      },
      include: {
        currentVersion: {
          select: { id: true, versionNumber: true, createdAt: true },
        },
        _count: { select: { applications: true, versions: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    const enriched = await Promise.all(
      jobs.map(async (job) => {
        const [pending, reviewing, accepted, rejected, withdrawn] = await Promise.all([
          prisma.application.count({ where: { jobId: job.id, status: 'PENDING' } }),
          prisma.application.count({ where: { jobId: job.id, status: 'REVIEWING' } }),
          prisma.application.count({ where: { jobId: job.id, status: 'ACCEPTED' } }),
          prisma.application.count({ where: { jobId: job.id, status: 'REJECTED' } }),
          prisma.application.count({ where: { jobId: job.id, status: 'WITHDRAWN' } }),
        ]);
        const activeApplications = pending + reviewing + accepted + rejected;
        return {
          ...job,
          versionNumber: job.currentVersion?.versionNumber || 0,
          applicationStats: {
            total: job._count.applications,
            active: activeApplications,
            pending,
            reviewing,
            accepted,
            rejected,
            withdrawn,
          },
          capacity: buildCapacitySnapshot({
            job,
            totalApplications: activeApplications,
            acceptedApplications: accepted,
          }),
        };
      }),
    );

    return response(
      res,
      200,
      true,
      enriched,
      statusFilter
        ? `Tienes ${jobs.length} oportunidad(es) con estado ${statusFilter}.`
        : `Tienes ${jobs.length} oportunidad(es) registrada(s).`,
    );
  } catch (error) {
    console.error('[companyController] getMyJobs:', error);
    return response(res, 500, false, null, 'Error interno al obtener tus oportunidades.');
  }
};

/**
 * PATCH /api/company/jobs/:jobId/status
 * Body: { status: "OPEN" | "PAUSED" | "CLOSED" | "ARCHIVED", reason?: string }
 */
const updateMyJobStatus = async (req, res) => {
  try {
    const userId = req.user.userId || req.user.id;
    const company = await getCompanyProfile(userId);
    if (!company) throw domainError('Perfil de empresa no encontrado.', 404, 'COMPANY_NOT_FOUND');
    const { jobId } = req.params;
    const status = String(req.body?.status || '').trim().toUpperCase();
    const reason = String(req.body?.reason || '').trim();
    if (!['OPEN', 'PAUSED', 'CLOSED', 'ARCHIVED'].includes(status)) throw domainError('Estado inválido. Usa OPEN, PAUSED, CLOSED o ARCHIVED.', 400, 'INVALID_JOB_STATUS');
    if (status === 'ARCHIVED' && reason.length < 5) throw domainError('Indica un motivo de al menos 5 caracteres para archivar.', 400, 'MISSING_ARCHIVE_REASON');
    const updated = await prisma.$transaction(async (tx) => {
      const job = await lockCompanyJob(tx, jobId, company.id, { currentVersion: true });
      const transitions = { OPEN: ['PAUSED', 'CLOSED', 'ARCHIVED'], PAUSED: ['OPEN', 'CLOSED', 'ARCHIVED'], CLOSED: ['ARCHIVED'], REJECTED: ['ARCHIVED'] };
      if (!(transitions[job.status] || []).includes(status)) throw domainError(`No se puede cambiar de ${job.status} a ${status}.`, 409, status === 'OPEN' ? 'REQUIRES_ADMIN_APPROVAL' : 'INVALID_JOB_STATUS_TRANSITION');
      if (status === 'OPEN') {
        if (job.reactivationReviewRequired) throw domainError('Envía la oportunidad a revisión administrativa antes de reabrirla.', 409, 'REQUIRES_ADMIN_APPROVAL');
        if (!job.currentVersionId || !job.currentVersion) throw domainError('Se requiere aprobación institucional antes de publicar.', 409, 'REQUIRES_ADMIN_APPROVAL');
        if (hasMaterialChanges(job, job.currentVersion)) throw domainError('Los cambios materiales requieren aprobación o descarte previo.', 409, 'UNAPPROVED_MATERIAL_CHANGES');
        if (job.applicationDeadline && new Date(job.applicationDeadline) <= new Date()) throw domainError('La fecha límite ha vencido.', 409, 'DEADLINE_EXPIRED');
        const accepted = await tx.application.count({ where: { jobId, status: 'ACCEPTED' } });
        if (accepted >= job.slotsAvailable) throw domainError('No quedan cupos disponibles.', 409, 'SLOTS_EXHAUSTED');
      }
      const row = await tx.job.update({ where: { id: jobId }, data: { status, ...(status === 'ARCHIVED' ? { archivedAt: new Date() } : {}) } });
      await recordJobEvent(tx, {
        jobId, eventType: ['OPEN', 'PAUSED'].includes(status) ? 'EV_JOB_06' : 'EV_JOB_07', actorUserId: userId,
        previousStatus: job.status, newStatus: status, previousVersionId: job.currentVersionId, newVersionId: job.currentVersionId,
        reason: reason || (status === 'CLOSED' ? 'Cierre operativo por la empresa.' : null),
      });
      return row;
    });
    return response(res, 200, true, { jobId: updated.id, status: updated.status, archivedAt: updated.archivedAt, updatedAt: updated.updatedAt }, `Estado actualizado a ${status}.`);
  } catch (error) {
    return response(res, error.statusCode || 500, false, null, error.statusCode ? error.message : 'No se pudo actualizar la oportunidad.', { code: error.code });
  }
};

/**
 * DELETE /api/company/jobs/:jobId
 * Solo se permite el borrado físico de borradores (`DRAFT`) sin versiones publicadas,
 * decisiones de moderación ni postulaciones asociadas (RN-12, CA-04, CP-08).
 */
const deleteMyJob = async (req, res) => {
  try {
    const userId = req.user.userId || req.user.id;
    const company = await getCompanyProfile(userId);
    if (!company) throw domainError('Perfil de empresa no encontrado.', 404, 'COMPANY_NOT_FOUND');
    const { jobId } = req.params;
    await prisma.$transaction(async (tx) => {
      const job = await lockCompanyJob(tx, jobId, company.id, { _count: { select: { applications: true, versions: true, decisions: true } } });
      if (job.status !== 'DRAFT' || job.currentVersionId || job._count.applications || job._count.versions || job._count.decisions) {
        throw domainError('Solo puedes eliminar borradores sin publicación, decisiones o postulaciones.', 409, 'PHYSICAL_DELETE_FORBIDDEN_BY_RN12');
      }
      // Los eventos del borrador no pueden sobrevivir a su recurso; el borrado
      // autorizado queda en la bitácora de usuario dentro de la misma transacción.
      await tx.activityLog.create({ data: { userId, actionType: 'Eliminación de borrador sin publicación', entityName: 'Job', details: JSON.stringify({ jobId, title: job.title }) } });
      await tx.jobEvent.deleteMany({ where: { jobId } });
      await tx.job.delete({ where: { id: jobId } });
    });
    return response(res, 200, true, { jobId }, 'Borrador eliminado.');
  } catch (error) {
    return response(res, error.statusCode || 500, false, null, error.statusCode ? error.message : 'No se pudo eliminar el borrador.', { code: error.code });
  }
};

/**
 * GET /api/company/jobs/:jobId/applications
 */
const getJobApplications = async (req, res) => {
  try {
    const { jobId } = req.params;
    const withInternships = internships.enabledFor(req.user);
    const withGrades = require('../services/academicGradePolicy').academicGradesEnabled();
    const companyProfile = await getCompanyProfile(req.user.userId || req.user.id);
    if (!companyProfile) {
      return response(res, 404, false, null, 'Perfil de empresa no encontrado.');
    }

    const job = await prisma.job.findUnique({
      where: { id: jobId },
      include: {
        currentVersion: { select: { id: true, versionNumber: true } },
      },
    });
    if (!job) {
      return response(res, 404, false, null, 'Oportunidad no encontrada.');
    }
    if (job.companyProfileId !== companyProfile.id) {
      return response(
        res,
        403,
        false,
        null,
        'No tienes permisos para ver las postulaciones de esta oportunidad.',
      );
    }

    const applications = await prisma.application.findMany({
      where: { jobId, ...readApplicationFilters(req.query) },
      select: {
        id: true,
        jobId: true,
        jobVersionId: true,
        cvDocumentId: true,
        status: true,
        appliedCvUrl: true,
        appliedAt: true,
        withdrawnAt: true,
        updatedAt: true,
        jobVersion: {
          select: {
            id: true,
            versionNumber: true,
            ...(withInternships ? { opportunityType: true } : {}),
          },
        },
        cvDocument: { select: cvMetadataSelect },
        user: {
          select: {
            id: true,
            email: true,
            role: true,
            profilePictureUrl: true,
            studentProfile: {
              select: {
                firstName: true,
                lastName: true,
                major: true,
                graduationYear: true,
                experience: true,
                skills: true,
                preferredModalities: true,
                preferredCity: true,
                availability: true,
                languages: true,
              },
            },
          },
        },
      },
      orderBy: [{ appliedAt: 'desc' }, { id: 'asc' }],
    });

    return response(
      res,
      200,
      true,
      {
        job: {
          id: job.id,
          title: job.title,
          status: job.status,
          opportunityType: job.opportunityType,
          versionNumber: job.currentVersion?.versionNumber || 1,
        },
        totalApplications: applications.length,
        applications: applications.map((application) => ({
          ...publicApplicationCv(application, 'company'),
          ...(withGrades ? { academicGradesEnabled: true } : {}),
          ...(withInternships && (application.jobVersion?.opportunityType ?? job.opportunityType) === 'INTERNSHIP'
            ? { internshipEnabled: true } : {}),
        })),
      },
      `Se encontraron ${applications.length} postulación(es) para esta oportunidad.`,
    );
  } catch (error) {
    if (error.statusCode === 400) return response(res, 400, false, null, error.message);
    console.error('[companyController] getJobApplications:', error);
    return response(res, 500, false, null, 'Error interno al obtener las postulaciones.');
  }
};

/**
 * GET /api/company/applications/:applicationId/cv
 */
const downloadApplicationCv = async (req, res) => {
  try {
    const { applicationId } = req.params;
    const companyProfile = await getCompanyProfile(req.user.userId || req.user.id);
    if (!companyProfile) {
      return response(res, 404, false, null, 'Perfil de empresa no encontrado.');
    }

    const application = await prisma.application.findUnique({
      where: { id: applicationId },
      select: {
        appliedCvUrl: true,
        cvDocument: {
          select: { storageKey: true, originalName: true, mimeType: true, byteSize: true },
        },
        job: {
          select: {
            companyProfileId: true,
          },
        },
      },
    });

    if (!application) {
      return response(res, 404, false, null, 'Postulación no encontrada.');
    }

    if (application.job?.companyProfileId !== companyProfile.id) {
      return response(res, 403, false, null, 'No tienes permisos para ver este CV.');
    }

    const storageRef = application.cvDocument?.storageKey || application.appliedCvUrl;
    if (!storageRef) {
      return response(res, 404, false, null, 'Esta postulación no tiene CV adjunto.');
    }

    return sendCvReference(res, storageRef, application.cvDocument);
  } catch (error) {
    console.error('[companyController] downloadApplicationCv:', error);
    return response(res, 500, false, null, 'Error interno al descargar el CV.');
  }
};

/**
 * PATCH /api/company/applications/:applicationId/status
 * Transiciones permitidas para la empresa (RF-06, RN-05, CA-06, CP-12, EV_APP_02):
 *  - PENDING   -> REVIEWING
 *  - REVIEWING -> ACCEPTED | REJECTED
 * Prohibido:
 *  - Estado INTERVIEW (eliminado del modelo)
 *  - Paso directo PENDING -> REJECTED o PENDING -> ACCEPTED
 *  - Alterar una postulación WITHDRAWN, ACCEPTED o REJECTED
 */
const updateApplicationStatus = async (req, res) => {
  try {
    const actorUserId = req.user.userId || req.user.id;
    const { applicationId } = req.params;
    const status = String(req.body?.status || '').trim().toUpperCase();

    const ALLOWED_STATUSES = ['REVIEWING', 'ACCEPTED', 'REJECTED'];
    if (!status || !ALLOWED_STATUSES.includes(status)) {
      return response(
        res,
        400,
        false,
        null,
        `Estado inválido. Los valores permitidos son: ${ALLOWED_STATUSES.join(', ')} (RN-05).`,
        { code: 'INVALID_APPLICATION_STATUS' },
      );
    }

    const companyProfile = await getCompanyProfile(actorUserId);
    if (!companyProfile) {
      return response(res, 404, false, null, 'Perfil de empresa no encontrado.');
    }

    const result = await prisma.$transaction(async (tx) => {
      await lockOperatingCompany(tx, companyProfile.id);
      const { application, job: lockedJob } = await lockApplication(tx, applicationId);
      if (lockedJob.companyProfileId !== companyProfile.id) {
        throw domainError('Postulación no encontrada.', 404, 'APPLICATION_NOT_FOUND');
      }
      await pilot.assertApplicationScope(tx, application.userId, lockedJob.companyProfileId);
      const acceptingInternship = internships.enabledFor(req.user) && status === 'ACCEPTED'
        && (await internships.applicationKind(tx, application, lockedJob)) !== false;
      if (acceptingInternship && application.status === 'ACCEPTED') {
        const placement = await tx.internshipPlacement.findUnique({ where: { applicationId } });
        if (placement?.status) return { updatedApplication: application, notificationId: null, autoClosed: false, placement };
      }
      assertCompanyTransition(application, status);
      const statusMessages = {
        REVIEWING: `Tu postulación para "${lockedJob.title}" pasó a "En revisión".`,
        ACCEPTED: `Tu postulación para "${lockedJob.title}" fue seleccionada.`,
        REJECTED: `Tu postulación para "${lockedJob.title}" concluyó como no seleccionada.`,
      };

      let slotsAvailable;
      let placement;
      if (status === 'ACCEPTED') {
        const publishedVersion=await tx.jobVersion.findFirst({where:{id:lockedJob.currentVersionId||'',jobId:lockedJob.id}});
        if(!publishedVersion)throw domainError('No existe una versión publicada válida.',409,'APPROVED_VERSION_REQUIRED');
        slotsAvailable=publishedVersion.slotsAvailable;
        let plan;
        if (acceptingInternship) {
          await internships.lockPerson(tx, application.userId);
          const session = await tx.companyProfile.findUnique({ where: { id: companyProfile.id },
            select: { approvalStatus: true, user: { select: { authVersion: true, role: true } } } });
          if (session?.user?.authVersion !== req.user.authVersion || session?.user?.role !== 'COMPANY') {
            throw domainError('La sesión fue revocada. Vuelve a iniciar sesión.', 401, 'SESSION_REVOKED');
          }
          if (session.approvalStatus !== 'APPROVED') throw domainError('La empresa no está habilitada.', 403, 'COMPANY_NOT_ENABLED');
          plan = await internships.planAcceptance(tx, application, lockedJob);
        }
        const acceptedCount = await tx.application.count({
          where: { jobId: application.jobId, status: 'ACCEPTED' },
        });
        if (acceptedCount >= slotsAvailable) {
          const conflictErr = new Error('Esta oportunidad ya completó todos sus cupos disponibles.');
          conflictErr.statusCode = 409;
          conflictErr.code = 'SLOTS_EXHAUSTED';
          throw conflictErr;
        }
        if (plan) placement = await internships.makeReservation(tx, application, plan, actorUserId);
      }

      const updatedApplication = await tx.application.update({
        where: { id: applicationId },
        data: { status },
      });

      const appEvent = await recordApplicationEvent(tx, {
        applicationId: application.id,
        eventType: 'EV_APP_02',
        jobVersionId: application.jobVersionId,
        actorUserId,
        previousStatus: application.status,
        newStatus: status,
        metadata: { jobId: application.jobId },
      });

      const { inAppRecord } = await enqueueNotification(tx, {
        eventKey: `EV_APP_02:${appEvent.id}`,
        userId: application.userId,
        type: 'APPLICATION_STATUS',
        message: statusMessages[status],
        sendEmail: true,
        emailSubject: 'Novedades de tu postulación | UAM Connect',
        metadata: {
          applicationId: application.id,
          jobId: application.jobId,
          previousStatus: application.status,
          status,
        },
      });

      let autoClosed = false;
      if (status === 'ACCEPTED' && lockedJob?.status === 'OPEN') {
        const acceptedAfter = await tx.application.count({
          where: { jobId: application.jobId, status: 'ACCEPTED' },
        });
        if (acceptedAfter >= slotsAvailable) {
          await tx.job.update({
            where: { id: application.jobId },
            data: { status: 'CLOSED' },
          });
          await recordJobEvent(tx, {
            jobId: application.jobId,
            eventType: 'EV_JOB_07',
            actorUserId,
            previousStatus: 'OPEN',
            newStatus: 'CLOSED',
            reason: 'Cierre automático por completitud de cupos disponibles (slotsAvailable).',
          });
          autoClosed = true;
        }
      }

      return {
        updatedApplication,
        // El aviso IN_APP es opcional; su ausencia nunca invalida la decisión.
        notificationId: inAppRecord?.id ?? null,
        autoClosed,
        placement,
      };
    });

    return response(
      res,
      200,
      true,
      {
        application: {
          id: result.updatedApplication.id,
          jobId: result.updatedApplication.jobId,
          status: result.updatedApplication.status,
          updatedAt: result.updatedApplication.updatedAt,
        },
        notificationId: result.notificationId,
        jobAutoClosed: result.autoClosed,
        ...(result.placement ? { internship: internships.statusView(result.placement) } : {}),
      },
      { REVIEWING: 'La postulación pasó a revisión.', ACCEPTED: 'La persona fue seleccionada.', REJECTED: 'La postulación concluyó como no seleccionada.' }[status],
    );
  } catch (error) {
    if (error.statusCode) {
      return response(res, error.statusCode, false, null, error.message, { code: error.code });
    }
    console.error('[companyController] updateApplicationStatus:', error);
    return response(res, 500, false, null, 'Error interno al actualizar la postulación.');
  }
};

/**
 * GET /api/company/dashboard
 */
const getDashboard = async (req, res) => {
  try {
    const companyProfile = await getCompanyProfile(req.user.userId || req.user.id);
    if (!companyProfile) {
      return response(res, 404, false, null, 'Perfil de empresa no encontrado.');
    }

    const companyProfileId = companyProfile.id;
    const rawPage = String(req.query?.candidatesPage ?? '1');
    if (!/^[1-9]\d{0,5}$/.test(rawPage)) return response(res, 400, false, null, 'Página de candidatos inválida.');
    const candidatesPage = Number(rawPage);
    const candidateStatus = req.query?.candidateStatus || null;
    if (candidateStatus && !['PENDING', 'REVIEWING', 'ACCEPTED', 'REJECTED'].includes(candidateStatus)) return response(res, 400, false, null, 'Filtro de candidatos inválido.');

    const [
      activeJobs,
      draftJobs,
      pausedJobs,
      newCandidates,
      reviewing,
      recentApplications,
      candidateTotal,
    ] = await Promise.all([
      prisma.job.count({ where: { companyProfileId, ...publicJobWhere } }),
      prisma.job.count({ where: { companyProfileId, status: 'DRAFT' } }),
      prisma.job.count({ where: { companyProfileId, status: 'PAUSED' } }),
      prisma.application.count({ where: { job: { companyProfileId }, status: 'PENDING' } }),
      prisma.application.count({ where: { job: { companyProfileId }, status: 'REVIEWING' } }),
      prisma.application.findMany({
        where: {
          job: { companyProfileId },
          status: candidateStatus || { not: 'WITHDRAWN' },
        },
        select: {
          id: true,
          status: true,
          appliedAt: true,
          job: { select: { id: true, title: true } },
          user: {
            select: {
              id: true,
              profilePictureUrl: true,
              studentProfile: {
                select: { firstName: true, lastName: true, major: true },
              },
            },
          },
        },
        orderBy: [{ appliedAt: 'desc' }, { id: 'asc' }],
        skip: (candidatesPage - 1) * 4,
        take: 4,
      }),
      prisma.application.count({ where: { job: { companyProfileId }, status: candidateStatus || { not: 'WITHDRAWN' } } }),
    ]);

    const recentCandidates = recentApplications.map((app) => {
      const sp = app.user?.studentProfile;
      return {
        applicationId: app.id,
        status: app.status,
        appliedAt: app.appliedAt,
        jobId: app.job?.id ?? null,
        jobTitle: app.job?.title ?? 'Sin título',
        userId: app.user?.id ?? null,
        fullName: sp ? `${sp.firstName} ${sp.lastName}`.trim() : 'Estudiante UAM',
        major: sp?.major ?? 'No especificada',
        profilePictureUrl: app.user?.profilePictureUrl ?? null,
      };
    });

    return response(
      res,
      200,
      true,
      {
        companyName: companyProfile.companyName,
        logoUrl: companyProfile.logoUrl ?? null,
        stats: {
          activeJobs,
          draftJobs,
          pausedJobs,
          newCandidates,
          reviewing,
        },
        recentCandidates,
        candidatesPagination: { page: candidatesPage, total: candidateTotal, totalPages: Math.max(1, Math.ceil(candidateTotal / 4)), limit: 4 },
        ...(internships.enabledFor(req.user) && require('../services/internshipEmployment').enabled() ? { employmentEnabled: true } : {}),
      },
      'Dashboard de empresa obtenido exitosamente.',
    );
  } catch (error) {
    console.error('[companyController] getDashboard:', error);
    return response(res, 500, false, null, 'Error interno al obtener el dashboard.');
  }
};

module.exports = {
  createJob,
  saveDraftJob,
  publishDraftJob,
  reviseMyJob,
  discardJobRevision,
  reviewJobQuality,
  getMyJobs,
  updateMyJobStatus,
  deleteMyJob,
  getJobApplications,
  downloadApplicationCv,
  updateApplicationStatus,
  getDashboard,
};
