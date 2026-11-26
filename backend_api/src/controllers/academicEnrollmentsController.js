'use strict';

const { createHash } = require('node:crypto');
const prisma = require('../config/prisma');
const rosterSource = require('../services/institutionalRosterSource');
const { logFailure } = require('../utils/logFailure');
const { academicGradesEnabled, verifiedGrade, gradeFields } = require('../services/academicGradePolicy');

const academicEnrollmentsEnabled = () => process.env.ACADEMIC_ENROLLMENTS_ENABLED === 'true';

function enrollmentId(institutionalRecordId, programCode) {
  return createHash('sha256').update(JSON.stringify([institutionalRecordId, programCode])).digest('base64url');
}

function ownsRosterIdentity(profile, record, identityId) {
  return Boolean(profile?.user?.verifiedAt && profile.user.emailVerifiedAt &&
    profile.cif === record?.cif && record?.institutionalEmail?.toLowerCase() === profile.user.email.toLowerCase() &&
    (!profile.institutionalRecordId || profile.institutionalRecordId === identityId));
}

async function academicIdentityFor(userId, db = prisma) {
  const profile = await db.studentProfile.findUnique({
    where: { userId },
    select: {
      cif: true, major: true, institutionalRecordId: true,
      user: { select: { email: true, emailVerifiedAt: true, verifiedAt: true } },
    },
  });
  if (!profile) return { status: 'NOT_FOUND' };
  if (!profile.user.verifiedAt || !profile.user.emailVerifiedAt || !/^[0-9]{8}$/.test(profile.cif)) {
    return { status: 'PENDING_RECONCILIATION' };
  }
  const { record, source } = await rosterSource.lookupCif(profile.cif, db, { includeUnmatched: true });
  if (!record) {
    return { status: profile.major.trim() || profile.institutionalRecordId ? 'PENDING_RECONCILIATION' : 'EMPTY' };
  }
  const identity = await db.institutionalRecord.findUnique({
    where: { cif: profile.cif }, select: { id: true },
  });
  if (!identity || !ownsRosterIdentity(profile, record, identity.id)) return { status: 'PENDING_RECONCILIATION' };
  return { status: 'VERIFIED', identityId: identity.id, source };
}

async function getAcademicEnrollments(req, res) {
  const pilot = require('../config/academicPilot');
  if (!academicEnrollmentsEnabled() || (pilot.enabled() && !pilot.isPilotAccount(req.user))) {
    return res.status(404).json({
      success: false, data: null, code: 'ACADEMIC_ENROLLMENTS_DISABLED',
      message: 'La consulta de formación académica aún no está habilitada.',
    });
  }
  try {
    const { status, identityId, source } = await academicIdentityFor(req.user.userId);
    if (status === 'NOT_FOUND') {
      return res.status(404).json({ success: false, data: null, message: 'Perfil de estudiante no encontrado.' });
    }

    const reply = (status, enrollments = []) => res.status(200).json({
      success: true, data: { status, enrollments, ...(academicGradesEnabled() ? { academicGradesEnabled: true } : {}) },
      message: 'Formación académica consultada.',
    });
    if (status !== 'VERIFIED') return reply(status);
    const gradesEnabled = academicGradesEnabled();
    const observations = await prisma.academicEnrollmentObservation.findMany({
      where: { institutionalRecordId: identityId, rosterVersionId: source.id },
      select: { programCode: true, programName: true, academicStatus: true, ...(gradesEnabled ? gradeFields : {}) },
      orderBy: [{ programName: 'asc' }, { programCode: 'asc' }],
    });
    if (!observations.length) return reply('PENDING_RECONCILIATION');
    return reply('VERIFIED', observations.map((row) => ({
      id: enrollmentId(identityId, row.programCode),
      programCode: row.programCode, programName: row.programName, academicStatus: row.academicStatus,
      verification: { rosterVersionId: source.id, rosterActivatedAt: source.activatedAt },
      ...(gradesEnabled ? { verifiedGrade: verifiedGrade(row) } : {}),
    })));
  } catch (error) {
    logFailure('[academicEnrollments] get', error);
    const status = error.statusCode === 503 || error.code === 'P2021' ? 503 : 500;
    return res.status(status).json({
      success: false, data: null, message: 'No se pudo consultar tu formación académica.',
    });
  }
}

module.exports = { academicEnrollmentsEnabled, getAcademicEnrollments, academicIdentityFor, ownsRosterIdentity, enrollmentId };
