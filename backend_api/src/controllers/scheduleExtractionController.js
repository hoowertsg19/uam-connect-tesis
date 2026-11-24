'use strict';

const { createHmac } = require('node:crypto');
const jwt = require('jsonwebtoken');
const multer = require('multer');
const { rateLimit } = require('express-rate-limit');
const prisma = require('../config/prisma');
const schedule = require('../services/participantSchedule');
const { MAX_CV_BYTES } = require('../utils/cvFormats');
const { MAX_PAGES, MAX_BLOCKS, CONSENT_VERSION, createGeminiScheduleProvider, createScheduleExtraction } = require('../services/scheduleExtraction');

const audience = 'uam-academic-schedule-import';
const key = () => createHmac('sha256', process.env.JWT_SECRET).update(audience).digest();
const ticket = (user, revision, expiresAt) => jwt.sign({
  authVersion: user.authVersion, revision, exp: expiresAt ?? Math.floor(Date.now() / 1000) + 20 * 60,
}, key(), { algorithm: 'HS256', audience, subject: user.userId });
const expired = () => schedule.failure(404, 'SCHEDULE_AI_PROPOSAL_UNAVAILABLE', 'La propuesta venció o no está disponible en esta sesión.');

function readTicket(input, user) {
  try {
    if (typeof input !== 'string' || input.length > 900) throw expired();
    const data = jwt.verify(input, key(), { algorithms: ['HS256'], audience, subject: user.userId });
    if (data.authVersion !== user.authVersion || !Number.isInteger(data.revision)) throw expired();
    return data;
  } catch { throw expired(); }
}

function sendFailure(res, err) {
  const known = Number.isInteger(err.statusCode) && typeof err.code === 'string' && /^(?:SCHEDULE_|INVALID_(?:CV|PDF)|PDF_VALIDATOR_UNAVAILABLE)/.test(err.code);
  return res.status(known ? err.statusCode : 500).json({
    success: false, data: null,
    code: known ? err.code : 'SCHEDULE_AI_OPERATION_FAILED',
    message: known ? err.message : 'No se pudo completar la operación. Puedes seguir usando el horario manual.',
    ...(known && err.conflicts ? { conflicts: err.conflicts } : {}),
  });
}

function bodyOnly(body, fields) {
  if (!body || typeof body !== 'object' || Array.isArray(body) ||
      Object.keys(body).length !== fields.length || Object.keys(body).some((field) => !fields.includes(field))) {
    throw schedule.invalid('Los datos de la propuesta no son válidos.');
  }
}

function createScheduleExtractionController({ db = prisma, provider = createGeminiScheduleProvider() } = {}) {
  const service = createScheduleExtraction(provider);
  const operation = (handler) => async (req, res) => {
    res.set('Cache-Control', 'private, no-store');
    try { return res.json({ success: true, data: await handler(req) }); }
    catch (error) { return sendFailure(res, error); }
  };
  const own = (req) => db.$transaction((tx) => schedule.ownView(tx, req.user.userId), { isolationLevel: 'RepeatableRead' });
  const status = operation(() => ({ ...service.status(), consentVersion: CONSENT_VERSION, maxPages: MAX_PAGES, maxBytes: MAX_CV_BYTES }));
  const available = (_req, res, next) => service.status().enabled ? next() : sendFailure(res,
    schedule.failure(503, 'SCHEDULE_AI_UNAVAILABLE', 'El análisis está desactivado o el proveedor aún no está disponible.'));
  const limiter = rateLimit({
    windowMs: 10 * 60_000, limit: 6, keyGenerator: (req) => req.user.userId,
    standardHeaders: 'draft-8', legacyHeaders: false,
    handler: (_req, res) => sendFailure(res, schedule.failure(429, 'SCHEDULE_AI_QUOTA', 'Se alcanzó el límite temporal de análisis.')),
  });
  const multipart = multer({
    storage: multer.memoryStorage(), limits: { fileSize: MAX_CV_BYTES + 1, files: 1, fields: 3, parts: 5, fieldSize: 100 },
  }).single('file');
  function upload(req, res, next) {
    require('../services/fileStaging').stagedOrMultipart(multipart, 'file')(req, res, (error) => {
      if (error?.statusCode && /^(?:FILE_|R2_|CV_STORAGE_)/.test(error.code || '')) {
        return res.status(error.statusCode).json({ success: false, data: null, code: error.code, message: error.message });
      }
      if (!error) return next();
      if (error.code === 'LIMIT_FILE_SIZE') return sendFailure(res, schedule.failure(413, 'SCHEDULE_AI_FILE_SIZE', 'El archivo supera 5 MiB.'));
      return sendFailure(res, schedule.invalid('Selecciona un archivo y confirma la autorización de análisis.'));
    });
  }
  const analyze = operation(async (req) => {
    bodyOnly(req.body, ['consentVersion', 'consent', 'scheduleOnly']);
    if (req.body.consentVersion !== CONSENT_VERSION || req.body.consent !== 'true' || req.body.scheduleOnly !== 'true') {
      throw schedule.failure(400, 'SCHEDULE_AI_CONSENT_REQUIRED', 'Confirma el envío y que el archivo muestra únicamente la tabla del horario.');
    }
    if (!req.file?.buffer?.length) throw schedule.invalid('Selecciona un archivo con contenido.');
    if (req.file.buffer.length > MAX_CV_BYTES) throw schedule.failure(413, 'SCHEDULE_AI_FILE_SIZE', 'El archivo supera 5 MiB.');
    const view = await own(req);
    const assertSession = async () => {
      const user = await db.user.findUnique({ where: { id: req.user.userId }, select: { authVersion: true, role: true } });
      if (!user || user.role !== req.user.role || user.authVersion !== req.user.authVersion) {
        throw schedule.failure(401, 'SCHEDULE_AI_SESSION_REVOKED', 'La sesión cambió durante el análisis. Inicia sesión nuevamente.');
      }
    };
    const blocks = await service.analyze(`${req.user.userId}:${req.user.authVersion}`, req.file, view, assertSession);
    await assertSession();
    return { revision: view.revision, blocks, ticket: ticket(req.user, view.revision), timeZone: view.timeZone };
  });
  const review = operation(async (req) => {
    bodyOnly(req.body, ['ticket']);
    const previous = readTicket(req.body.ticket, req.user);
    const view = await own(req);
    return { view, ticket: ticket(req.user, view.revision, previous.exp) };
  });
  const confirm = operation(async (req) => {
    bodyOnly(req.body, ['ticket', 'blocks']);
    const current = readTicket(req.body.ticket, req.user);
    const { blocks } = req.body;
    if (!Array.isArray(blocks) || !blocks.length || blocks.length > MAX_BLOCKS) throw schedule.invalid(`Confirma de 1 a ${MAX_BLOCKS} bloques.`);
    for (const block of blocks) {
      if (!block || typeof block !== 'object' || Array.isArray(block) ||
          Object.keys(block).some((field) => !['day', 'start', 'end', 'title', 'enrollmentId', 'period'].includes(field))) {
        throw schedule.invalid('Un bloque confirmado contiene campos inválidos.');
      }
    }
    const { view } = await schedule.mutate(db, req.user.userId, current.revision, 'SCHEDULE_IMPORT_CONFIRMED',
      (tx, options) => schedule.appendClasses(tx, options, req.user.userId, blocks.map((block) => ({ ...block, active: true }))));
    return view;
  });
  return { status, analyze: [available, limiter, upload, analyze], review, confirm };
}

module.exports = { ...createScheduleExtractionController(), createScheduleExtractionController };
