'use strict';

const prisma = require('../config/prisma');
const schedule = require('../services/participantSchedule');
const { createAcademicScheduleDocument, cleanupUnreferencedStorageKey, markUploadOutcomeUnknown, sendCvReference } = require('../utils/cvStorage');
const { logFailure } = require('../utils/logFailure');

function action(handler) {
  return async (req, res) => {
    res.set('Cache-Control', 'private, no-store');
    try {
      const value = await handler(req, res);
      if (!res.headersSent) return res.json({ success: true, data: value });
    } catch (error) {
      if (!error.statusCode) logFailure('[participantSchedule]', error);
      const storageUnavailable = error.code === 'CV_STORAGE_UNAVAILABLE';
      const migrationPending = ['P2021', 'P2022'].includes(error.code);
      return res.status(error.statusCode || (migrationPending ? 503 : 500)).json({
        success: false, data: null,
        code: storageUnavailable ? 'SCHEDULE_STORAGE_UNAVAILABLE' : error.statusCode ? error.code : 'SCHEDULE_UNAVAILABLE',
        message: storageUnavailable ? 'No se pudo guardar el PDF del horario. Intenta nuevamente.'
          : error.statusCode ? error.message : 'Horarios y disponibilidad no está disponible en este momento.',
        ...(error.conflicts ? { conflicts: error.conflicts } : {}),
      });
    }
  };
}

function revision(req) {
  const value = req.get('X-Schedule-Revision');
  if (!/^\d{1,10}$/.test(value || '') || Number(value) >= 2147483647) throw schedule.invalid('Envía la revisión actual del horario.');
  return Number(value);
}

const owner = (req) => req.user.userId;
const read = action((req) => prisma.$transaction((tx) => schedule.ownView(tx, owner(req)), { isolationLevel: 'RepeatableRead' }));
const availability = action(async (req) => {
  const { availability, timeZone, revision } = await prisma.$transaction((tx) => schedule.ownView(tx, owner(req)), { isolationLevel: 'RepeatableRead' });
  return { availability, timeZone, revision };
});
const write = (type, writer) => action(async (req) => (
  await schedule.mutate(prisma, owner(req), revision(req), type, (tx, options) => writer(tx, options, req))
).view);
const createClass = write('SCHEDULE_CLASS_CREATED', (tx, options, req) => schedule.writeClass(tx, options, owner(req), null, req.body));
const updateClass = write('SCHEDULE_CLASS_UPDATED', (tx, options, req) => schedule.writeClass(tx, options, owner(req), req.params.blockId, req.body));
const deleteClass = write('SCHEDULE_CLASS_REMOVED', (tx, _options, req) => schedule.removeClass(tx, owner(req), req.params.blockId));
const updateAvailability = write('SCHEDULE_AVAILABILITY_UPDATED', (tx, options, req) => schedule.writeAvailability(tx, options, owner(req), req.body));
const companyAvailability = action((req) => prisma.$transaction(
  (tx) => schedule.companyAvailability(tx, owner(req), req.params.applicationId), { isolationLevel: 'RepeatableRead' },
));

async function removeCurrentDocument(tx, userId) {
  const previous = await tx.academicScheduleDocument.findUnique({ where: { userId }, select: { storageKey: true } });
  if (!previous) return null;
  await tx.academicScheduleDocument.delete({ where: { userId } });
  await tx.fileUploadIntent.updateMany({
    where: { storageKey: previous.storageKey }, data: { state: 'CLEANUP_PENDING', lastError: null },
  });
  return previous.storageKey;
}

async function changeDocument(req, replacing) {
  const userId = owner(req);
  const file = req.file;
  if (replacing && !file) throw schedule.invalid('Selecciona un PDF del horario.');
  let createdKey;
  let callbackCompleted = false;
  try {
    const { view, result: previous } = await schedule.mutate(prisma, userId, revision(req),
      replacing ? 'SCHEDULE_DOCUMENT_SAVED' : 'SCHEDULE_DOCUMENT_REMOVED', async (tx) => {
        const oldKey = await removeCurrentDocument(tx, userId);
        if (replacing) {
          await createAcademicScheduleDocument(tx, {
            userId, buffer: file.buffer, originalName: file.originalname, format: file.cvFormat,
            onStorageKey: (key) => { createdKey = key; },
          });
        } else if (!oldKey) throw schedule.missing();
        return oldKey;
      }, () => { callbackCompleted = true; });
    if (previous) await cleanupUnreferencedStorageKey(previous).catch(() => {});
    return view;
  } catch (error) {
    if (callbackCompleted) {
      if (createdKey) await markUploadOutcomeUnknown(createdKey).catch(() => {});
      throw schedule.failure(503, 'SCHEDULE_COMMIT_UNKNOWN', 'No se pudo confirmar el cambio. Recarga el horario antes de intentar de nuevo.');
    }
    if (createdKey) await cleanupUnreferencedStorageKey(createdKey).catch(() => {});
    throw error;
  }
}

const uploadDocument = action((req) => changeDocument(req, true));
const deleteDocument = action((req) => changeDocument(req, false));
const downloadDocument = action(async (req, res) => {
  const document = await prisma.academicScheduleDocument.findUnique({ where: { userId: owner(req) } });
  if (!document) throw schedule.missing();
  return sendCvReference(res, document.storageKey, document, 'PDF del horario');
});

module.exports = { read, availability, createClass, updateClass, deleteClass, updateAvailability, companyAvailability, uploadDocument, deleteDocument, downloadDocument };
