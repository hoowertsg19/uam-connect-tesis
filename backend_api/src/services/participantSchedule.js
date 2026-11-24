'use strict';

const { academicEnrollmentsEnabled, academicIdentityFor, enrollmentId } = require('../controllers/academicEnrollmentsController');
const { publicCvDocument } = require('../utils/cvFormats');

const TIME_ZONE = 'America/Managua';
const MAX_CLASSES = 112;
const MAX_INTERVALS = 56;
const orderBy = [{ day: 'asc' }, { startMinute: 'asc' }, { endMinute: 'asc' }, { id: 'asc' }];
const failure = (statusCode, code, message, conflicts) => Object.assign(new Error(message), { statusCode, code, conflicts });
const invalid = (message) => failure(400, 'SCHEDULE_INVALID', message);
const missing = () => failure(404, 'SCHEDULE_NOT_FOUND', 'No se encontró el recurso.');
const stale = () => failure(409, 'SCHEDULE_REVISION_CONFLICT', 'El horario cambió en otra sesión. Recarga antes de guardar.');
const conflict = (blocks) => failure(409, 'SCHEDULE_TIME_CONFLICT', 'Corrige los intervalos que se superponen.', blocks.map(intervalView));
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

function onlyFields(value, fields) {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).some((key) => !fields.includes(key))) {
    throw invalid('Los campos del horario no son válidos.');
  }
}

function minute(value) {
  if (typeof value !== 'string' || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value)) throw invalid('Usa horas en formato de 24 horas (HH:mm).');
  const [hours, minutes] = value.split(':').map(Number);
  return hours * 60 + minutes;
}

function time(value) {
  return `${String(Math.floor(value / 60)).padStart(2, '0')}:${String(value % 60).padStart(2, '0')}`;
}

function interval(input) {
  const { day, start, end } = input;
  if (!Number.isInteger(day) || day < 1 || day > 7) throw invalid('Selecciona un día de lunes a domingo.');
  const startMinute = minute(start);
  const endMinute = minute(end);
  if (startMinute >= endMinute) throw invalid('La hora de fin debe ser posterior al inicio, dentro del mismo día.');
  return { day, startMinute, endMinute };
}

const overlaps = (a, b) => a.day === b.day && a.startMinute < b.endMinute && b.startMinute < a.endMinute;
const sameTime = (a, b) => a.day === b.day && a.startMinute === b.startMinute && a.endMinute === b.endMinute;
const intervalView = ({ id, day, startMinute, endMinute, kind }) => ({ id, day, start: time(startMinute), end: time(endMinute), kind });
const intervalFields = ['day', 'start', 'end'];
const safeText = (value) => {
  if (value == null) return null;
  if (typeof value !== 'string' || value.trim().length > 120 || /[\x00-\x1f\x7f]/.test(value)) throw invalid('Usa un nombre de actividad de hasta 120 caracteres.');
  return value.trim() || null;
};

async function enrollmentOptions(tx, userId) {
  if (!academicEnrollmentsEnabled()) return { verified: false, rows: [] };
  let identity;
  try {
    identity = await academicIdentityFor(userId, tx);
  } catch (error) {
    if (error.code === 'INSTITUTIONAL_SOURCE_UNAVAILABLE') return { verified: false, rows: [] };
    throw error;
  }
  if (identity.status !== 'VERIFIED') return { verified: false, rows: [] };
  const rows = await tx.academicEnrollmentObservation.findMany({
    where: { institutionalRecordId: identity.identityId, rosterVersionId: identity.source.id },
    select: { institutionalRecordId: true, programCode: true, programName: true, academicStatus: true, gradeAcademicPeriod: true },
    orderBy: [{ programName: 'asc' }, { programCode: 'asc' }],
  });
  return { verified: true, rows: rows.map((row) => ({ ...row, id: enrollmentId(row.institutionalRecordId, row.programCode) })) };
}

const effective = (row, options) => row.active && (!row.programCode || !options.verified ||
  options.rows.some((choice) => choice.programCode === row.programCode && choice.academicStatus === 'ACTIVE'));

async function ownView(tx, userId, knownOptions) {
  const profile = await tx.studentProfile.findUnique({
    where: { userId },
    select: { major: true, weeklySchedule: { include: { blocks: { orderBy }, document: true } } },
  });
  if (!profile) throw missing();
  const options = knownOptions || await enrollmentOptions(tx, userId);
  const schedule = profile.weeklySchedule;
  const blocks = schedule?.blocks || [];
  return {
    timeZone: TIME_ZONE, revision: schedule?.revision ?? 0, legacyMajor: profile.major || null,
    enrollments: options.rows.map(({ id, programCode, programName, academicStatus, gradeAcademicPeriod }) => ({
      id, programCode, name: programName, active: academicStatus === 'ACTIVE', periods: gradeAcademicPeriod ? [gradeAcademicPeriod] : [],
    })),
    classes: blocks.filter((row) => row.kind === 'CLASS').map((row) => {
      const choice = options.rows.find((entry) => entry.programCode === row.programCode);
      return {
        ...intervalView(row), active: row.active, inEffect: effective(row, options), title: row.title, period: row.period,
        enrollmentId: row.programCode ? enrollmentId(row.institutionalRecordId, row.programCode) : null,
        enrollmentName: choice?.programName ?? (row.programCode ? null : profile.major || null),
      };
    }),
    availability: {
      declared: schedule?.availabilityDeclared ?? false, shared: schedule?.shareAvailability ?? false,
      intervals: blocks.filter((row) => row.kind === 'WORK').map(intervalView),
    },
    document: publicCvDocument(schedule?.document),
  };
}

async function mutate(db, userId, revision, action, writer, beforeCommit) {
  return db.$transaction(async (tx) => {
    if (!await tx.studentProfile.findUnique({ where: { userId }, select: { id: true } })) throw missing();
    await tx.participantWeeklySchedule.createMany({ data: { userId }, skipDuplicates: true });
    const reserved = await tx.participantWeeklySchedule.updateMany({
      where: { userId, revision }, data: { revision: { increment: 1 } },
    });
    if (reserved.count !== 1) throw stale();
    const options = await enrollmentOptions(tx, userId);
    const result = await writer(tx, options);
    await tx.activityLog.create({ data: { userId, actionType: action, entityName: 'ParticipantWeeklySchedule' } });
    const view = await ownView(tx, userId, options);
    beforeCommit?.();
    return { view, result };
  }, { timeout: 12000 });
}

function classInput(body, options, existing) {
  onlyFields(body, [...intervalFields, 'active', 'title', 'period', 'enrollmentId']);
  if (typeof body.active !== 'boolean') throw invalid('Indica si el bloque está vigente.');
  const selected = body.enrollmentId;
  if (selected != null && (typeof selected !== 'string' || !/^[\w-]{43}$/.test(selected))) throw invalid('Selecciona una matrícula válida.');
  const course = options.rows.find((row) => row.id === selected);
  const previousId = existing?.programCode ? enrollmentId(existing.institutionalRecordId, existing.programCode) : null;
  if (selected && !course && selected !== previousId) throw missing();
  if (!selected && options.rows.some((row) => row.academicStatus === 'ACTIVE')) throw invalid('Selecciona la carrera a la que pertenece la clase.');
  if (body.active && (course && course.academicStatus !== 'ACTIVE' || selected && !course && !existing?.active)) {
    throw invalid('Solo una matrícula vigente admite clases activas.');
  }
  const permittedPeriod = course?.gradeAcademicPeriod || (selected === previousId ? existing?.period : null);
  if (body.period != null && (typeof body.period !== 'string' || body.period !== permittedPeriod)) throw invalid('Selecciona un período disponible para esta matrícula.');
  return {
    ...interval(body), kind: 'CLASS', active: body.active, title: safeText(body.title), period: body.period ?? null,
    institutionalRecordId: course?.institutionalRecordId ?? (selected ? existing?.institutionalRecordId : null),
    programCode: course?.programCode ?? (selected ? existing?.programCode : null),
  };
}

async function writeClass(tx, options, userId, id, body) {
  if (id && !uuid.test(id)) throw missing();
  const rows = await tx.participantScheduleBlock.findMany({ where: { userId } });
  const existing = rows.find((row) => row.id === id && row.kind === 'CLASS');
  if (id && !existing) throw missing();
  const candidate = classInput(body, options, existing);
  if (!existing) checkCapacity(rows, 1);
  checkClassConflicts(rows, options, candidate, id);
  if (existing) await tx.participantScheduleBlock.update({ where: { id }, data: candidate });
  else await tx.participantScheduleBlock.create({ data: { ...candidate, userId } });
}

function checkCapacity(rows, additions) {
  if (rows.filter((row) => row.kind === 'CLASS').length + additions > MAX_CLASSES) throw invalid('Se alcanzó el máximo de bloques de clase.');
}

function checkClassConflicts(rows, options, candidate, id) {
  const conflicts = rows.filter((row) => row.id !== id && (
    row.kind === 'CLASS' && sameTime(row, candidate) && row.programCode === candidate.programCode && row.period === candidate.period && row.active === candidate.active ||
    effective(candidate, options) && effective(row, options) && overlaps(candidate, row)
  ));
  if (conflicts.length) throw conflict(conflicts);
}

async function appendClasses(tx, options, userId, blocks) {
  const existing = await tx.participantScheduleBlock.findMany({ where: { userId } });
  checkCapacity(existing, blocks.length);
  const candidates = blocks.map((block) => ({ ...classInput(block, options), userId }));
  const compared = [...existing];
  for (const candidate of candidates) {
    checkClassConflicts(compared, options, candidate, null);
    compared.push(candidate);
  }
  await tx.participantScheduleBlock.createMany({ data: candidates });
}

async function removeClass(tx, userId, id) {
  if (!uuid.test(id)) throw missing();
  const result = await tx.participantScheduleBlock.deleteMany({ where: { id, userId, kind: 'CLASS' } });
  if (result.count !== 1) throw missing();
}

async function writeAvailability(tx, options, userId, body) {
  onlyFields(body, ['declared', 'shared', 'intervals']);
  const { declared, shared, intervals } = body;
  if (typeof declared !== 'boolean' || typeof shared !== 'boolean' || !Array.isArray(intervals) ||
      intervals.length > MAX_INTERVALS || !declared && (shared || intervals.length)) throw invalid('La declaración de disponibilidad no es válida.');
  const existing = await tx.participantScheduleBlock.findMany({ where: { userId } });
  const available = intervals.map((item) => {
    onlyFields(item, [...intervalFields, 'id']);
    const { id } = item;
    if (id != null && !existing.some((row) => row.id === id && row.kind === 'WORK')) throw missing();
    return { id, ...interval(item), kind: 'WORK' };
  });
  const ids = available.flatMap(({ id }) => id ? [id] : []);
  if (new Set(ids).size !== ids.length) throw invalid('Un intervalo aparece más de una vez.');
  const conflicts = available.flatMap((item, index) => [
    ...available.slice(0, index).filter((other) => overlaps(item, other)),
    ...existing.filter((row) => row.kind === 'CLASS' && effective(row, options) && overlaps(item, row)),
  ]);
  if (conflicts.length) throw conflict(conflicts);
  await tx.participantScheduleBlock.deleteMany({ where: { userId, kind: 'WORK', id: { notIn: ids } } });
  for (const { id, ...data } of available) {
    if (id) await tx.participantScheduleBlock.update({ where: { id }, data });
    else await tx.participantScheduleBlock.create({ data: { ...data, userId } });
  }
  await tx.participantWeeklySchedule.update({
    where: { userId }, data: { availabilityDeclared: declared, shareAvailability: shared },
  });
}

async function companyAvailability(tx, companyUserId, applicationId) {
  if (!uuid.test(applicationId)) throw missing();
  const application = await tx.application.findFirst({
    where: { id: applicationId, status: { not: 'WITHDRAWN' }, job: { companyProfile: { userId: companyUserId, approvalStatus: 'APPROVED' } } },
    select: { user: { select: { studentProfile: { select: { weeklySchedule: { select: {
      availabilityDeclared: true, shareAvailability: true,
      blocks: { where: { kind: 'WORK' }, orderBy, select: { day: true, startMinute: true, endMinute: true } },
    } } } } } } },
  });
  if (!application) throw missing();
  const schedule = application.user.studentProfile?.weeklySchedule;
  return {
    timeZone: TIME_ZONE,
    availability: schedule?.availabilityDeclared && schedule.shareAvailability
      ? schedule.blocks.map(({ day, startMinute, endMinute }) => ({ day, start: time(startMinute), end: time(endMinute) }))
      : null,
  };
}

module.exports = { failure, invalid, missing, stale, interval, overlaps, ownView, mutate, writeClass, appendClasses, removeClass, writeAvailability, companyAvailability };
