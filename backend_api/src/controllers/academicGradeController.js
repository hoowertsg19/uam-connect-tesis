'use strict';

const { z } = require('zod');
const prisma = require('../config/prisma');
const rosterSource = require('../services/institutionalRosterSource');
const { academicIdentityFor, ownsRosterIdentity, enrollmentId } = require('./academicEnrollmentsController');
const { academicGradesEnabled, configuredGradeScales, decimalText, scaleCode, inApprovedScale, verifiedGrade, gradeFields } = require('../services/academicGradePolicy');
const { logFailure } = require('../utils/logFailure');

const id = z.string().min(1).max(160);
const querySchema = z.strictObject({
  applicationIds: z.array(id).min(1).max(25).optional(),
  filter: z.strictObject({
    scaleCode,
    academicPeriod: z.string().trim().min(1).max(80),
    minimum: decimalText,
  }).optional(),
  page: z.number().int().min(1).max(10000).default(1),
  limit: z.number().int().min(1).max(100).default(25),
});
const decisionSchema = z.strictObject({ granted: z.boolean() });

function failure(statusCode, message) {
  return Object.assign(new Error(message), { statusCode });
}

function protectedAction(work) {
  return async (req, res) => {
    res.set('Cache-Control', 'private, no-store');
    if (!academicGradesEnabled()) {
      return res.status(404).json({ success: false, data: null, code: 'ACADEMIC_GRADES_DISABLED',
        message: 'La consulta académica está desactivada.' });
    }
    try {
      const data = await work(req);
      return res.status(200).json({ success: true, data, message: 'Operación académica completada.' });
    } catch (error) {
      const status = error instanceof z.ZodError ? 400 : error.statusCode || 500;
      if (status >= 500) logFailure('[academicGrade] request', error);
      return res.status(status).json({ success: false, data: null, message: status === 400
        ? 'Los datos de la solicitud académica no son válidos.'
        : status < 500 ? error.message : 'No se pudo completar la operación académica.' });
    }
  };
}

async function enrollmentFor(db, userId, requestedId) {
  const identity = await academicIdentityFor(userId, db);
  if (identity.status !== 'VERIFIED') return null;
  const rows = await db.academicEnrollmentObservation.findMany({
    where: { institutionalRecordId: identity.identityId, rosterVersionId: identity.source.id },
    select: { institutionalRecordId: true, programCode: true, gradeScaleCode: true, gradeValue: true },
  });
  return rows.find((row) => enrollmentId(row.institutionalRecordId, row.programCode) === requestedId) ?? null;
}

const consentFields = { institutionalRecordId: true, programCode: true, companyProfileId: true, grantedAt: true, revokedAt: true };
const consentMatches = (row, key) => enrollmentId(row.institutionalRecordId, row.programCode) === key;
const consentState = (row) => ({
  status: !row ? 'NOT_GRANTED' : row.revokedAt ? 'REVOKED' : 'GRANTED',
  grantedAt: row?.grantedAt ?? null,
  revokedAt: row?.revokedAt ?? null,
});

const listGradeConsents = protectedAction(async (req) => {
  const key = id.parse(req.params.enrollmentId);
  const all = key === 'all';
  const [enrollment, applications] = await Promise.all([
    all ? null : enrollmentFor(prisma, req.user.userId, key),
    prisma.application.findMany({
      where: { userId: req.user.userId },
      select: {
        id: true, status: true,
        job: { select: { title: true, companyProfile: { select: { id: true, companyName: true, approvalStatus: true } } } },
        academicGradeConsents: { select: { ...consentFields, companyProfile: { select: { companyName: true } } } },
      },
      orderBy: [{ appliedAt: 'desc' }, { id: 'asc' }],
    }),
  ]);
  const canGrantGrade = enrollment?.gradeValue != null && inApprovedScale(enrollment.gradeScaleCode, enrollment.gradeValue);
  const result = [];
  for (const app of applications) {
    if (all) {
      for (const consent of app.academicGradeConsents) {
        if (consent.revokedAt) continue;
        result.push({ applicationId: app.id, jobTitle: app.job.title,
          companyName: consent.companyProfile.companyName, canGrant: false,
          enrollmentId: enrollmentId(consent.institutionalRecordId, consent.programCode),
          programCode: consent.programCode, ...consentState(consent) });
      }
      continue;
    }
    const consent = app.academicGradeConsents.find((row) => consentMatches(row, key) && row.companyProfileId === app.job.companyProfile.id);
    if (!enrollment && !consent) continue;
    const canGrant = Boolean(canGrantGrade && app.status !== 'WITHDRAWN' && app.job.companyProfile.approvalStatus === 'APPROVED');
    if (!canGrant && !consent) continue;
    result.push({ applicationId: app.id, jobTitle: app.job.title, companyName: app.job.companyProfile.companyName,
      enrollmentId: key,
      canGrant, ...consentState(consent) });
  }
  return { applications: result };
});

const changeGradeConsent = protectedAction(async (req) => {
  const key = id.parse(req.params.enrollmentId);
  const applicationId = id.parse(req.params.applicationId);
  const { granted } = decisionSchema.parse(req.body);
  const userId = req.user.userId;
  return prisma.$transaction(async (tx) => {
    // Serializa decisiones sobre la misma postulación sin cambiar su estado ni updatedAt.
    const [locked] = await tx.$queryRaw`
      SELECT id FROM "Application" WHERE id = ${applicationId} AND "userId" = ${userId} FOR UPDATE`;
    if (!locked) throw failure(404, 'Postulación no disponible.');
    const application = await tx.application.findUnique({
      where: { id: applicationId },
      select: {
        status: true, job: { select: { companyProfile: { select: { id: true, approvalStatus: true } } } },
        academicGradeConsents: { select: consentFields },
      },
    });
    const current = application.academicGradeConsents.find((row) => consentMatches(row, key));
    if (!granted && (!current || current.revokedAt)) return consentState(current);
    const enrollment = granted ? await enrollmentFor(tx, userId, key) : current;
    if (granted && (application.status === 'WITHDRAWN' || application.job.companyProfile.approvalStatus !== 'APPROVED' ||
        enrollment?.gradeValue == null || !inApprovedScale(enrollment.gradeScaleCode, enrollment.gradeValue))) {
      throw failure(409, 'La matrícula o la postulación no permite conceder autorización.');
    }
    const companyProfileId = application.job.companyProfile.id;
    if (granted && current && !current.revokedAt && current.companyProfileId === companyProfileId) return consentState(current);

    const update = granted ? { grantedAt: new Date(), revokedAt: null, companyProfileId } : { revokedAt: new Date() };
    const identity = { applicationId, institutionalRecordId: enrollment.institutionalRecordId,
      programCode: enrollment.programCode };
    const result = await tx.academicGradeConsent.upsert({
      where: { applicationId_institutionalRecordId_programCode: identity },
      create: { ...identity, companyProfileId, ...update }, update, select: consentFields,
    });
    await tx.activityLog.create({ data: {
      userId, subjectUserId: userId, institutionalRecordId: identity.institutionalRecordId,
      entityName: 'AcademicGradeConsent', actionType: granted ? 'Autorización académica concedida' : 'Autorización académica revocada',
      details: JSON.stringify({ applicationId, enrollmentId: key, companyProfileId: result.companyProfileId, ...consentState(result) }),
    } });
    return consentState(result);
  });
});

const queryCompanyGrades = protectedAction(async (req) => {
  const { applicationIds, filter, page, limit } = querySchema.parse(req.body ?? {});
  const approved = configuredGradeScales();
  if (filter && !inApprovedScale(filter.scaleCode, filter.minimum, approved)) {
    throw failure(400, 'Filtro académico inválido.');
  }
  const job = await prisma.job.findFirst({
    where: { id: req.params.jobId, companyProfile: { userId: req.user.userId, approvalStatus: 'APPROVED' } },
    select: { id: true, companyProfileId: true },
  });
  if (!job) throw failure(404, 'Vacante no disponible.');
  const { source, records } = await rosterSource.readActive();
  const people = new Map(records.map((record) => [record.cif, record]));
  const consents = await prisma.academicGradeConsent.findMany({
    where: { companyProfileId: job.companyProfileId, revokedAt: null, application: { jobId: job.id, status: { not: 'WITHDRAWN' },
      job: { companyProfile: { id: job.companyProfileId, userId: req.user.userId, approvalStatus: 'APPROVED' } },
      ...(applicationIds ? { id: { in: applicationIds } } : {}) } },
    select: {
      applicationId: true, institutionalRecordId: true,
      application: { select: { user: { select: { email: true, verifiedAt: true, emailVerifiedAt: true,
        studentProfile: { select: { cif: true, institutionalRecordId: true } } } } } },
      enrollment: { select: {
        institutionalRecord: { select: { cif: true } },
        observations: { where: { rosterVersionId: source.id, gradeValue: { not: null } },
          select: { ...gradeFields, programName: true } },
      } },
    },
    orderBy: [{ applicationId: 'asc' }, { programCode: 'asc' }],
  });
  const rows = [];
  for (const consent of consents) {
    const { user } = consent.application;
    const cif = consent.enrollment.institutionalRecord.cif;
    if (!ownsRosterIdentity({ ...user.studentProfile, user }, people.get(cif), consent.institutionalRecordId)) continue;
    const observation = consent.enrollment.observations[0];
    const grade = verifiedGrade(observation);
    if (!grade || !inApprovedScale(grade.scaleCode, grade.value, approved)) continue;
    if (filter && (grade.scaleCode !== filter.scaleCode || grade.academicPeriod !== filter.academicPeriod ||
        Number(grade.value) < Number(filter.minimum))) continue;
    rows.push({ applicationId: consent.applicationId, programName: observation.programName, ...grade });
  }
  return { total: rows.length, rows: rows.slice((page - 1) * limit, page * limit) };
});

module.exports = { listGradeConsents, changeGradeConsent, queryCompanyGrades };
