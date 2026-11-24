'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const makePdf = require('./corePdfFixture');
const intents = new Map();
const db = {
  fileUploadIntent: {
    create: async ({ data }) => { intents.set(data.id, { ...data }); return data; },
    update: async ({ where, data }) => Object.assign(intents.get(where.id), data),
    findUnique: async ({ where }) => [...intents.values()].find((v) => v.id === where.id || v.storageKey === where.storageKey) || null,
    updateMany: async ({ where, data }) => { let count = 0; for (const value of intents.values()) if ((!where.id || value.id === where.id) && (!where.storageKey || value.storageKey === where.storageKey) && (!where.state || value.state === where.state)) { Object.assign(value, data); count++; } return { count }; },
  },
  cvDocument: { create: async () => { throw new Error('INSERT failed'); }, count: async () => 0 },
  studentProfile: { count: async () => 0 }, application: { count: async () => 0 },
};
db.$transaction = async (run) => run(db);
db.$queryRaw = async (strings, key) => [...intents.values()].filter((value) => value.storageKey === key);
const prismaPath = require.resolve('../src/config/prisma');
require.cache[prismaPath] = { id: prismaPath, filename: prismaPath, loaded: true, exports: db };
const storage = require('../src/utils/cvStorage');
async function directory(t) {
  const value = await fs.mkdtemp(path.join(os.tmpdir(), 'uam-storage-')); process.env.CV_LOCAL_DIR = value;
  t.after(() => fs.rm(value, { recursive: true, force: true })); return value;
}

test('fallo INSERT fuera de tx limpia el archivo y conserva diario CLEANED', async (t) => {
  const folder = await directory(t); intents.clear();
  await assert.rejects(storage.createImmutableCvDocument(null, { userId: 'owner', buffer: makePdf() }), /INSERT failed/);
  assert.deepEqual(await fs.readdir(folder), []);
  assert.equal([...intents.values()][0].state, 'CLEANED');
});
test('fallo INSERT transaccional comunica clave y espera rollback para limpiar', async (t) => {
  const folder = await directory(t); intents.clear(); let known;
  await assert.rejects(storage.createImmutableCvDocument(db, { userId: 'owner', buffer: makePdf(), onStorageKey: (key) => { known = key; } }), (error) => error.storageKey === known);
  assert.equal((await fs.readdir(folder)).length, 1);
  assert.equal([...intents.values()][0].storageKey, known);
  await storage.cleanupUnreferencedStorageKey(known);
  assert.deepEqual(await fs.readdir(folder), []);
});
test('consulta incierta de referencias jamás elimina el PDF', async (t) => {
  const folder = await directory(t); await fs.writeFile(path.join(folder, 'retained.pdf'), makePdf());
  db.cvDocument.count = async () => { throw new Error('database unavailable'); };
  await assert.rejects(storage.cleanupUnreferencedStorageKey('local_cv:retained.pdf'), /database unavailable/);
  assert.equal((await fs.readdir(folder)).length, 1);
  db.cvDocument.count = async () => 0;
});
test('documento histórico referenciado impide borrar el archivo', async (t) => {
  const folder = await directory(t); await fs.writeFile(path.join(folder, 'historical.pdf'), makePdf());
  db.cvDocument.count = async () => 1;
  assert.equal(await storage.cleanupUnreferencedStorageKey('local_cv:historical.pdf'), false);
  assert.equal((await fs.readdir(folder)).length, 1);
  db.cvDocument.count = async () => 0;
});
test('modo qpdf obligatorio falla cerrado cuando falta el validador', async () => {
  process.env.PDF_VALIDATION_MODE = 'qpdf'; process.env.QPDF_BINARY = 'uam-validator-that-does-not-exist';
  try { await assert.rejects(storage.validatePdfStructure(makePdf()), { code: 'PDF_VALIDATOR_UNAVAILABLE', statusCode: 503 }); }
  finally { delete process.env.PDF_VALIDATION_MODE; delete process.env.QPDF_BINARY; }
});

test('un resultado UNKNOWN conserva el archivo aunque la lectura no encuentre referencias', async (t) => {
  const folder = await directory(t); await fs.writeFile(path.join(folder, 'unknown.pdf'), makePdf());
  intents.set('unknown', { id: 'unknown', storageKey: 'local_cv:unknown.pdf', state: 'UNKNOWN' });
  assert.equal(await storage.cleanupUnreferencedStorageKey('local_cv:unknown.pdf'), false);
  assert.equal((await fs.readdir(folder)).length, 1);
});
test('Supabase incompleto falla cerrado y jamás escribe respaldo local', async (t) => {
  const folder = await directory(t);
  const before = { driver: process.env.CV_STORAGE_DRIVER, url: process.env.SUPABASE_URL, key: process.env.SUPABASE_SERVICE_ROLE_KEY };
  process.env.CV_STORAGE_DRIVER = 'supabase'; delete process.env.SUPABASE_URL; delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  try {
    await assert.rejects(storage.saveCvBuffer(makePdf(), 'must-not-fall-back'), { statusCode: 503, code: 'CV_STORAGE_UNAVAILABLE' });
    assert.deepEqual(await fs.readdir(folder), []);
  } finally {
    for (const [key, value] of [['CV_STORAGE_DRIVER', before.driver], ['SUPABASE_URL', before.url], ['SUPABASE_SERVICE_ROLE_KEY', before.key]]) {
      if (value === undefined) delete process.env[key]; else process.env[key] = value;
    }
  }
});

test('Supabase privado conserva MIME y bytes y rechaza un bucket público', async (t) => {
  const folder = await directory(t);
  const settings = {
    CV_STORAGE_DRIVER: 'supabase',
    SUPABASE_URL: 'https://storage.example.invalid',
    SUPABASE_SERVICE_ROLE_KEY: 'fixture-only',
    SUPABASE_CV_BUCKET: 'fixture-private',
  };
  const previous = Object.fromEntries(Object.keys(settings).map((name) => [name, process.env[name]]));
  Object.assign(process.env, settings);
  t.after(() => {
    for (const [name, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[name]; else process.env[name] = value;
    }
  });
  const [name, mimeType, bytes] = (await require('./cvFormatFixtures').makeCvFixtures())[1];
  let isPublic = true;
  let object;
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    assert.equal(init.redirect, 'error');
    assert.equal(init.headers.Authorization, 'Bearer fixture-only');
    if (url.endsWith('/bucket/fixture-private')) return Response.json({ public: isPublic });
    if (init.method === 'POST') {
      assert.equal(init.headers['Content-Type'], mimeType);
      assert.equal(init.headers['x-upsert'], 'false');
      object = { name: url.split('/').at(-1), bytes: Buffer.from(init.body) };
      return new Response('', { status: 201 });
    }
    assert.ok(url.endsWith(`/object/authenticated/fixture-private/${object.name}`));
    return new Response(object.bytes);
  });
  await assert.rejects(storage.saveCvBuffer(bytes, null, name), { code: 'CV_STORAGE_UNAVAILABLE' });
  assert.equal(object, undefined);
  isPublic = false;
  const key = await storage.saveCvBuffer(bytes, null, name);
  assert.match(key, /^supabase_cv:[0-9a-f-]+\.docx$/);
  assert.deepEqual(await fs.readdir(folder), []);
  const headers = {};
  const result = await storage.sendCvReference({
    setHeader(key, value) { headers[key] = value; },
    send(value) { return value; },
  }, key, { originalName: name, mimeType, byteSize: bytes.length });
  assert.equal(headers['Content-Type'], mimeType);
  assert.equal(headers['Content-Disposition'], `attachment; filename="${name}"`);
  assert.deepEqual(result, bytes);
});

test('producción exige qpdf aunque la variable pida modo auto', async () => {
  const before = { env: process.env.NODE_ENV, mode: process.env.PDF_VALIDATION_MODE, binary: process.env.QPDF_BINARY };
  process.env.NODE_ENV = 'production'; process.env.PDF_VALIDATION_MODE = 'auto'; process.env.QPDF_BINARY = 'uam-validator-that-does-not-exist';
  try { await assert.rejects(storage.validatePdfStructure(makePdf()), { code: 'PDF_VALIDATOR_UNAVAILABLE', statusCode: 503 }); }
  finally {
    for (const [key, value] of [['NODE_ENV', before.env], ['PDF_VALIDATION_MODE', before.mode], ['QPDF_BINARY', before.binary]]) {
      if (value === undefined) delete process.env[key]; else process.env[key] = value;
    }
  }
});
