'use strict';

const assert = require('node:assert/strict');
const { once } = require('node:events');
const { readdir } = require('node:fs/promises');
const test = require('node:test');
const ExcelJS = require('exceljs');
const { prepareInstitutionalRoster: parse } = require('../src/services/institutionalRosterService');

const legacyHeaders = ['cif', 'academicStatus', 'fullName', 'email', 'major', 'active', 'graduationYear', 'gender', 'faculty'];
const legacyPerson = ['00112233', 'STUDENT', 'Nombre Sintético', 'person-t03@example.invalid', 'Carrera legada', true];
const uncodedPerson = ['00000002', 'ALUMNI', 'Otra Persona', 'other-t03@example.invalid', 'Carrera sin código', true];
const active = ['00112233', 'TEST-A', 'Carrera A', 'ACTIVE'];
const alumni = ['00112233', 'TEST-B', 'Carrera B', 'ALUMNI'];

async function workbook(people, enrollments) {
  const file = new ExcelJS.Workbook();
  file.addWorksheet('Padron').addRows([legacyHeaders, ...people]);
  if (enrollments) {
    file.addWorksheet('Matriculas').addRows([['cif', 'programCode', 'programName', 'academicStatus'], ...enrollments]);
  }
  return Buffer.from(await file.xlsx.writeBuffer());
}

test('T03 conserva identidad y proyección heredada con dos matrículas independientes', async () => {
  const parsed = await parse({ buffer: await workbook([legacyPerson], [alumni, active]) });
  assert.equal(parsed.records.length, 1);
  assert.equal(parsed.records[0].cif, '00112233');
  assert.equal(parsed.records[0].academicStatus, 'STUDENT');
  assert.equal(parsed.records[0].major, 'Carrera legada');
  assert.deepEqual(parsed.enrollments.map(({ programCode, academicStatus, sourceRow }) =>
    [programCode, academicStatus, sourceRow]),
  [['TEST-B', 'ALUMNI', 2], ['TEST-A', 'ACTIVE', 3]]);
});

test('T03 admite una sola matrícula y padrón previo sin códigos sin inferir estados ni carreras', async () => {
  const previous = await parse({ buffer: await workbook([legacyPerson]) });
  assert.deepEqual(previous.enrollments, []);
  const coded = await parse({ buffer: await workbook([legacyPerson, uncodedPerson], [active]) });
  assert.equal(coded.enrollments.length, 1);
  assert.deepEqual(coded.records[0], previous.records[0]);
});

test('T03 rechaza asociación repetida, contradicción de estado o nombre, valores desconocidos y CIF sin identidad', async () => {
  const cases = [
    [[active, active], /duplicada/],
    [[active, [...active.slice(0, 3), 'ALUMNI']], /contradictorias/],
    [[active, ['00000002', 'TEST-A', 'Otro nombre', 'ACTIVE']], /nombres contradictorios/],
    [[['00000003', ...active.slice(1)]], /fila de identidad/],
    [[[112233, ...active.slice(1)]], /texto/],
    [[[active[0], 90, ...active.slice(2)]], /texto/],
    [[['00112233', 'TEST-A', 'Carrera A', 'STUDENT']], /estado de matrícula/],
    [[['00112233', { formula: 'A1', result: 'TEST-A' }, 'Carrera A', 'ACTIVE']], /fórmulas/],
  ];
  for (const [rows, expected] of cases) {
    const buffer = await workbook([legacyPerson, uncodedPerson], rows);
    await assert.rejects(parse({ buffer }), (error) =>
      error.rejected.some(({ sheet, message }) => sheet === 'Matriculas' && expected.test(message)));
  }
});

test('T03 preserva identidad, historial, claves foráneas y endpoints en PostgreSQL desechable', {
  skip: process.env.RUN_T03_DATABASE_TESTS !== '1',
}, async (t) => {
  const url = new URL(process.env.T03_TEST_DATABASE_URL);
  assert.equal(url.hostname, '127.0.0.1');
  assert.equal(url.username, 't03_owner');
  assert.match(url.pathname, /^\/uam_t03_[a-f0-9]{8}$/);
  assert.ok(Number(url.port) > 5432);
  process.env.DATABASE_URL = url.href;
  const { Client } = require('pg');
  const client = new Client({ connectionString: url.href });
  await client.connect();
  t.after(() => client.end());
  const [{ database, superuser }] = (await client.query(
    'SELECT current_database() AS database, rolsuper AS superuser FROM pg_roles WHERE rolname = current_user',
  )).rows;
  assert.equal(database, url.pathname.slice(1));
  assert.equal(superuser, false);
  const [{ count }] = (await client.query(
    'SELECT count(*)::int AS count FROM "_prisma_migrations" WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL',
  )).rows;
  assert.ok(count >= 27);
  const [{ convalidated }] = (await client.query(
    `SELECT convalidated FROM pg_constraint WHERE conrelid = '"ActivityLog"'::regclass
       AND conname = 'ActivityLog_institutionalRecordId_fkey'`,
  )).rows;
  assert.equal(convalidated, true);
  const priorIdentity = 't03-identity';
  const prior = async () => (await client.query(
    `SELECT p.id, p.cif, p.major, p."userId", a."institutionalRecordId", i.major AS "legacyMajor"
       FROM "StudentProfile" p JOIN "InstitutionalRecord" i ON i.id = p."institutionalRecordId"
       JOIN "ActivityLog" a ON a."institutionalRecordId" = i.id
      WHERE p.id = 't03-profile' AND a.id = 't03-log'`,
  )).rows;
  const expectedPrior = [{
    id: 't03-profile', cif: '00112233', major: 'Carrera legada', userId: 't03-person',
    institutionalRecordId: priorIdentity, legacyMajor: 'Carrera legada',
  }];
  assert.deepEqual(await prior(), expectedPrior);
  assert.ok(process.env.T03_TEST_ROSTER_DIR, 'Se requiere una carpeta sintética dedicada al padrón');
  Object.assign(process.env, require('../scripts/test-privacy-env.cjs'), {
    NODE_ENV: 'test',
    MAIL_MODE: 'disabled',
    AI_EXTERNAL_ENABLED: 'false',
    JWT_SECRET: 't03-ephemeral-test-only-signing-key',
    OTP_SECRET: 't03-ephemeral-test-only-otp-key',
    INSTITUTIONAL_ROSTER_DIR: process.env.T03_TEST_ROSTER_DIR,
  });
  const db = require('../src/config/prisma');
  t.after(() => db.$disconnect());
  const app = require('../src/index');
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(async () => {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  });
  const token = require('jsonwebtoken').sign({ userId: 't03-admin', role: 'ADMIN' }, process.env.JWT_SECRET);
  const adminHeaders = { Authorization: 'Bearer ' + token };
  const api = `http://127.0.0.1:${server.address().port}/api`;

  async function upload(file, expectedStatus = 200) {
    const body = new FormData();
    body.append('file', new Blob([file]), 'padron.xlsx');
    const response = await fetch(api + '/admin/institutional-records/import', {
      method: 'POST', headers: adminHeaders, body,
    });
    const json = await response.json();
    assert.equal(response.status, expectedStatus, JSON.stringify(json));
    return json.data;
  }
  async function list(query = '') {
    const response = await fetch(api + '/admin/institutional-records' + query, { headers: adminHeaders });
    assert.equal(response.status, 200);
    return (await response.json()).data;
  }

  const original = await workbook([legacyPerson, uncodedPerson], [alumni, active]);
  const first = await upload(original);
  assert.equal(first.recordCount, 2);
  assert.equal(first.enrollmentCount, 2);
  assert.equal(first.pendingReconciliation, 1);
  assert.equal((await list()).records[0].career, 'Carrera legada');
  const legacyCheck = await fetch(api + '/auth/institutional-check', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ cif: '00112233' }),
  });
  assert.equal(legacyCheck.status, 200);
  assert.deepEqual((await legacyCheck.json()).data, {
    eligible: true, academicStatus: 'STUDENT', mayRequestAlumniReview: false,
  });
  const detailed = await list('?includeAcademic=true');
  assert.deepEqual(detailed.records[0].enrollments.map(({ academicStatus }) => academicStatus), ['ALUMNI', 'ACTIVE']);
  assert.equal(detailed.records[1].reconciliationRequired, true);
  assert.equal('enrollments' in (await list()).records[0], false);
  const repeat = await upload(original);
  assert.equal(repeat.sourceVersionId, first.sourceVersionId);
  assert.equal(await db.academicEnrollmentObservation.count(), 2);
  assert.equal(await db.academicEnrollment.count({ where: { institutionalRecordId: priorIdentity } }), 2);

  await upload(await workbook([legacyPerson], [active, active]), 400);
  assert.equal((await list()).source.id, first.sourceVersionId);
  const conflictingIdentity = [...legacyPerson];
  conflictingIdentity[3] = 'different-t03@example.invalid';
  const rejected = await upload(await workbook([conflictingIdentity], [active]), 400);
  assert.match(rejected.rejected[0].message, /Concilia la identidad/);
  assert.equal((await list()).source.id, first.sourceVersionId);
  assert.equal(await db.institutionalRosterVersion.count(), 1);
  assert.deepEqual(await readdir(process.env.T03_TEST_ROSTER_DIR), [first.sha256 + '.xlsx']);
  const changed = await upload(await workbook([legacyPerson], [[...active.slice(0, 3), 'GRADUATED']]));
  assert.notEqual(changed.sourceVersionId, first.sourceVersionId);
  assert.equal(await db.academicEnrollmentObservation.count(), 3);
  assert.equal(await db.academicEnrollment.count(), 2);
  assert.equal((await upload(original)).sourceVersionId, first.sourceVersionId);
  assert.equal((await list('?includeAcademic=true')).records[0].enrollments.length, 2);
  await upload(await workbook([legacyPerson, uncodedPerson],
    [active, [uncodedPerson[0], 'TEST-B', 'Carrera B', 'ALUMNI']]));
  const newIdentity = await db.institutionalRecord.findUnique({
    where: { cif: uncodedPerson[0] }, include: { academicEnrollments: true },
  });
  assert.equal(newIdentity.academicEnrollments.length, 1);
  assert.equal(await db.studentProfile.count(), 1);
  assert.deepEqual(await prior(), expectedPrior);
  await assert.rejects(client.query(
    `INSERT INTO "AcademicEnrollment" ("institutionalRecordId", "programCode") VALUES ('missing', 'TEST-A')`,
  ), { code: '23503' });
  await assert.rejects(client.query(
    `INSERT INTO "AcademicEnrollment" ("institutionalRecordId", "programCode") VALUES ('t03-identity', 'TEST-A')`,
  ), { code: '23505' });
  await assert.rejects(client.query(
    `UPDATE "ActivityLog" SET "institutionalRecordId" = 'missing' WHERE id = 't03-log'`,
  ), { code: '23503' });
});
