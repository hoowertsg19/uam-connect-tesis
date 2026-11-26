/**
 * src/controllers/participantController.js
 * Módulo de Participantes — Bolsa de Trabajo UAM (UAM Connect)
 *
 * Alineado con RF-05, RF-06, RN-06, RN-07, RN-08, RN-09, RN-15, CA-05, CA-06, CP-09..14, CP-23.
 */

const prisma = require('../config/prisma');
const { cvMetadataSelect, publicApplicationCv, supportedCvMime } = require('../utils/cvFormats');
const { createHash } = require('node:crypto');
const { readApplicationFilters } = require('../utils/queryFilters');
const { extractValidLanguageCodes } = require('../constants/studentLanguages');
const {
  createImmutableCvDocument,
  cleanupUnreferencedStorageKey,
  markUploadOutcomeUnknown,
  sendCvReference,
} = require('../utils/cvStorage');
const {
  calculateJobCompatibility,
  generateApplicationCoach,
} = require('../services/aiService');
const { recordApplicationEvent } = require('../services/auditService');
const { enqueueNotification } = require('../services/notificationOutboxService');
const { lockApplication, domainError } = require('../services/applicationIntegrityService');
const internships = require('../services/internshipService');
const pilot = require('../config/academicPilot');
const { applicationIntent, assertSameIntent, beginApplicationAttempt, readApplicationAttempt, reconcileApplicationAttempt: reconcileAttempt } = require('../services/applicationAttemptService');

const response = (res, statusCode, success, data, message, extra = {}) =>
  res.status(statusCode).json({ success, data, message, ...extra });

const { publicJobWhere, isPublicJob, lockCompanyState } = require('../services/companyOperationPolicy');
const JOB_COMPANY_INCLUDE = {
  companyProfile: {
    select: {
      id: true,
      companyName: true,
      operationStatus: true,
      sector: true,
      location: true,
      description: true,
      user: {
        select: {
          profilePictureUrl: true,
        },
      },
    },
  },
  currentVersion: true,
};

const {overlayCurrentVersion,buildCapacitySnapshot,enrichJobCapacity}=require('../services/publishedJob');

const parseCsvQuery = (value) => {
  if (typeof value !== 'string') return [];
  return value
    .split(',')
    .map((item) => item.trim())
    .filter((item) => item.length > 0);
};

const normalizeModalityLabel = (value) => {
  if (typeof value !== 'string') return '';
  const normalized = value
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .trim();

  if (normalized === 'remoto' || normalized === 'remote') return 'REMOTE';
  if (normalized === 'hibrido' || normalized === 'hybrid') return 'HYBRID';
  if (normalized === 'presencial' || normalized === 'on_site') return 'ON_SITE';
  return value.toUpperCase();
};

const buildJobTextForMatching = (job) => [
  job.title,
  job.description,
  job.requirements,
  job.sector,
  job.opportunityType,
  job.location,
  job.companyProfile?.sector,
  ...(Array.isArray(job.targetCareers) ? job.targetCareers : []),
].filter(Boolean).join('\n');

const formatRecommendedJob = ({ job, compatibility, savedIds, appliedIds }) => ({
  ...enrichJobCapacity(job),
  matchReasons: compatibility.reasons,
  matchedSkills: compatibility.matchedSkills || [],
  missingSkills: compatibility.missingSkills,
  matchSource: compatibility.source,
  saved: savedIds.has(job.id),
  hasApplied: appliedIds.has(job.id),
});

/**
 * GET /api/participants/jobs
 */
const getOpenJobs = async (req, res) => {
  try {
    const userId = req.user?.userId || req.user?.id;
    if (!userId) {
      return response(res, 401, false, null, 'Usuario no autenticado.');
    }

    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(50, parseInt(req.query.limit, 10) || 10);
    const skip = (page - 1) * limit;

    const { sector, location, search, modality, opportunityType, career, minSalary, maxSalary } = req.query;
    const andFilters = [publicJobWhere];

    if (sector) {
      andFilters.push({
        OR: [
          { sector: { contains: sector, mode: 'insensitive' } },
          {
            companyProfile: {
              sector: { contains: sector, mode: 'insensitive' },
            },
          },
        ],
      });
    }

    if (location) {
      andFilters.push({
        OR: [
          { location: { contains: location, mode: 'insensitive' } },
          {
            companyProfile: {
              location: { contains: location, mode: 'insensitive' },
            },
          },
        ],
      });
    }

    if (search) {
      andFilters.push({
        OR: [
          { title: { contains: search, mode: 'insensitive' } },
          { description: { contains: search, mode: 'insensitive' } },
          { requirements: { contains: search, mode: 'insensitive' } },
        ],
      });
    }

    if (modality) {
      andFilters.push({ modality: String(modality).toUpperCase() });
    }

    if (opportunityType && ['VACANCY', 'INTERNSHIP'].includes(String(opportunityType).toUpperCase())) {
      andFilters.push({ opportunityType: String(opportunityType).toUpperCase() });
    }

    if (career) {
      andFilters.push({
        targetCareers: { has: String(career).trim() },
      });
    }

    const parsedMinSalary = Number.parseInt(minSalary, 10);
    if (Number.isInteger(parsedMinSalary)) {
      andFilters.push({
        salaryMax: { gte: parsedMinSalary },
      });
    }

    const parsedMaxSalary = Number.parseInt(maxSalary, 10);
    if (Number.isInteger(parsedMaxSalary)) {
      andFilters.push({
        salaryMin: { lte: parsedMaxSalary },
      });
    }

    const whereClause = { AND: andFilters };

    const [jobs, total] = await Promise.all([
      prisma.job.findMany({
        where: whereClause,
        include: {
          ...JOB_COMPANY_INCLUDE,
          _count: { select: { applications: true } },
          applications: {
            select: { id: true, status: true },
          },
          savedBy: {
            where: { userId },
            select: { id: true },
            take: 1,
          },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      prisma.job.count({ where: whereClause }),
    ]);

    const jobsWithSavedState = jobs.map(({ savedBy, ...job }) => ({
      ...enrichJobCapacity(job),
      saved: savedBy.length > 0,
    }));

    return response(
      res,
      200,
      true,
      {
        jobs: jobsWithSavedState,
        pagination: {
          total,
          page,
          limit,
          totalPages: Math.ceil(total / limit),
        },
      },
      `Se encontraron ${total} oportunidad(es) disponible(s).`,
    );
  } catch (error) {
    console.error('[participantController] getOpenJobs:', error);
    return response(res, 500, false, null, 'Error interno al obtener oportunidades.');
  }
};

/**
 * GET /api/participants/jobs/recommended
 */
const getRecommendedJobs = async (req, res) => {
  try {
    const userId = req.user.userId || req.user.id;
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(20, parseInt(req.query.limit, 10) || 10);
    const skip = (page - 1) * limit;

    const querySkills = parseCsvQuery(req.query.skills);
    const preferredModalities = parseCsvQuery(req.query.modalities).map(normalizeModalityLabel);
    const preferredTracks = parseCsvQuery(req.query.tracks);

    const participant = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        studentProfile: {
          select: {
            firstName: true,
            lastName: true,
            major: true,
            cvUrl: true,
            skills: true,
            preferredTracks: true,
            preferredModalities: true,
            preferredCity: true,
            availability: true,
            languages: true,
            user: {
              select: {
                profilePictureUrl: true,
              },
            },
          },
        },
      },
    });

    const profile = participant?.studentProfile;
    const studentMajor = profile?.major || '';
    const studentSkills = [
      ...new Set(
        [...(Array.isArray(profile?.skills) ? profile.skills : []), ...querySkills]
          .map((skill) => String(skill).trim())
          .filter(Boolean),
      ),
    ];
    const storedPreferredModalities = Array.isArray(profile?.preferredModalities)
      ? profile.preferredModalities.map(normalizeModalityLabel)
      : [];
    const effectivePreferredModalities = [
      ...new Set([...storedPreferredModalities, ...preferredModalities].filter(Boolean)),
    ];
    const storedPreferredTracks = Array.isArray(profile?.preferredTracks)
      ? profile.preferredTracks
      : [];
    const effectivePreferredTracks = [
      ...new Set(
        [...storedPreferredTracks, ...preferredTracks]
          .map((track) => String(track).trim())
          .filter(Boolean),
      ),
    ];
    const preferredCity = typeof profile?.preferredCity === 'string'
      ? profile.preferredCity.trim()
      : '';
    const studentLanguages = extractValidLanguageCodes(profile?.languages);

    const whereClause = publicJobWhere;
    const [jobs, savedJobs, applications] = await Promise.all([
      prisma.job.findMany({
        where: whereClause,
        include: {
          ...JOB_COMPANY_INCLUDE,
          _count: { select: { applications: true } },
          applications: {
            select: { id: true, status: true },
          },
        },
        orderBy: { createdAt: 'desc' },
        take: 100,
      }),
      prisma.savedJob.findMany({ where: { userId }, select: { jobId: true } }),
      prisma.application.findMany({
        where: { userId },
        include: {
          job: {
            include: {
              ...JOB_COMPANY_INCLUDE,
              _count: { select: { applications: true } },
              applications: {
                select: { id: true, status: true },
              },
            },
          },
        },
        orderBy: { appliedAt: 'desc' },
      }),
    ]);

    const savedIds = new Set(savedJobs.map((saved) => saved.jobId));
    const appliedIds = new Set(applications.map((application) => application.jobId));
    const parsedAiMatchMaxJobs = parseInt(process.env.AI_MATCH_MAX_JOBS, 10);
    const aiMatchMaxJobs = Number.isInteger(parsedAiMatchMaxJobs)
      ? Math.max(0, parsedAiMatchMaxJobs)
      : 5;

    const scoredJobs = [];
    const availableJobs = jobs.map(overlayCurrentVersion).filter((job) => {
      const activeCount = Array.isArray(job.applications)
        ? job.applications.filter((a) => a.status !== 'WITHDRAWN').length
        : (job._count?.applications ?? 0);
      const acceptedCount = Array.isArray(job.applications)
        ? job.applications.filter((a) => a.status === 'ACCEPTED').length
        : 0;
      const capacity = buildCapacitySnapshot({
        job,
        totalApplications: activeCount,
        acceptedApplications: acceptedCount,
      });
      return !appliedIds.has(job.id) && capacity.isAcceptingApplications;
    });

    for (const job of availableJobs) {
      const compatibility = await calculateJobCompatibility({
        jobTitle: job.title,
        jobLocation: job.location,
        jobRequirementsText: job.requirements,
        jobText: buildJobTextForMatching(job),
        studentSkills,
        studentMajor,
        jobTargetCareers: job.targetCareers || [],
        jobModality: job.modality,
        preferredModalities: effectivePreferredModalities,
        preferredTracks: effectivePreferredTracks,
        preferredCity,
        studentLanguages,
        allowAi: scoredJobs.length < aiMatchMaxJobs,
      });

      scoredJobs.push({
        item: formatRecommendedJob({ job, compatibility, savedIds, appliedIds }),
        internalSortScore: compatibility.score,
      });
    }

    scoredJobs.sort((a, b) => {
      if (b.internalSortScore !== a.internalSortScore) return b.internalSortScore - a.internalSortScore;
      return new Date(b.item.createdAt).getTime() - new Date(a.item.createdAt).getTime();
    });

    const orderedJobs = scoredJobs.map((entry) => entry.item);
    const paginatedJobs = orderedJobs.slice(skip, skip + limit);

    return response(
      res,
      200,
      true,
      {
        jobs: paginatedJobs,
        counts: {
          recommended: orderedJobs.length,
          saved: savedIds.size,
          activeApplications: applications.filter((app) =>
            ['PENDING', 'REVIEWING'].includes(app.status),
          ).length,
          acceptedApplications: applications.filter((app) => app.status === 'ACCEPTED').length,
        },
        activeApplications: applications
          .filter((app) => ['PENDING', 'REVIEWING'].includes(app.status))
          .slice(0, 5)
          .map((application) => ({
            ...publicApplicationCv(application, 'participants'),
            job: application.job ? enrichJobCapacity(application.job) : application.job,
          })),
        profile: {
          firstName: profile?.firstName || '',
          lastName: profile?.lastName || '',
          major: studentMajor,
          cvUrl: profile?.cvUrl ? '/api/profile/student/cv/download' : null,
          profilePictureUrl: profile?.user?.profilePictureUrl || null,
          skills: studentSkills,
          preferredTracks: effectivePreferredTracks,
          preferredModalities: effectivePreferredModalities,
          preferredCity: profile?.preferredCity || null,
          availability: profile?.availability || null,
        },
        pagination: {
          total: orderedJobs.length,
          page,
          limit,
          totalPages: Math.ceil(orderedJobs.length / limit),
        },
      },
      `Se encontraron ${paginatedJobs.length} recomendación(es).`,
    );
  } catch (error) {
    console.error('[participantController] getRecommendedJobs:', error);
    return response(res, 500, false, null, 'Error interno al obtener recomendaciones.');
  }
};

/**
 * GET /api/participants/jobs/:jobId
 */
const getJobById = async (req, res) => {
  try {
    const { jobId } = req.params;
    const userId = req.user?.userId || req.user?.id;
    if (!userId) {
      return response(res, 401, false, null, 'Usuario no autenticado.');
    }

    const job = await prisma.job.findUnique({
      where: { id: jobId },
      include: {
        ...JOB_COMPANY_INCLUDE,
        _count: { select: { applications: true } },
        applications: {
          select: { id: true, status: true, userId: true },
        },
        savedBy: {
          where: { userId },
          select: { id: true },
          take: 1,
        },
      },
    });

    if (!isPublicJob(job)) {
      return response(res, 404, false, null, 'Esta oportunidad no está disponible actualmente.');
    }

    const userApplication = job.applications.find((app) => app.userId === userId) || null;
    const { savedBy, ...jobData } = job;
    const internship = internships.enabledFor(req.user) && job.currentVersion?.opportunityType === 'INTERNSHIP'
      ? await require('./internshipController').applyOptions(prisma, job.currentVersion.id, userId)
      : null;
    return response(
      res,
      200,
      true,
      {
        ...enrichJobCapacity(jobData),
        saved: savedBy.length > 0,
        hasApplied: !!userApplication,
        myApplicationStatus: userApplication?.status || null,
        myApplicationId: userApplication?.id || null,
        ...(internship ? { internship } : {}),
      },
      'Detalle de oportunidad obtenido exitosamente.',
    );
  } catch (error) {
    console.error('[participantController] getJobById:', error);
    return response(res, 500, false, null, 'Error interno al obtener la oportunidad.');
  }
};

/**
 * POST /api/participants/jobs/:jobId/apply
 * Concurrencia pesimista (`SELECT ... FOR UPDATE`), idempotencia (`idempotencyId`, CP-23),
 * versión publicada vigente (`jobVersionId === currentVersionId`, CP-09),
 * prohibición de re-postulación tras retiro (`RN-07`, CP-10, CP-11)
 * y limpieza de archivo huérfano si la transacción revierte (`CP-14`).
 */
const applyToJob = async (req, res) => {
  let newlyCreatedStorageKey = null;
  let intent = null;
  let attemptStarted = false;
  let callbackCompleted = false;
  const success = (application, replay = false) => response(res, replay ? 200 : 201, true, {
    applicationId: application.id, jobId: application.jobId, jobVersionId: application.jobVersionId,
    cvDocumentId: application.cvDocumentId, status: application.status, appliedAt: application.appliedAt,
    idempotencyId: intent.idempotencyId, idempotentReplay: replay,
  }, replay ? 'Postulación ya confirmada.' : 'Postulación registrada con la versión y el CV seleccionados.');
  try {
    intent = applicationIntent(req);
    const replay = await beginApplicationAttempt(prisma, intent);
    if (replay) return success(replay, true);
    attemptStarted = true;
    const { jobId, userId, jobVersionId, idempotencyId, requestHash } = intent;
    const applicant = await prisma.user.findUnique({ where: { id: userId }, include: { studentProfile: true } });
    await require('../services/institutionalRosterSource').assertParticipantEligibility(applicant);
    if (!applicant.studentProfile?.registrationReviewedAt) throw domainError('Completa la revisión de tu registro antes de postular.', 403, 'REGISTRATION_REVIEW_REQUIRED');
    const profile = applicant.studentProfile;
    const result = await prisma.$transaction(async (tx) => {
      const pointer = await tx.job.findUnique({ where: { id: jobId }, select: { companyProfileId: true } });
      if (!pointer) throw domainError('Oportunidad no encontrada.', 404, 'JOB_NOT_FOUND');
      const companyState = await lockCompanyState(tx, pointer.companyProfileId);
      await pilot.assertApplicationScope(tx, userId, pointer.companyProfileId);
      const jobs = await tx.$queryRaw`SELECT * FROM "Job" WHERE id = ${jobId} FOR UPDATE`;
      let job = jobs[0];
      if (!job) throw domainError('Oportunidad no encontrada.', 404, 'JOB_NOT_FOUND');
      const currentAttempt=await tx.applicationAttempt.findUnique({where:{id:idempotencyId}});
      if(!currentAttempt||currentAttempt.state!=='PENDING')throw domainError('La intención fue cancelada o requiere reconciliación.',409,'APPLICATION_ATTEMPT_CANCELLED');
      if (!isPublicJob({ ...job, companyProfile: companyState })) throw domainError('Esta oportunidad no admite nuevas postulaciones.', 409, 'JOB_NOT_OPEN');
      if (!job.currentVersionId || job.currentVersionId !== jobVersionId) {
        throw Object.assign(domainError('La versión publicada cambió; recarga la oportunidad.', 409, 'JOB_VERSION_CHANGED'), { currentVersionId: job.currentVersionId });
      }
      const publishedVersion = await tx.jobVersion.findUnique({where:{id:jobVersionId}});
      if(!publishedVersion || publishedVersion.jobId!==jobId)throw domainError('Versión publicada no encontrada.',409,'JOB_VERSION_CHANGED');
      job=overlayCurrentVersion({...job,currentVersion:publishedVersion});
      if (job.applicationDeadline && new Date(job.applicationDeadline) <= new Date()) throw domainError('La fecha límite ha vencido.', 409, 'DEADLINE_EXPIRED');
      // La elegibilidad se verifica otra vez dentro de la transacción antes de escribir.
      const freshApplicant = await tx.user.findUnique({ where: { id: userId }, include: { studentProfile: true } });
      await require('../services/institutionalRosterSource').assertParticipantEligibility(freshApplicant, tx);
      if (!freshApplicant.studentProfile?.registrationReviewedAt) throw domainError('Completa la revisión de tu registro antes de postular.', 403, 'REGISTRATION_REVIEW_REQUIRED');
      const existing = await tx.application.findUnique({ where: { userId_jobId: { userId, jobId } } });
      if (existing) throw domainError('Ya existe una postulación para esta oportunidad.', 409, existing.status === 'WITHDRAWN' ? 'PERMANENTLY_WITHDRAWN' : 'ALREADY_APPLIED');
      const internship = internships.enabledFor(freshApplicant)
        ? await internships.prepareApplication(tx, userId, publishedVersion, intent.enrollmentKey)
        : null;
      const accepted = await tx.application.count({ where: { jobId, status: 'ACCEPTED' } });
      const active = await tx.application.count({ where: { jobId, status: { not: 'WITHDRAWN' } } });
      if (accepted >= job.slotsAvailable) throw domainError('No quedan cupos.', 409, 'SLOTS_EXHAUSTED');
      if (active >= job.applicationLimit) throw domainError('Se alcanzó el límite de postulaciones.', 409, 'APPLICATION_LIMIT_REACHED');
      let document;
      if (intent.cvDocumentId) {
        document = await tx.cvDocument.findFirst({ where: { id: intent.cvDocumentId, userId } });
        if (!document) throw domainError('El CV seleccionado no está disponible para tu cuenta.', 404, 'CV_DOCUMENT_NOT_FOUND');
      } else {
        const created = await createImmutableCvDocument(tx, {
          userId, buffer: req.file.buffer, originalName: req.file.originalname,
          format: req.file.cvFormat, applicationAttemptId: idempotencyId,
          onStorageKey: (key) => { newlyCreatedStorageKey = key; },
        });
        document = created.cvDocument;
      }
      const application = await tx.application.create({ data: {
        userId, jobId, jobVersionId, idempotencyId, requestHash, status: 'PENDING',
        cvDocumentId: document.id, appliedCvUrl: document.storageKey,
      } });
      if (internship) await tx.internshipPlacement.create({ data: { ...internship, applicationId: application.id } });
      const event = await recordApplicationEvent(tx, {
        applicationId: application.id, eventType: 'EV_APP_01', actorUserId: userId,
        newStatus: 'PENDING', newCvDocumentId: document.id, jobVersionId, metadata: { jobId },
      });
      const company = await tx.companyProfile.findUnique({ where: { id: job.companyProfileId }, select: { userId: true } });
      if (company?.userId) await enqueueNotification(tx, {
        eventKey: `EV_APP_01:${event.id}`, userId: company.userId, type: 'NEW_APPLICANT',
        message: `${profile?.firstName || 'Un participante'} se postuló a "${job.title}".`,
        metadata: { applicationId: application.id, jobId, jobVersionId },
      });
      await tx.applicationAttempt.update({ where: { id: idempotencyId }, data: { state: 'SUCCEEDED', applicationId: application.id, errorCode: null } });
      callbackCompleted = true;
      return application;
    });
    return success(result);
  } catch (error) {
    newlyCreatedStorageKey = newlyCreatedStorageKey || error.storageKey;
    if (attemptStarted) {
      // Un error al recibir COMMIT no prueba rollback. Resolver en la primaria
      // antes de responder o limpiar; si sigue incierto conservar archivo e intención.
      try {
        const confirmed = await prisma.application.findUnique({ where: { idempotencyId: intent.idempotencyId } });
        if (confirmed) {
          assertSameIntent(confirmed, intent);
          await prisma.applicationAttempt.update({ where: { id: intent.idempotencyId }, data: { state: 'SUCCEEDED', applicationId: confirmed.id, errorCode: null } });
          return success(confirmed, true);
        }
        const unknown = callbackCompleted;
        await prisma.applicationAttempt.updateMany({ where: { id: intent.idempotencyId, state: { in: ['PENDING','UNKNOWN'] } }, data: {
          state: unknown ? 'UNKNOWN' : 'FAILED', errorCode: unknown ? 'COMMIT_OUTCOME_UNKNOWN' : (error.code || 'APPLICATION_FAILED'),
        } });
        if (unknown) {
          if (newlyCreatedStorageKey) await markUploadOutcomeUnknown(newlyCreatedStorageKey).catch(() => {});
          return response(res, 503, false, { state: 'UNKNOWN', idempotencyId: intent.idempotencyId }, 'No se pudo confirmar el resultado. Conserva la misma intención y consulta su estado.', { code: 'COMMIT_OUTCOME_UNKNOWN' });
        }
        if (newlyCreatedStorageKey) await cleanupUnreferencedStorageKey(newlyCreatedStorageKey);
      } catch {
        if (newlyCreatedStorageKey) await markUploadOutcomeUnknown(newlyCreatedStorageKey).catch(() => {});
        await prisma.applicationAttempt.updateMany({ where: { id: intent.idempotencyId, state: { in: ['PENDING','UNKNOWN'] } }, data: { state: 'UNKNOWN', errorCode: 'COMMIT_OUTCOME_UNKNOWN' } }).catch(() => {});
        return response(res, 503, false, { state: 'UNKNOWN', idempotencyId: intent.idempotencyId }, 'Resultado pendiente de reconciliación. Conserva la misma intención.', { code: 'COMMIT_OUTCOME_UNKNOWN' });
      }
    }
    return response(res, error.statusCode || 500, false, null, error.statusCode ? error.message : 'No se pudo procesar la postulación.', {
      code: error.code || 'APPLICATION_FAILED', ...(error.currentVersionId ? { currentVersionId: error.currentVersionId } : {}),
    });
  }
};

const reconcileApplicationAttempt=async(req,res)=>{
  try{
    const result=await reconcileAttempt(prisma,{idempotencyId:req.params.idempotencyId,userId:req.user.userId||req.user.id,jobId:req.body?.jobId,jobVersionId:req.body?.jobVersionId});
    return response(res,200,true,result,'Intención resuelta. Revisa la oferta antes de volver a postular.');
  }catch(e){return response(res,e.statusCode||503,false,null,e.statusCode?e.message:'No se puede confirmar el resultado todavía.',{code:e.code||'APPLICATION_ATTEMPT_UNKNOWN'});}
};

const getApplicationAttempt = async (req, res) => {
  try {
    const state = await readApplicationAttempt(prisma, {
      idempotencyId: req.params.idempotencyId, userId: req.user.userId || req.user.id, jobId: req.query.jobId,
    });
    res.setHeader('Cache-Control', 'private, no-store');
    return response(res, 200, true, state, 'Estado de la intención de postulación.');
  } catch (error) {
    return response(res, error.statusCode || 503, false, null, error.statusCode ? error.message : 'Estado temporalmente desconocido.', { code: error.code || 'APPLICATION_ATTEMPT_UNKNOWN' });
  }
};
/**
 * PATCH /api/participants/applications/:applicationId/withdraw
 * Retiro voluntario e irreversible de una postulación mientras permanezca en `PENDING`
 * (`RF-06`, `RN-07`, `CA-06`, `EV_APP_03`, `CP-10`, `CP-13`).
 */
const withdrawApplication = async (req, res) => {
  try {
    const userId = req.user.userId || req.user.id;
    const { applicationId } = req.params;
    const confirmPermanentWithdrawal = req.body?.confirmPermanentWithdrawal === true;

    if (!confirmPermanentWithdrawal) {
      return response(
        res,
        400,
        false,
        null,
        'Debes confirmar explícitamente que comprendes que el retiro de la postulación es permanente e irreversible (confirmPermanentWithdrawal: true) (RN-07).',
        { code: 'CONFIRMATION_REQUIRED' },
      );
    }

    const updated = await prisma.$transaction(async (tx) => {
      const { application: appRow } = await lockApplication(tx, applicationId);

      if (!appRow || appRow.userId !== userId) {
        const err = new Error('Postulación no encontrada.');
        err.statusCode = 404;
        throw err;
      }

      if (appRow.status !== 'PENDING') {
        const err = new Error(
          `Solo puedes retirar una postulación mientras permanezca en estado "Recibida" (PENDING). Estado actual: ${appRow.status} (CA-06).`,
        );
        err.statusCode = 409;
        err.code = 'WITHDRAWAL_NOT_ALLOWED_IN_CURRENT_STATUS';
        throw err;
      }

      const now = new Date();
      const withdrawnApp = await tx.application.update({
        where: { id: applicationId },
        data: {
          status: 'WITHDRAWN',
          withdrawnAt: now,
        },
        include: {
          job: {
            include: JOB_COMPANY_INCLUDE,
          },
        },
      });

      await recordApplicationEvent(tx, {
        applicationId,
        eventType: 'EV_APP_03',
        jobVersionId: appRow.jobVersionId,
        actorUserId: userId,
        previousStatus: 'PENDING',
        newStatus: 'WITHDRAWN',
        metadata: {
          jobId: appRow.jobId,
          withdrawnAt: now.toISOString(),
          permanentWithdrawalConfirmed: true,
        },
      });

      return withdrawnApp;
    });

    return response(
      res,
      200,
      true,
      publicApplicationCv(updated, 'participants'),
      'Postulación retirada de forma permanente (WITHDRAWN). No podrás volver a postularte a esta oportunidad.',
    );
  } catch (error) {
    if (error.statusCode) {
      return response(res, error.statusCode, false, null, error.message, { code: error.code });
    }
    console.error('[participantController] withdrawApplication:', error);
    return response(res, 500, false, null, 'Error interno al retirar la postulación.');
  }
};

/**
 * POST /api/participants/jobs/:jobId/save
 */
const toggleSavedJob = async (req, res) => {
  const { jobId } = req.params;
  const userId = req.user?.userId || req.user?.id;

  try {
    if (!userId) {
      return response(res, 401, false, null, 'Usuario no autenticado.');
    }

    const job = await prisma.job.findUnique({ where: { id: jobId }, include: { companyProfile: { select: { operationStatus: true } } } });
    if (!job) {
      return response(res, 404, false, null, 'Oportunidad no encontrada.');
    }

    const existingSave = await prisma.savedJob.findUnique({
      where: { userId_jobId: { userId, jobId } },
    });

    if (existingSave) {
      await prisma.savedJob.delete({
        where: { userId_jobId: { userId, jobId } },
      });
      return response(
        res,
        200,
        true,
        { saved: false, jobId },
        'Oportunidad eliminada de tus guardados.',
      );
    }

    if (!isPublicJob(job)) {
      return response(res, 400, false, null, 'Solo puedes guardar oportunidades abiertas.');
    }

    const saved = await prisma.savedJob.create({
      data: { userId, jobId },
    });
    return response(
      res,
      201,
      true,
      { saved: true, jobId, savedAt: saved.createdAt },
      'La oferta ya está en Guardadas para que puedas revisarla después.',
    );
  } catch (error) {
    if (error.code === 'P2002' && userId) {
      const currentSave = await prisma.savedJob.findUnique({
        where: { userId_jobId: { userId, jobId } },
      });

      if (currentSave) {
        return response(
          res,
          200,
          true,
          { saved: true, jobId, savedAt: currentSave.createdAt },
          'La oportunidad ya estaba guardada.',
        );
      }
    }

    console.error('[participantController] toggleSavedJob:', error);
    return response(res, 500, false, null, 'Error interno al guardar la oportunidad.');
  }
};

/**
 * GET /api/participants/jobs/saved
 */
const getSavedJobs = async (req, res) => {
  try {
    const userId = req.user?.userId || req.user?.id;
    if (!userId) {
      return response(res, 401, false, null, 'Usuario no autenticado.');
    }

    const savedJobs = await prisma.savedJob.findMany({
      where: { userId },
      include: {
        job: {
          include: JOB_COMPANY_INCLUDE,
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    const formatted = savedJobs.map((item) => ({
      ...item,
      listingAvailable: isPublicJob(item.job),
      job: item.job ? overlayCurrentVersion(item.job) : item.job,
    }));

    return response(
      res,
      200,
      true,
      formatted,
      `Tienes ${formatted.length} oportunidad(es) guardada(s).`,
    );
  } catch (error) {
    console.error('[participantController] getSavedJobs:', error);
    return response(res, 500, false, null, 'Error interno al obtener oportunidades guardadas.');
  }
};

/**
 * GET /api/participants/applications
 */
const getMyApplications = async (req, res) => {
  try {
    const userId = req.user.userId || req.user.id;
    const withInternships = internships.enabledFor(req.user);

    const applications = await prisma.application.findMany({
      where: { userId, ...readApplicationFilters(req.query) },
      include: {
        ...(withInternships ? { internship: true } : {}),
        job: {
          include: JOB_COMPANY_INCLUDE,
        },
        jobVersion: {
          select: {
            id: true,
            versionNumber: true,
            title: true,
            opportunityType: true,
            modality: true,
            location: true,
            schedule: true,
            createdAt: true,
          },
        },
        cvDocument: { select: cvMetadataSelect },
      },
      orderBy: [{ appliedAt: 'desc' }, { id: 'asc' }],
    });

    return response(
      res,
      200,
      true,
      applications.map(({ internship, ...application }) => ({
        ...publicApplicationCv(application, 'participants'),
        ...(withInternships && (application.jobVersion?.opportunityType ?? application.job?.opportunityType) === 'INTERNSHIP'
          ? { internship: internships.statusView(internship), internshipEnabled: true }
          : {}),
      })),
      `Tienes ${applications.length} postulación(es) registrada(s).`,
    );
  } catch (error) {
    if (error.statusCode === 400) return response(res, 400, false, null, error.message);
    console.error('[participantController] getMyApplications:', error);
    return response(res, 500, false, null, 'Error interno al obtener tus postulaciones.');
  }
};

/**
 * PATCH /api/participants/applications/:applicationId/cv
 * Reemplaza el CV de una postulación ÚNICAMENTE mientras permanezca en `PENDING`,
 * creando un nuevo `CvDocument` inmutable y registrando `EV_APP_04` (`CA-06`, `CP-13`).
 */
const replaceApplicationCv = async (req, res) => {
  let newlyCreatedStorageKey = null;
  let callbackCompleted = false;

  try {
    const userId = req.user.userId || req.user.id;
    const { applicationId } = req.params;
    const documentId = req.body?.cvDocumentId;
    const usesExistingDocument = documentId !== undefined;

    if (usesExistingDocument
      ? req.file || typeof documentId !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/.test(documentId)
      : !req.file?.buffer) {
      return response(res, 400, false, null, 'Selecciona un CV existente o adjunta un PDF válido.');
    }

    const updatedApplication = await prisma.$transaction(async (tx) => {
      const { application: appRow } = await lockApplication(tx, applicationId);

      if (!appRow || appRow.userId !== userId) {
        const err = new Error('Postulación no encontrada.');
        err.statusCode = 404;
        throw err;
      }

      if (appRow.status !== 'PENDING') {
        const err = new Error(
          `Solo puedes reemplazar el CV mientras la postulación permanezca en estado "Recibida" (PENDING). Estado actual: ${appRow.status} (CA-06, CP-13).`,
        );
        err.statusCode = 409;
        err.code = 'CV_REPLACE_NOT_ALLOWED_IN_CURRENT_STATUS';
        throw err;
      }

      const include = { job: { include: JOB_COMPANY_INCLUDE }, cvDocument: true };
      const candidateId = usesExistingDocument ? documentId : appRow.cvDocumentId;
      const existing = candidateId
        ? await tx.cvDocument.findFirst({ where: { id: candidateId, userId } })
        : null;
      if (usesExistingDocument && !existing) {
        throw domainError('CV no encontrado.', 404, 'CV_DOCUMENT_NOT_FOUND');
      }
      if (usesExistingDocument && (!supportedCvMime(existing.mimeType) || existing.byteSize < 1)) {
        throw domainError('El documento seleccionado no es un CV válido.', 400, 'INVALID_CV_DOCUMENT');
      }
      // El candado de postulación serializa reintentos y envíos iguales desde otra pestaña.
      const originalName = req.file?.cvFormat?.originalName || req.file?.originalname || 'curriculum.pdf';
      const repeatsUpload = !usesExistingDocument && existing && existing.mimeType === (req.file.cvFormat?.mimeType || 'application/pdf') && existing.originalName === originalName &&
        existing.sha256 === createHash('sha256').update(req.file.buffer).digest('hex');
      if (existing && existing.id === appRow.cvDocumentId && (usesExistingDocument || repeatsUpload)) {
        return tx.application.findUnique({ where: { id: applicationId }, include });
      }

      const cvDocument = usesExistingDocument ? existing : (await createImmutableCvDocument(tx, {
        userId,
        buffer: req.file.buffer,
        originalName,
        format: req.file.cvFormat,
        onStorageKey: (key) => { newlyCreatedStorageKey = key; },
      })).cvDocument;

      const updated = await tx.application.update({
        where: { id: applicationId },
        data: {
          appliedCvUrl: cvDocument.storageKey,
          cvDocumentId: cvDocument.id,
        },
        include,
      });

      await recordApplicationEvent(tx, {
        applicationId,
        eventType: 'EV_APP_04',
        jobVersionId: appRow.jobVersionId,
        actorUserId: userId,
        previousStatus: 'PENDING',
        newStatus: 'PENDING',
        previousCvDocumentId: appRow.cvDocumentId,
        newCvDocumentId: cvDocument.id,
        metadata: {
          jobId: appRow.jobId,
          originalName: cvDocument.originalName,
          sha256: cvDocument.sha256,
        },
      });

      callbackCompleted = true;
      return updated;
    });

    return response(
      res,
      200,
      true,
      publicApplicationCv(updatedApplication, 'participants'),
      'La empresa verá este nuevo CV al revisar tu postulación.',
    );
  } catch (error) {
    newlyCreatedStorageKey = newlyCreatedStorageKey || error.storageKey;
    if (callbackCompleted) {
      if (newlyCreatedStorageKey) await markUploadOutcomeUnknown(newlyCreatedStorageKey).catch(() => {});
      return response(res, 503, false, { state: 'UNKNOWN' }, 'No se pudo confirmar la sustitución. Consulta el historial antes de volver a reemplazar el CV.', { code: 'COMMIT_OUTCOME_UNKNOWN' });
    }
    if (newlyCreatedStorageKey && !callbackCompleted) {
      await cleanupUnreferencedStorageKey(newlyCreatedStorageKey).catch(() => {});
    }
    if (error.statusCode) {
      return response(res, error.statusCode, false, null, error.message, { code: error.code });
    }
    console.error('[participantController] replaceApplicationCv:', error);
    return response(res, 500, false, null, 'Error interno al reemplazar el CV.');
  }
};

/**
 * GET /api/participants/jobs/:jobId/application-coach
 * Devuelve la Matriz Requisito / Evidencia explicable sin porcentaje numérico (RN-15).
 */
const getApplicationCoach = async (req, res) => {
  try {
    const userId = req.user.userId || req.user.id;
    const { jobId } = req.params;

    const [profile, job] = await Promise.all([
      prisma.studentProfile.findUnique({
        where: { userId },
        include: {
          user: { select: { profilePictureUrl: true } },
          experienceProjects: true,
        },
      }),
      prisma.job.findUnique({
        where: { id: jobId },
        include: {
          companyProfile: true,
          currentVersion: true,
        },
      }),
    ]);

    if (!profile) {
      return response(res, 404, false, null, 'Perfil de participante no encontrado.');
    }

    if (!isPublicJob(job)) {
      return response(res, 404, false, null, 'Oportunidad no disponible o no encontrada.');
    }

    const effectiveJob = overlayCurrentVersion(job);

    const coach = await generateApplicationCoach({
      studentProfile: {
        id: profile.id,
        major: profile.major || '',
        graduationYear: profile.graduationYear || null,
        experience: profile.experience || '',
        cvUrl: Boolean(profile.cvUrl),
        skills: profile.skills || [],
        preferredTracks: profile.preferredTracks || [],
        preferredModalities: profile.preferredModalities || [],
        preferredCity: profile.preferredCity || '',
        availability: profile.availability || '',
        languages: Array.isArray(profile.languages) ? profile.languages : [],
        experienceProjects: (profile.experienceProjects || [])
          .map((project) => ({
            type: project.type,
            title: project.title,
            organization: project.organization,
            description: project.description,
            skills: project.skills || [],
          }))
          .slice(0, 5),
      },
      job: {
        id: effectiveJob.id,
        title: effectiveJob.title,
        description: effectiveJob.description,
        requirements: effectiveJob.requirements,
        sector: effectiveJob.sector,
        opportunityType: effectiveJob.opportunityType,
        targetCareers: effectiveJob.targetCareers || [],
        location: effectiveJob.location,
        modality: effectiveJob.modality,
        schedule: effectiveJob.schedule,
        offersSalary: effectiveJob.offersSalary,
      },
      company: job.companyProfile
        ? {
            companyName: job.companyProfile.companyName,
            sector: job.companyProfile.sector,
            location: job.companyProfile.location,
          }
        : null,
    });

    return response(
      res,
      200,
      true,
      {
        jobId,
        jobVersionId: effectiveJob.jobVersionId,
        generatedAt: new Date().toISOString(),
        ...coach,
      },
      'Matriz Requisito / Evidencia generada correctamente.',
    );
  } catch (error) {
    console.error('[participantController] getApplicationCoach:', error);
    return response(res, 500, false, null, 'Error interno al generar la matriz orientativa.');
  }
};

/**
 * GET /api/participants/applications/:applicationId/cv
 */
const downloadApplicationCv = async (req, res) => {
  try {
    const userId = req.user.userId || req.user.id;
    const { applicationId } = req.params;

    const application = await prisma.application.findUnique({
      where: { id: applicationId },
      select: {
        userId: true,
        appliedCvUrl: true,
        cvDocument: {
          select: { storageKey: true, originalName: true, mimeType: true, byteSize: true },
        },
      },
    });

    if (!application || application.userId !== userId) {
      return response(res, 404, false, null, 'Postulación no encontrada.');
    }

    const storageRef = application.cvDocument?.storageKey || application.appliedCvUrl;
    if (!storageRef) {
      return response(res, 404, false, null, 'Esta postulación no tiene CV adjunto.');
    }

    return sendCvReference(res, storageRef, application.cvDocument);
  } catch (error) {
    console.error('[participantController] downloadApplicationCv:', error);
    return response(res, 500, false, null, 'Error interno al descargar el CV.');
  }
};

module.exports = {
  getOpenJobs,
  getRecommendedJobs,
  getJobById,
  applyToJob,
  getApplicationAttempt,
  reconcileApplicationAttempt,
  withdrawApplication,
  toggleSavedJob,
  getSavedJobs,
  getMyApplications,
  replaceApplicationCv,
  getApplicationCoach,
  downloadApplicationCv,
};
