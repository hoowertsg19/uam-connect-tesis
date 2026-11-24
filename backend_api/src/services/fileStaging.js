'use strict';

const { createHmac, randomUUID } = require('node:crypto');
const jwt = require('jsonwebtoken');
const { documentStore, limit } = require('./r2Documents');

const audience = 'uam-r2-file-staging';
const prefix = 'r2_stage:';
const participant = ['STUDENT', 'ALUMNI'];
const routes = [
  { path: /^\/api\/profile\/student\/cv$/, methods: ['POST', 'PATCH'], roles: participant, field: 'cv' },
  { path: /^\/api\/profile\/student\/schedule\/document$/, methods: ['PUT'], roles: participant, field: 'file' },
  { path: /^\/api\/profile\/student\/schedule\/import\/analyze$/, methods: ['POST'], roles: participant, field: 'file' },
  { path: /^\/api\/participants\/jobs\/[\w-]{1,128}\/apply$/, methods: ['POST'], roles: participant, field: 'cv' },
  { path: /^\/api\/participants\/applications\/[\w-]{1,128}\/cv$/, methods: ['PATCH'], roles: participant, field: 'cv' },
  { path: /^\/api\/applications$/, methods: ['POST'], roles: participant, field: 'cvFile' },
  { path: /^\/api\/admin\/institutional-records\/import$/, methods: ['POST'], roles: ['ADMIN'], field: 'file' },
];

const fail = (statusCode, code, message) => Object.assign(new Error(message), { statusCode, code });
const invalid = () => fail(400, 'INVALID_FILE_STAGE', 'Los datos de la carga no son válidos.');
const notAvailable = () => fail(404, 'FILE_STAGE_UNAVAILABLE', 'La carga venció o no está disponible en esta sesión.');
const stageKey = (id) => 'quarantine/' + id;
const enabled = () => process.env.CV_STORAGE_DRIVER === 'r2';
const key = () => createHmac('sha256', process.env.JWT_SECRET).update(audience).digest();
const uuid = /^[0-9a-f-]{36}$/;

function createStageService({ db, store = documentStore } = {}) {
  const client = () => db || require('../config/prisma');
  async function issue(user, input) {
    if (!enabled()) throw notAvailable();
    const { path, method, field, name, size, mime } = input || {};
    const route = typeof path === 'string' && routes.find(item => item.path.test(path) && item.methods.includes(method));
    if (!route || field !== route.field || typeof name !== 'string' || !name.trim() || name.length > 180
        || /[/\\\x00-\x1f\x7f]/.test(name) || !Number.isSafeInteger(size) || size < 1 || size > limit
        || typeof mime !== 'string' || mime.length > 100 || !/^[a-z0-9+./-]*$/i.test(mime)) throw invalid();
    if (!user?.userId || !route.roles.includes(user.role)) throw notAvailable();
    const id = randomUUID();
    const signed = await store.uploadUrl(stageKey(id), size);
    await client().fileUploadIntent.create({ data: { id, userId: user.userId, storageKey: prefix + id, state: 'PENDING' } });
    const ticket = jwt.sign({ id, path, method, field, name, size, mime, authVersion: user.authVersion }, key(), {
      algorithm: 'HS256', audience, subject: user.userId, expiresIn: 180,
    });
    return { ...signed, ticket };
  }

  async function consume(req, field) {
    if (!Object.hasOwn(req.body ?? {}, '__uamFile')) return false;
    if (!enabled() || !req.user?.userId || typeof req.body.__uamFile !== 'string' || req.body.__uamFile.length > 2048) {
      throw notAvailable();
    }
    let item;
    try { item = jwt.verify(req.body.__uamFile, key(), { algorithms: ['HS256'], audience, subject: req.user.userId }); }
    catch { throw notAvailable(); }
    if (!uuid.test(item.id) || item.field !== field || item.method !== req.method ||
        item.path !== req.originalUrl.split('?')[0] || item.authVersion !== req.user.authVersion) throw notAvailable();
    const where = { id: item.id, userId: req.user.userId, storageKey: prefix + item.id, state: 'PENDING' };
    if (!await client().fileUploadIntent.findFirst({ where, select: { id: true } })) throw notAvailable();
    const buffer = await store.read(stageKey(item.id), item.size);
    const claimed = await client().fileUploadIntent.updateMany({ where, data: { state: 'CLEANUP_PENDING' } });
    if (claimed.count !== 1) throw notAvailable();
    delete req.body.__uamFile;
    req.file = { fieldname: field, originalname: item.name, mimetype: item.mime || 'application/octet-stream',
      buffer, size: buffer.length };
    return true;
  }
  return { issue, consume };
}
const stageService = createStageService();

function stagedOrMultipart(multipart, field) {
  return (req, res, next) => stageService.consume(req, field).then(
    (handled) => handled ? next() : multipart(req, res, next),
    next,
  );
}

module.exports = { createStageService, stageService, stagedOrMultipart, stageKey, prefix, enabled };
