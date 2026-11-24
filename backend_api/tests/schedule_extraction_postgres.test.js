'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const path = require('node:path');
const fs = require('node:fs/promises');
const { randomUUID, randomInt } = require('node:crypto');
const { row, scheduleImage, mockProvider } = require('./scheduleAiFixture');

test('T13 HTTP PostgreSQL 18 con proveedor simulado y confirmación atómica', { skip: !process.env.T13_DATABASE_URL, timeout: 60000 }, async (t) => {
  const database = new URL(process.env.T13_DATABASE_URL);
  assert.equal(database.hostname, '127.0.0.1');
  assert.equal(database.protocol, 'postgresql:');
  assert.equal(database.username, 't13_owner');
  assert.match(database.pathname, /^\/uam_t13_[a-f0-9]{8}$/);
  assert.ok(database.port && database.port !== '5432');
  const root = await fs.mkdtemp(path.join(require('node:os').tmpdir(), 'uam-t13-fixture-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  Object.assign(process.env, require('../scripts/test-privacy-env.cjs'), {
    NODE_ENV: 'test', DATABASE_URL: database.href, DOTENV_CONFIG_PATH: path.join(root, 'unused'),
    JWT_SECRET: 't13-local-synthetic-signing-key-only', CV_STORAGE_DRIVER: 'local', CV_LOCAL_DIR: path.join(root, 'files'),
    INSTITUTIONAL_ROSTER_DIR: path.join(root, 'roster'), ACADEMIC_ENROLLMENTS_ENABLED: 'true',
    MAIL_MODE: 'disabled', PUSH_ENABLED: 'false', AI_EXTERNAL_ENABLED: 'false', ACADEMIC_SCHEDULE_AI_ENABLED: 'false',
  });
  const db = require('../src/config/prisma');
  t.after(() => db.$disconnect());
  const [dbInfo] = await db.$queryRaw`SELECT current_database() db, current_setting('server_version_num')::int version,
     (SELECT count(*)::int FROM "_prisma_migrations" WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL) migrations`;
  assert.deepEqual(dbInfo, { db: database.pathname.slice(1), version: dbInfo.version, migrations: dbInfo.migrations });
  assert.equal(Math.floor(dbInfo.version / 10000), 18);
  assert.ok(dbInfo.migrations >= 32);
  const routes = require('../src/controllers/scheduleExtractionController');
  const fixture = mockProvider([
    row({ program: 'QA-T13-A' }),
    row({ day: 'Martes', start: '9:00 AM', end: '10:00 AM', title: 'Actividad por confirmar' }),
  ]);
  let enabled = false;
  let onProvider;
  const adapter = {
    status: () => enabled ? fixture.status() : { enabled: false, reason: 'DISABLED', provider: 'Simulador de pruebas' },
    async extract(images) {
      if (onProvider) await onProvider();
      return fixture.extract(images);
    },
  };
  Object.assign(routes, routes.createScheduleExtractionController({ db, provider: adapter }));
  const http = require('../src/index');
  const server = await new Promise((resolve) => {
    const listener = http.listen(0, '127.0.0.1', () => resolve(listener));
  });
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}/api/profile/student/schedule`;
  const suffix = randomUUID();
  const admin = await db.user.create({ data: { role: 'ADMIN', email: `admin-${suffix}@example.invalid`, passwordHash: 'fixture' } });
  const company = await db.user.create({ data: {
    role: 'COMPANY', email: `company-${suffix}@example.invalid`, passwordHash: 'fixture',
    companyProfile: { create: { companyName: 'Empresa de pruebas', nif: suffix, contactName: 'Prueba', sector: 'Tecnología', phone: '00000000', location: 'Managua', approvalStatus: 'APPROVED' } },
  } });
  async function student(name) {
    return db.user.create({ data: {
      role: 'STUDENT', email: `${name}-${suffix}@uamv.edu.ni`, passwordHash: 'fixture',
      verifiedAt: new Date(), emailVerifiedAt: new Date(),
      studentProfile: { create: { cif: `0${String(randomInt(10_00000)).padStart(7, '0')}`, firstName: 'Persona', lastName: 'Sintética', major: 'Carrera sintética' } },
    }, include: { studentProfile: true } });
  }
  const owner = await student('t13-multi');
  const legacy = await student('t13-legacy');
  const book = new (require('exceljs').Workbook)();
  book.addWorksheet('Padron').addRows([
    ['cif', 'academicStatus', 'firstName', 'lastName', 'email', 'major', 'active', 'graduationYear', 'gender', 'faculty'],
    [owner.studentProfile.cif, 'STUDENT', 'Persona', 'Sintética', owner.email, 'Carrera sintética', true, 2028, 'Femenino', 'QA'],
  ]);
  book.addWorksheet('Matriculas').addRows([
    ['cif', 'programCode', 'programName', 'academicStatus'],
    [owner.studentProfile.cif, 'QA-T13-A', 'Carrera sintética A', 'ACTIVE'],
    [owner.studentProfile.cif, 'QA-T13-B', 'Carrera sintética B', 'ACTIVE'],
  ]);
  await require('../src/services/institutionalRosterSource').activateRoster({
    buffer: Buffer.from(await book.xlsx.writeBuffer()), actorUserId: admin.id, filename: 't13-qa.xlsx',
  });
  const { fixtureAccess } = require('./fixtures/accessSession.cjs');
  const signing = (user) => fixtureAccess(db, user);
  const sessions = { owner: await signing(owner), legacy: await signing(legacy), admin: await signing(admin), company: await signing(company) };
  async function call(route = '', { method = 'GET', actor = 'owner', body, revision } = {}) {
    return fetch(base + route, { method, headers: {
      ...(actor && { Authorization: `Bearer ${sessions[actor]}` }),
      ...(body && !(body instanceof FormData) && { 'Content-Type': 'application/json' }),
      ...(revision != null && { 'X-Schedule-Revision': String(revision) }),
    }, body: body instanceof FormData ? body : body == null ? undefined : JSON.stringify(body) });
  }
  async function result(response, status) {
    const body = await response.json();
    assert.equal(response.status, status, JSON.stringify(body));
    assert.doesNotMatch(JSON.stringify(body), /supabase_cv:|local_cv:|fixture-secret|storageKey/);
    return body.data ?? body;
  }
  const image = await scheduleImage();
  function form({ consent = 'true', scheduleOnly = 'true', reference, filename = 'tabla.png' } = {}) {
    const data = new FormData();
    if (reference) data.set('documentId', reference);
    else data.set('file', new Blob([image]), filename);
    data.set('consent', consent);
    data.set('consentVersion', 'schedule-extraction-v1');
    data.set('scheduleOnly', scheduleOnly);
    return data;
  }
  const analyze = (body, actor = 'owner') => call('/import/analyze', { method: 'POST', body, actor });
  const confirm = (ticket, blocks, actor = 'owner') => call('/import/confirm', { method: 'POST', body: { ticket, blocks }, actor });
  let proposal;
  let newer;
  let enrollments;
  const work = { declared: true, shared: false, intervals: [{ day: 2, start: '09:00', end: '11:00' }] };
  await t.test('desactivación, consentimiento, titularidad, deduplicación y análisis sin escritura', async () => {
    assert.equal((await result(await call('/import'), 200)).enabled, false);
    await result(await analyze(form()), 503);
    const configured = await result(await call(''), 200);
    enrollments = configured.enrollments;
    assert.equal(enrollments.length, 2);
    await result(await call('/availability', { method: 'PUT', body: work, revision: 0 }), 200);
    enabled = true;
    await result(await analyze(form({ consent: 'false' })), 400);
    await result(await analyze(form({ reference: randomUUID() })), 400);
    await result(await analyze(form(), 'company'), 403);
    await result(await analyze(form(), 'admin'), 403);
    await result(await analyze(form(), null), 401);
    [proposal] = await Promise.all([analyze(form()).then((res) => result(res, 200)), analyze(form()).then((res) => result(res, 200))]);
    assert.equal(fixture.calls, 1);
    assert.equal(proposal.blocks[0].enrollmentId, enrollments[0].id);
    assert.equal(proposal.blocks[1].enrollmentId, null);
    assert.ok(proposal.blocks[1].warnings.some((warning) => warning.includes('disponibilidad laboral')));
    const after = await result(await call(''), 200);
    assert.deepEqual([after.revision, after.classes.length], [1, 0]);
    await result(await call('/import/review', { method: 'POST', actor: 'legacy', body: { ticket: proposal.ticket } }), 404);
  });
  const imported = (day, start, end, index, title = 'Corregida por participante') => ({
    day, start, end, title, enrollmentId: enrollments[index].id, period: null,
  });
  await t.test('edición de T12 invalida la revisión, lote con conflictos revierte y guardado conserva otros datos', async () => {
    await result(await call('/classes', { method: 'POST', revision: 1, body: { ...imported(5, '16:00', '17:00', 0), active: true } }), 200);
    await result(await confirm(proposal.ticket, [imported(1, '08:00', '09:30', 0)]), 409);
    newer = await result(await call('/import/review', { method: 'POST', body: { ticket: proposal.ticket } }), 200);
    assert.equal(newer.view.revision, 2);
    const first = imported(1, '08:00', '09:30', 0);
    await result(await confirm(newer.ticket, [first, imported(1, '08:45', '10:00', 1)]), 409);
    await result(await confirm(newer.ticket, [first, imported(2, '09:30', '10:00', 1)]), 409);
    await result(await confirm(newer.ticket, [first, imported(1, '09:00', '08:00', 1)]), 400);
    const rollback = await result(await call(''), 200);
    assert.deepEqual([rollback.revision, rollback.classes.length], [2, 1]);
    const saved = await result(await confirm(newer.ticket, [first, imported(1, '09:30', '10:00', 1)]), 200);
    assert.equal(saved.classes.length, 3);
    assert.equal(saved.revision, 3);
    assert.equal(saved.classes[0].title, first.title);
    assert.deepEqual(saved.availability.intervals.map(({ day, start, end }) => ({ day, start, end })), work.intervals);
    await result(await confirm(newer.ticket, [first]), 409);
    assert.equal(await db.academicScheduleDocument.count({ where: { userId: owner.id } }), 0);
    assert.equal(await db.cvDocument.count({ where: { userId: owner.id } }), 0);
    const [audit] = await db.activityLog.findMany({ where: { userId: owner.id, actionType: 'SCHEDULE_IMPORT_CONFIRMED' } });
    assert.equal(audit.details, null);
  });
  await t.test('cuenta histórica y revocación de sesión en mitad del análisis', async () => {
    const legacyProposal = await result(await analyze(form(), 'legacy'), 200);
    assert.equal(legacyProposal.blocks[0].enrollmentId, null);
    await result(await confirm(legacyProposal.ticket, [{ day: 1, start: '08:00', end: '09:30', enrollmentId: null }], 'legacy'), 200);
    let enter;
    let release;
    const started = new Promise((resolve) => { enter = resolve; });
    const gate = new Promise((resolve) => { release = resolve; });
    onProvider = () => { enter(); return gate; };
    const fresh = new FormData();
    fresh.set('file', new Blob([await scheduleImage('jpeg')]), 'jornada.jpg');
    fresh.set('consent', 'true');
    fresh.set('consentVersion', 'schedule-extraction-v1');
    fresh.set('scheduleOnly', 'true');
    const pending = analyze(fresh, 'legacy');
    await started;
    await db.user.update({ where: { id: legacy.id }, data: { authVersion: { increment: 1 } } });
    release();
    const revoked = await result(await pending, 401);
    assert.equal(revoked.code, 'SCHEDULE_AI_SESSION_REVOKED');
    await result(await call('/import', { actor: 'legacy' }), 401);
  });
});
