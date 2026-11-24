'use strict';

const assert = require('node:assert/strict');
const { once } = require('node:events');
const test = require('node:test');
const ExcelJS = require('exceljs');
const { fixtureAccess } = require('./fixtures/accessSession.cjs');

const runDatabase = process.env.RUN_T05_DATABASE_TESTS === '1';
const url = new URL(runDatabase ? process.env.T05_TEST_DATABASE_URL : 'postgresql://unused:unused@127.0.0.1:1/t05_unit');
if (runDatabase) {
  assert.equal(url.hostname, '127.0.0.1');
  assert.equal(url.username, 't05_owner');
  assert.match(url.pathname, /^\/uam_t05_[a-f0-9]{8}$/);
  assert.ok(url.port && url.port !== '5432');
}
process.env.DATABASE_URL = url.href;
process.env.NODE_ENV = 'test';
const db = require('../src/config/prisma');
const { getAcademicEnrollments } = require('../src/controllers/academicEnrollmentsController');

test('T05 desactivada se detiene antes de resolver la identidad o consultar tablas', async () => {
  delete process.env.ACADEMIC_ENROLLMENTS_ENABLED;
  const request = { get user() { assert.fail('Resolución de identidad inesperada'); } };
  const response = {
    status(code) { this.code = code; return this; },
    json(data) { return data; },
  };
  assert.equal((await getAcademicEnrollments(request, response)).code, 'ACADEMIC_ENROLLMENTS_DISABLED');
  assert.equal(response.code, 404);
});

async function roster(majorName) {
  const workbook = new ExcelJS.Workbook();
  workbook.addWorksheet('Padron').addRows([
    ['cif', 'academicStatus', 'fullName', 'email', 'major', 'active', 'graduationYear', 'gender', 'faculty'],
    ['00000001', 'STUDENT', 'Estudiante de prueba', 'one@example.invalid', 'Carrera histórica', true],
    ['00112233', 'ALUMNI', 'Egresado de prueba', 'two@example.invalid', 'Otra carrera histórica', true],
    ['00000003', 'STUDENT', 'Perfil pendiente', 'pending@example.invalid', 'Pendiente', true],
    ['00000005', 'STUDENT', 'Correo en disputa', 'different@example.invalid', 'Carrera histórica', true],
  ]);
  workbook.addWorksheet('Matriculas').addRows([
    ['cif', 'programCode', 'programName', 'academicStatus'],
    ['00000001', 'TEST-A', majorName, 'ACTIVE'],
    ['00112233', 'TEST-A', majorName, 'ALUMNI'],
    ['00112233', 'TEST-B', 'Carrera B', 'ACTIVE'],
    ['00000005', 'TEST-A', majorName, 'ACTIVE'],
  ]);
  return Buffer.from(await workbook.xlsx.writeBuffer());
}

test('T05 conserva perfil y devuelve solo matrículas conciliadas de la sesión', { skip: !runDatabase }, async (t) => {
  assert.ok(process.env.T05_TEST_ROSTER_DIR);
  Object.assign(process.env, require('../scripts/test-privacy-env.cjs'), {
    JWT_SECRET: 't05-synthetic-only-signing-key',
    OTP_SECRET: 't05-synthetic-only-otp-key',
    INSTITUTIONAL_ROSTER_DIR: process.env.T05_TEST_ROSTER_DIR,
    MAIL_MODE: 'disabled',
    AI_EXTERNAL_ENABLED: 'false',
  });
  t.after(() => db.$disconnect());
  const [identity] = await db.$queryRaw`
    SELECT current_database() AS database, current_user AS role, rolsuper AS superuser
      FROM pg_roles WHERE rolname = current_user`;
  assert.deepEqual(identity, { database: url.pathname.slice(1), role: 't05_owner', superuser: false });
  const source = require('../src/services/institutionalRosterSource');
  const admin = await db.user.create({ data: { role: 'ADMIN', email: 'admin@example.invalid', passwordHash: 'synthetic' } });
  async function participant(email, cif, major, role = 'STUDENT') {
    return db.user.create({ data: {
      role, email, passwordHash: 'synthetic', verifiedAt: new Date(), emailVerifiedAt: new Date(),
      studentProfile: { create: { cif, firstName: 'Nombre', lastName: 'Sintético', major } },
    } });
  }
  const one = await participant('one@example.invalid', '00000001', 'Carrera histórica');
  const two = await participant('two@example.invalid', '00112233', 'Otra carrera histórica', 'ALUMNI');
  const pending = await participant('pending@example.invalid', '00000003', 'Pendiente');
  const empty = await participant('empty@example.invalid', '00000004', '');
  const conflict = await participant('conflict@example.invalid', '00000005', 'Carrera histórica');
  const company = await db.user.create({ data: {
    email: 'company@example.invalid', passwordHash: 'synthetic', role: 'COMPANY',
    companyProfile: { create: {
      companyName: 'Prueba', contactName: 'Prueba', nif: 'T05', sector: 'Prueba',
      phone: '00000000', location: 'Prueba', approvalStatus: 'APPROVED',
    } },
  } });
  const first = await source.activateRoster({ buffer: await roster('Carrera A'), actorUserId: admin.id });
  const linked = await db.institutionalRecord.findUnique({ where: { cif: '00000001' } });
  await db.studentProfile.update({ where: { userId: one.id }, data: { institutionalRecordId: linked.id } });
  const server = require('../src/index').listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(async () => {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  });
  const base = `http://127.0.0.1:${server.address().port}/api/profile/student`;
  async function get(suffix, user, status = 200) {
    const headers = user ? { Authorization: 'Bearer ' + await fixtureAccess(db, user) } : {};
    const result = await fetch(base + suffix, { headers });
    assert.equal(result.status, status);
    return (await result.json()).data;
  }
  const endpoint = '/academic-enrollments';

  const originalProfile = await get('', two);
  assert.equal(originalProfile.academicEnrollmentsEnabled, undefined);
  assert.equal(originalProfile.cif, '00112233');
  assert.equal(originalProfile.major, 'Otra carrera histórica');
  await get(endpoint, two, 404);

  process.env.ACADEMIC_ENROLLMENTS_ENABLED = 'true';
  t.after(() => delete process.env.ACADEMIC_ENROLLMENTS_ENABLED);
  assert.deepEqual(await get('', two), { ...originalProfile, academicEnrollmentsEnabled: true });
  await get(endpoint, null, 401);
  await get(endpoint, company, 403);
  await get(endpoint, admin, 403);

  const single = await get(endpoint, one);
  assert.equal(single.status, 'VERIFIED');
  assert.equal(single.enrollments.length, 1);
  const multiple = await get(endpoint + '?userId=' + one.id, two);
  assert.equal(multiple.status, 'VERIFIED');
  assert.deepEqual(multiple.enrollments.map(({ programCode, academicStatus }) => [programCode, academicStatus]),
    [['TEST-A', 'ALUMNI'], ['TEST-B', 'ACTIVE']]);
  assert.notEqual(multiple.enrollments[0].id, single.enrollments[0].id);
  assert.equal(multiple.enrollments[0].verification.rosterVersionId, first.sourceVersionId);
  assert.equal('institutionalRecordId' in multiple.enrollments[0], false);
  assert.equal('sourceRow' in multiple.enrollments[0], false);

  for (const user of [pending, conflict]) {
    assert.deepEqual(await get(endpoint, user), { status: 'PENDING_RECONCILIATION', enrollments: [] });
  }
  assert.deepEqual(await get(endpoint, empty), { status: 'EMPTY', enrollments: [] });
  const second = await source.activateRoster({ buffer: await roster('Carrera A actualizada'), actorUserId: admin.id });
  const refreshed = await get(endpoint, two);
  assert.equal(refreshed.enrollments[0].programName, 'Carrera A actualizada');
  assert.equal(refreshed.enrollments[0].id, multiple.enrollments[0].id);
  assert.equal(refreshed.enrollments[0].verification.rosterVersionId, second.sourceVersionId);
  assert.equal((await db.user.findUnique({ where: { id: two.id } })).role, 'ALUMNI');
  assert.equal(await db.application.count(), 0);
});
