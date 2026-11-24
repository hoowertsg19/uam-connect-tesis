'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs/promises');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { spawnSync } = require('node:child_process');

test('T12 intervalos normalizados, adyacencia y validación', () => {
  const result = spawnSync(process.execPath, ['-e', `
    const assert = require('node:assert/strict');
    const p = require.resolve('./src/config/prisma');
    require.cache[p] = { id: p, filename: p, loaded: true, exports: {} };
    const { interval, overlaps } = require('./src/services/participantSchedule');
    const hours = (day, start, end) => interval({day, start, end});
    assert.deepEqual(hours(1, '00:00', '23:59'), {day:1,startMinute:0,endMinute:1439});
    assert.equal(overlaps(hours(1, '08:00','09:00'),hours(1,'09:00','10:00')), false);
    assert.equal(overlaps(hours(7, '08:00','09:01'),hours(7,'09:00','10:00')), true);
    assert.equal(overlaps(hours(7, '08:00','09:01'),hours(6,'09:00','10:00')), false);
    for (const item of [[0,'08:00','09:00'],[8,'08:00','09:00'],[1,'08:00','08:00'],
      [1,'12:00','11:30'],[1,'23:00','24:00'],[1,'8:00','09:00'],[1,'12:99','15:00']])
      assert.throws(() => hours(...item), {statusCode:400});
  `], { cwd: path.join(__dirname, '..'), encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
});

test('T12 HTTP, PostgreSQL 18 y archivos locales privados', { timeout: 55000, skip: !process.env.T12_DATABASE_URL }, async (t) => {
  const url = new URL(process.env.T12_DATABASE_URL);
  assert.equal(url.protocol, 'postgresql:');
  assert.equal(url.hostname, '127.0.0.1');
  assert.equal(url.username, 't12_owner');
  assert.match(url.pathname, /^\/uam_t12_[0-9a-f]{8}$/);
  assert.ok(url.port && url.port !== '5432');
  const dir = await fs.mkdtemp(path.join(require('node:os').tmpdir(), 'uam-t12-'));
  const storage = path.join(dir, 'files');
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  Object.assign(process.env, require('../scripts/test-privacy-env.cjs'), {
    NODE_ENV: 'test', DATABASE_URL: url.href, CV_STORAGE_DRIVER: 'local', CV_LOCAL_DIR: storage,
    DOTENV_CONFIG_PATH: path.join(dir, 'unused'), JWT_SECRET: 't12-synthetic-signing-fixture-only',
    MAIL_MODE: 'disabled', AI_EXTERNAL_ENABLED: 'false', PUSH_ENABLED: 'false',
    ACADEMIC_ENROLLMENTS_ENABLED: 'true', INSTITUTIONAL_ROSTER_DIR: path.join(dir, 'rosters'),
  });
  const db = require('../src/config/prisma');
  t.after(() => db.$disconnect());
  const [database] = await db.$queryRaw`SELECT current_database() db, current_setting('server_version_num')::int version`;
  assert.equal(database.db, url.pathname.slice(1));
  assert.equal(Math.floor(database.version / 10000), 18);
  assert.ok(Number((await db.$queryRaw`SELECT count(*) AS total FROM "_prisma_migrations" WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL`)[0].total) >= 32);
  const app = require('../src/index');
  const server = await new Promise((resolve) => {
    const instance = app.listen(0, '127.0.0.1', () => resolve(instance));
  });
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}/api`;
  const own = '/profile/student/schedule';
  const run = randomUUID();
  const admin = await db.user.create({ data: { email: `admin-${run}@example.invalid`, passwordHash: 'fixture', role: 'ADMIN' } });
  async function student(number) {
    return db.user.create({ data: {
      role: 'STUDENT', email: `t12-${number}-${run}@uamv.edu.ni`, passwordHash: 'fixture',
      verifiedAt: new Date(), emailVerifiedAt: new Date(),
      studentProfile: { create: {
        cif: `0${Date.now().toString().slice(-6)}${number}`, firstName: 'Nombre', lastName: 'Sintético', major: 'Carrera sintética',
      } },
    }, include: { studentProfile: true } });
  }
  const [owner, other, legacy] = await Promise.all([student(1), student(2), student(3)]);
  const book = new (require('exceljs').Workbook)();
  const sheet = book.addWorksheet('Padron');
  sheet.addRow(['cif', 'academicStatus', 'firstName', 'lastName', 'email', 'major', 'active', 'graduationYear', 'gender', 'faculty']);
  for (const user of [owner, other]) {
    sheet.addRow([user.studentProfile.cif, 'STUDENT', 'Nombre', 'Sintético', user.email, 'Carrera sintética', true, 2028, 'Femenino', 'QA']);
  }
  book.addWorksheet('Matriculas').addRows([
    ['cif', 'programCode', 'programName', 'academicStatus'],
    [owner.studentProfile.cif, 'QA-T12-A', 'Carrera A', 'ACTIVE'],
    [owner.studentProfile.cif, 'QA-T12-B', 'Carrera B', 'ACTIVE'],
    [other.studentProfile.cif, 'QA-T12-C', 'Carrera C', 'ACTIVE'],
  ]);
  await require('../src/services/institutionalRosterSource').activateRoster({
    buffer: Buffer.from(await book.xlsx.writeBuffer()), actorUserId: admin.id, filename: 'fixture-t12.xlsx',
  });
  async function company(suffix) {
    return db.user.create({ data: {
      role: 'COMPANY', email: `${suffix}-${run}@example.invalid`, passwordHash: 'fixture',
      companyProfile: { create: { companyName: 'Empresa sintética', contactName: 'Prueba', nif: `${suffix}-${run}`, sector: 'Tecnología', phone: '00000000', location: 'Managua', approvalStatus: 'APPROVED' } },
    }, include: { companyProfile: true } });
  }
  const [employer, unrelatedCompany] = await Promise.all([company('qa-one'), company('qa-two')]);
  const job = await db.job.create({ data: { companyProfileId: employer.companyProfile.id, title: 'Vacante QA', description: 'Sintética' } });
  const application = await db.application.create({ data: { userId: owner.id, jobId: job.id } });
  const companyRoute = `/company/applications/${application.id}/availability`;
  const { fixtureAccess } = require('./fixtures/accessSession.cjs');
  const token = (user) => fixtureAccess(db, user);
  const ownerSession = token(owner);
  async function req(route = own, { method = 'GET', session = ownerSession, revision, body } = {}) {
    return fetch(base + route, { method, headers: {
      ...(session && { Authorization: `Bearer ${await session}` }),
      ...(revision != null && { 'X-Schedule-Revision': String(revision) }),
      ...(body && !(body instanceof FormData) && { 'Content-Type': 'application/json' }),
    }, body: body instanceof FormData ? body : body && JSON.stringify(body) });
  }
  async function check(response, status) {
    const content = await response.json();
    assert.equal(response.status, status, JSON.stringify(content));
    return content.data ?? content;
  }
  let state;
  let courses;
  const makeClass = (day, start, end, enrollmentId, title = 'Asignatura privada QA') =>
    ({ day, start, end, enrollmentId, title, active: true, period: null });
  const classes = (body, rev = state.revision) => req(`${own}/classes`, { method: 'POST', revision: rev, body });
  const available = (body) => req(`${own}/availability`, { method: 'PUT', revision: state.revision, body });
  await t.test('cuentas históricas y matrículas de una y dos carreras', async () => {
    const empty = await check(await req(own, { session: token(legacy) }), 200);
    assert.deepEqual([empty.revision, empty.classes, empty.availability.declared], [0, [], false]);
    assert.equal(await db.participantWeeklySchedule.count({ where: { userId: { in: [owner.id, other.id, legacy.id] } } }), 0);
    const legacySaved = await check(await req(`${own}/classes`, { method: 'POST', session: token(legacy), revision: 0,
      body: makeClass(7, '08:00', '09:00', null),
    }), 200);
    assert.equal(legacySaved.classes[0].enrollmentId, null);
    state = await check(await req(), 200);
    courses = state.enrollments;
    assert.equal(state.timeZone, 'America/Managua');
    assert.equal(courses.length, 2);
    const foreign = await check(await req(own, { session: token(other) }), 200);
    assert.equal(foreign.enrollments.length, 1);
    await check(await classes(makeClass(1, '08:00', '09:00', foreign.enrollments[0].id)), 404);
    await check(await classes(makeClass(1, '08:00', '09:00', null)), 400);
  });
  await t.test('conflictos multicarrera, adyacencia, edición, retirada y propiedad', async () => {
    state = await check(await classes(makeClass(1, '08:00', '09:00', courses[0].id)), 200);
    const first = state.classes[0];
    const overlap = await check(await classes(makeClass(1, '08:59', '10:00', courses[1].id)), 409);
    assert.equal(overlap.conflicts[0].id, first.id);
    await check(await classes(makeClass(1, '08:00', '09:00', courses[0].id)), 409);
    await check(await classes({ ...makeClass(1, '09:00', '10:00', courses[0].id), period: 'FALSO' }), 400);
    state = await check(await classes(makeClass(1, '09:00', '10:00', courses[1].id)), 200);
    const courseUrl = `${own}/classes/${first.id}`;
    await check(await req(courseUrl, { method: 'DELETE', session: token(other), revision: 0 }), 404);
    state = await check(await req(courseUrl, { method: 'PATCH', revision: state.revision,
      body: makeClass(1, '07:00', '09:00', courses[0].id, 'Nombre privado editado QA'),
    }), 200);
    assert.equal(state.classes[0].title, 'Nombre privado editado QA');
    state = await check(await req(courseUrl, { method: 'DELETE', revision: state.revision }), 200);
    assert.equal(state.classes.length, 1);
    const previous = state.revision;
    const results = await Promise.all([classes(makeClass(2, '08:00', '09:00', courses[0].id), previous), classes(makeClass(3, '08:00', '09:00', courses[1].id), previous)]);
    assert.deepEqual(results.map((response) => response.status).sort(), [200, 409]);
    state = await check(results.find((response) => response.ok), 200);
    assert.equal(state.revision, previous + 1);
  });
  await t.test('disponibilidad explícita y proyección empresarial sin datos académicos', async () => {
    assert.equal((await check(await req(companyRoute, { session: token(employer) }), 200)).availability, null);
    await check(await req(companyRoute, { session: token(unrelatedCompany) }), 404);
    await check(await req(own, { session: token(employer) }), 403);
    await check(await available({ declared: false, shared: true, intervals: [] }), 400);
    await check(await available({ declared: true, shared: false, intervals: [{ day: 1, start: '09:30', end: '11:00' }] }), 409);
    const slots = [{ day: 1, start: '10:00', end: '11:00' }, { day: 1, start: '12:00', end: '14:00' }, { day: 7, start: '15:00', end: '16:00' }];
    state = await check(await available({ declared: true, shared: true, intervals: slots }), 200);
    assert.deepEqual(await check(await req(companyRoute, { session: token(employer) }), 200), { timeZone: 'America/Managua', availability: slots });
    await check(await classes(makeClass(7, '15:00', '16:00', courses[1].id)), 409);
    const view = await check(await req(`${own}/availability`), 200);
    assert.equal(view.availability.intervals.length, 3);
    state = await check(await available({ declared: true, shared: true, intervals: [] }), 200);
    assert.deepEqual((await check(await req(companyRoute, { session: token(employer) }), 200)).availability, []);
    await db.application.update({ where: { id: application.id }, data: { status: 'WITHDRAWN', withdrawnAt: new Date() } });
    await check(await req(companyRoute, { session: token(employer) }), 404);
  });
  await t.test('PDF separado del CV, descarga privada, sustitución, rollback y retirada', async () => {
    const bytes = require('./corePdfFixture')();
    const form = (filename = 'Horario QA.pdf', content = bytes) => {
      const body = new FormData();
      body.set('file', new Blob([content]), filename);
      return body;
    };
    const upload = (body) => req(`${own}/document`, { method: 'PUT', revision: state.revision, body });
    const download = `${own}/document/download`;
    await check(await upload(form('Archivo.png')), 415);
    await check(await upload(form('Malo.pdf', Buffer.from('inválido'))), 400);
    await check(await upload(form('Grande.pdf', Buffer.alloc(5242881))), 413);
    state = await check(await upload(form()), 200);
    assert.equal(state.document.originalName, 'Horario QA.pdf');
    assert.equal(state.document.byteSize, bytes.length);
    assert.equal(state.document.storageKey, undefined);
    assert.equal(await db.cvDocument.count({ where: { userId: owner.id } }), 0);
    await check(await req(download, { session: token(other) }), 404);
    await check(await req(download, { session: token(employer) }), 403);
    await check(await req(download, { session: null }), 401);
    const response = await req(download);
    assert.equal(response.headers.get('Content-Type'), 'application/pdf');
    assert.equal(response.headers.get('Cache-Control'), 'private, no-store');
    assert.deepEqual(Buffer.from(await response.arrayBuffer()), bytes);
    const original = state.document.id;
    const invalidRoot = path.join(dir, 'not-a-folder');
    await fs.writeFile(invalidRoot, 'synthetic');
    process.env.CV_LOCAL_DIR = invalidRoot;
    try { await check(await upload(form('Fallido.pdf')), 503); }
    finally { process.env.CV_LOCAL_DIR = storage; }
    assert.equal((await check(await req(), 200)).document.id, original);
    state = await check(await upload(form('Reemplazo.pdf')), 200);
    assert.notEqual(state.document.id, original);
    assert.equal((await fs.readdir(storage)).length, 1);
    state = await check(await req(`${own}/document`, { method: 'DELETE', revision: state.revision }), 200);
    assert.equal(state.document, null);
    assert.deepEqual(await fs.readdir(storage), []);
    await check(await req(download), 404);
    await db.user.update({ where: { id: owner.id }, data: { authVersion: { increment: 1 } } });
    const revoked = await check(await req(), 401);
    assert.equal(revoked.code, 'SESSION_REVOKED');
    const log = await db.activityLog.findMany({ where: { userId: owner.id, entityName: 'ParticipantWeeklySchedule' } });
    assert.ok(log.length > 0 && log.every((row) => row.details === null && row.institutionalRecordId === null));
  });
});
