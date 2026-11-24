'use strict';

const assert = require('node:assert/strict');
const { once } = require('node:events');
const test = require('node:test');
const ExcelJS = require('exceljs');
const { fixtureAccess } = require('./fixtures/accessSession.cjs');
const { prepareInstitutionalRoster } = require('../src/services/institutionalRosterService');

const runDatabase = process.env.RUN_T06_DATABASE_TESTS === '1';
const scales = '{"TEST-X":{"min":"0","max":"100"},"TEST-Y":{"min":"0","max":"10"}}';
const fixtureRows = [
  ['00112233', 'TEST-A', 'Carrera A', 'ACTIVE', 0, 'TEST-X', 'TEST-PERIOD'],
  ['00112233', 'TEST-B', 'Carrera B', 'ALUMNI', '9.125', 'TEST-Y', 'TEST-PERIOD'],
  ['00112233', 'TEST-C', 'Carrera C', 'ACTIVE'],
  ['00000002', 'TEST-A', 'Carrera A', 'ACTIVE', '91.2468', 'TEST-X', 'TEST-PERIOD'],
];

async function roster(enrollments = fixtureRows) {
  const workbook = new ExcelJS.Workbook();
  workbook.addWorksheet('Padron').addRows([
    ['cif', 'academicStatus', 'fullName', 'email', 'major', 'active', 'graduationYear', 'gender', 'faculty'],
    ['00112233', 'STUDENT', 'Persona de prueba', 'one@example.invalid', 'Carrera histórica', true],
    ['00000002', 'STUDENT', 'Otra persona de prueba', 'two@example.invalid', 'Otra carrera', true],
  ]);
  workbook.addWorksheet('Matriculas').addRows([
    ['cif', 'programCode', 'programName', 'academicStatus', 'gradeValue', 'gradeScaleCode', 'gradeAcademicPeriod'],
    ...enrollments,
  ]);
  return Buffer.from(await workbook.xlsx.writeBuffer());
}

test('T06 conserva cero y ausencia y admite escalas distintas sin conversión', async () => {
  const { enrollments } = await prepareInstitutionalRoster({ buffer: await roster() });
  assert.deepEqual(enrollments.map(({ gradeValue, gradeScaleCode }) => [gradeValue, gradeScaleCode]),
    [['0', 'TEST-X'], ['9.125', 'TEST-Y'], [undefined, undefined], ['91.2468', 'TEST-X']]);
  const incomplete = await roster([['00112233', 'TEST-A', 'Carrera A', 'ACTIVE', '10']]);
  await assert.rejects(prepareInstitutionalRoster({ buffer: incomplete }), (error) =>
    error.rejected[0].sheet === 'Matriculas' && /escala/.test(error.rejected[0].message));
});

test('T06 PostgreSQL y HTTP preservan legado y autorizan solo el promedio vigente de la postulación', {
  skip: !runDatabase,
}, async (t) => {
  const url = new URL(process.env.T06_TEST_DATABASE_URL);
  assert.equal(url.hostname, '127.0.0.1');
  assert.equal(url.username, 't06_owner');
  assert.match(url.pathname, /^\/uam_t06_[a-f0-9]{8}$/);
  assert.ok(url.port && url.port !== '5432');
  assert.ok(process.env.T06_TEST_ROSTER_DIR);
  Object.assign(process.env, require('../scripts/test-privacy-env.cjs'), {
    DATABASE_URL: url.href, NODE_ENV: 'test', JWT_SECRET: 't06-synthetic-only-signing-key',
    OTP_SECRET: 't06-synthetic-only-otp-key', INSTITUTIONAL_ROSTER_DIR: process.env.T06_TEST_ROSTER_DIR,
    MAIL_MODE: 'disabled', AI_EXTERNAL_ENABLED: 'false', ACADEMIC_ENROLLMENTS_ENABLED: 'true',
    ACADEMIC_GRADES_ENABLED: 'false', ACADEMIC_GRADE_SCALES: '',
  });
  const db = require('../src/config/prisma');
  t.after(() => db.$disconnect());
  const [dbIdentity] = await db.$queryRaw`
    SELECT current_database() AS database, rolsuper FROM pg_roles WHERE rolname = current_user`;
  assert.deepEqual(dbIdentity, { database: url.pathname.slice(1), rolsuper: false });
  const [history] = await db.$queryRaw`SELECT count(*)::int AS total FROM "_prisma_migrations" WHERE finished_at IS NOT NULL`;
  assert.ok(history.total >= 28);
  const [fk] = await db.$queryRaw`
    SELECT convalidated FROM pg_constraint WHERE conrelid = '"ActivityLog"'::regclass
      AND conname = 'ActivityLog_institutionalRecordId_fkey'`;
  assert.equal(fk.convalidated, true);
  assert.equal((await db.activityLog.findUnique({ where: { id: 't06-audit' } })).institutionalRecordId, 't06-identity');
  const source = require('../src/services/institutionalRosterSource');
  const admin = await db.user.findUnique({ where: { id: 't06-history' } });
  const graded = await roster();
  const activate = (buffer) => source.activateRoster({ buffer, actorUserId: admin.id });
  const legacy = await activate(await roster(fixtureRows.map((row) => row.slice(0, 4))));
  await assert.rejects(activate(graded), /escala aprobada/);
  process.env.ACADEMIC_GRADES_ENABLED = 'true';
  await assert.rejects(activate(graded), /escala aprobada/);
  assert.equal((await source.readActive()).source.id, legacy.sourceVersionId);
  process.env.ACADEMIC_GRADE_SCALES = scales;
  const version = await activate(graded);
  assert.equal((await activate(graded)).sourceVersionId, version.sourceVersionId);
  assert.equal(await db.academicEnrollmentObservation.count(), 8);
  await assert.rejects(db.academicEnrollmentObservation.updateMany({
    where: { rosterVersionId: version.sourceVersionId, gradeValue: { not: null } },
    data: { gradeScaleCode: null },
  }));

  async function participant(email, cif, verifiedAt) {
    return db.user.create({ data: {
      email, passwordHash: 'fixture', role: 'STUDENT', verifiedAt, emailVerifiedAt: new Date(),
      studentProfile: { create: { cif, firstName: 'Persona', lastName: 'Sintética', major: 'Carrera histórica' } },
    } });
  }
  async function employer(email) {
    return db.user.create({
      data: {
        email, passwordHash: 'fixture', role: 'COMPANY',
        companyProfile: { create: {
          companyName: email, contactName: 'Persona', nif: email, sector: 'Prueba',
          phone: '00000000', location: 'Prueba', approvalStatus: 'APPROVED',
        } },
      }, include: { companyProfile: true },
    });
  }
  const one = await participant('one@example.invalid', '00112233', new Date());
  const two = await participant('two@example.invalid', '00000002', null);
  const company = await employer('company@example.invalid');
  const other = await employer('other-company@example.invalid');
  const job = await db.job.create({ data: { companyProfileId: company.companyProfile.id, title: 'Vacante T06', description: 'Sintética' } });
  const application = await db.application.create({ data: { jobId: job.id, userId: one.id } });
  const foreignApplication = await db.application.create({ data: { jobId: job.id, userId: two.id } });
  const otherJob = await db.job.create({ data: { companyProfileId: other.companyProfile.id, title: 'Otra vacante T06', description: 'Sintética' } });
  const otherJobApplication = await db.application.create({ data: { jobId: otherJob.id, userId: one.id } });
  const server = require('../src/index').listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(async () => {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  });
  const base = `http://127.0.0.1:${server.address().port}/api`;
  async function request(path, user, { method = 'GET', body, status = 200, binary = false } = {}) {
    const token = await fixtureAccess(db, user);
    const res = await fetch(base + path, { method, headers: { Authorization: 'Bearer ' + token,
      ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body && JSON.stringify(body) });
    assert.equal(res.status, status);
    if (binary) return Buffer.from(await res.arrayBuffer());
    return (await res.json()).data;
  }
  const profile = '/profile/student/academic-enrollments';
  const query = `/company/jobs/${job.id}/academic-grades/query`;
  const appPath = `/company/jobs/${job.id}/applications`;
  const ask = (body = {}, user = company, status = 200) => request(query, user, { method: 'POST', body, status });
  const list = (enrollment) => profile + '/' + enrollment.id + '/grade-consents';
  const decide = (enrollment, granted, applicationId = application.id, user = one, status = 200) =>
    request(list(enrollment) + '/' + applicationId, user, { method: 'PUT', body: { granted }, status });

  const self = await request(profile, one);
  assert.deepEqual(self.enrollments.map(({ verifiedGrade }) => verifiedGrade?.value ?? null), ['0', '9.125', null]);
  const [zero, second, absent] = self.enrollments;
  assert.equal((await request(profile, two)).status, 'PENDING_RECONCILIATION');
  assert.equal((await request(list(zero), one)).applications[0].status, 'NOT_GRANTED');
  assert.deepEqual(await ask(), { total: 0, rows: [] });
  await ask({}, other, 404);
  await decide(zero, true, foreignApplication.id, one, 404);
  await decide(zero, true, foreignApplication.id, two, 409);
  await db.user.update({ where: { id: two.id }, data: { verifiedAt: new Date() } });
  assert.deepEqual((await request(profile, two)).enrollments.map(({ verifiedGrade }) => verifiedGrade?.value), ['91.2468']);
  await decide(absent, true, application.id, one, 409);
  await request('/profile/student', one, { method: 'PATCH', body: { gradeValue: '99' }, status: 403 });
  await request(list(zero) + '/' + application.id, company, { method: 'PUT', body: { granted: true }, status: 403 });

  assert.equal((await decide(zero, true)).status, 'GRANTED');
  assert.equal((await decide(zero, true)).status, 'GRANTED');
  assert.equal((await decide(second, true)).status, 'GRANTED');
  assert.equal(await db.academicGradeConsent.count(), 2);
  assert.equal((await ask()).total, 2);
  const comparable = { scaleCode: 'TEST-X', academicPeriod: 'TEST-PERIOD', minimum: '0' };
  const match = await ask({ filter: comparable, limit: 1 });
  assert.deepEqual(match, { total: 1, rows: [{
    applicationId: application.id, programName: 'Carrera A', value: '0', scaleCode: 'TEST-X', academicPeriod: 'TEST-PERIOD',
  }] });
  assert.deepEqual(await ask({ applicationIds: [foreignApplication.id], filter: comparable }), { total: 0, rows: [] });
  assert.deepEqual(await ask({ applicationIds: [otherJobApplication.id], filter: comparable }), { total: 0, rows: [] });
  assert.deepEqual(await request(`/company/jobs/${otherJob.id}/academic-grades/query`, other, {
    method: 'POST', body: { applicationIds: [application.id], filter: comparable },
  }), { total: 0, rows: [] });
  assert.deepEqual(await ask({ filter: { ...comparable, minimum: '1' } }), { total: 0, rows: [] });
  assert.equal((await ask({ filter: { ...comparable, scaleCode: 'TEST-Y', minimum: '9' } })).total, 1);
  assert.equal((await decide(zero, false)).status, 'REVOKED');
  assert.equal((await decide(zero, false)).status, 'REVOKED');
  assert.deepEqual(await ask({ filter: comparable }), { total: 0, rows: [] });
  const decisions = (await request(list(zero), one)).applications;
  assert.equal(decisions.find((item) => item.applicationId === application.id).status, 'REVOKED');
  assert.equal(decisions.find((item) => item.applicationId === otherJobApplication.id).status, 'NOT_GRANTED');
  assert.equal(await db.activityLog.count({ where: { entityName: 'AcademicGradeConsent' } }), 3);
  assert.equal((await db.application.findUnique({ where: { id: application.id } })).status, application.status);
  assert.equal((await db.application.findUnique({ where: { id: application.id } })).updatedAt.toISOString(), application.updatedAt.toISOString());

  const management = await request('/admin/institutional-records?includeAcademic=true', admin);
  assert.equal(management.records[0].enrollments[0].verifiedGrade.value, '0');
  assert.equal('verifiedGrade' in (await request(appPath, company)).applications[0], false);
  const exported = new ExcelJS.Workbook();
  await exported.xlsx.load(await request('/company/reports/export', company, { binary: true }));
  const dump = JSON.stringify(exported.worksheets.map((sheet) => sheet.getSheetValues()));
  assert.doesNotMatch(dump, /TEST-X|TEST-Y|91\.2468|9\.125/);
  // Una matrícula omitida en una versión posterior conserva la facultad de revocar.
  await activate(await roster(fixtureRows.filter((row) => row[1] !== 'TEST-B')));
  const grants = await request(profile + '/all/grade-consents', one);
  assert.equal(grants.applications.length, 1);
  assert.equal(grants.applications[0].programCode, 'TEST-B');
  assert.equal(grants.applications[0].enrollmentId, second.id);
  assert.equal((await decide(second, false)).status, 'REVOKED');
  assert.deepEqual(await ask(), { total: 0, rows: [] });
  assert.deepEqual(await request(profile + '/all/grade-consents', one), { applications: [] });
  process.env.ACADEMIC_GRADES_ENABLED = 'false';
  assert.equal('academicGradesEnabled' in await request(profile, one), false);
  await ask({}, company, 404);
});
