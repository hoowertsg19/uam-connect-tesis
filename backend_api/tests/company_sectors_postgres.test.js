'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const path = require('node:path');
const crypto = require('node:crypto');

test('T14 catálogo, alta, perfil, filtros, administración y reportes sobre PostgreSQL 18 desechable',
  { skip: !process.env.T14_DATABASE_URL, timeout: 60000 }, async (t) => {
  const target = new URL(process.env.T14_DATABASE_URL);
  assert.equal(target.protocol, 'postgresql:');
  assert.equal(target.hostname, '127.0.0.1');
  assert.match(target.username, /^t1[45]_owner$/);
  const expectedDatabase = target.username === 't14_owner' ? /^\/uam_t14_[a-f0-9]{8}$/ : /^\/uam_t15_[a-f0-9]{8}$/;
  assert.match(target.pathname, expectedDatabase);
  assert.ok(target.port && target.port !== '5432');

  Object.assign(process.env, require('../scripts/test-privacy-env.cjs'), {
    NODE_ENV: 'test', DATABASE_URL: target.href, DOTENV_CONFIG_PATH: path.resolve(__dirname, 'no-real-env'),
    JWT_SECRET: 't14-fixture-only-signing-key-example', OTP_SECRET: crypto.randomBytes(32).toString('hex'),
    MAIL_MODE: 'disabled', PUSH_ENABLED: 'false',
    AI_EXTERNAL_ENABLED: 'false', AUTH_RATE_LIMIT_MAX: '100',
  });

  const db = require('../src/config/prisma');
  t.after(() => db.$disconnect());
  const [info] = await db.$queryRaw`SELECT current_database() AS name,
    current_setting('server_version_num')::int AS version, inet_server_port()::int AS port,
    (SELECT count(*)::int FROM "_prisma_migrations" WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL) AS migrations`;
  assert.deepEqual(info, { name: target.pathname.slice(1), version: info.version, port: Number(target.port), migrations: info.migrations });
  assert.equal(Math.floor(info.version / 10000), 18);
  assert.ok(info.migrations >= 32);

  const app = require('../src/index');
  const server = await new Promise((resolve) => { const listener = app.listen(0, '127.0.0.1', () => resolve(listener)); });
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const prefix = 'http://127.0.0.1:' + server.address().port + '/api';
  const { fixtureAccess } = require('./fixtures/accessSession.cjs');
  const key = (user) => fixtureAccess(db, user);
  async function call(url, { method = 'GET', token, body } = {}) {
    return fetch(prefix + url, {
      method, headers: { ...(method === 'PUT' && { 'X-Company-Profile-Revision': '0' }), ...(token && { Authorization: 'Bearer ' + await token }), ...(body && { 'Content-Type': 'application/json' }) },
      body: body && JSON.stringify(body),
    });
  }
  async function json(response, expected) {
    const result = await response.json();
    assert.equal(response.status, expected, JSON.stringify(result));
    return result.data;
  }
  const suffix = crypto.randomUUID();
  const user = (role, extra = {}) => db.user.create({
    data: { role, email: role + '-' + suffix + '@example.invalid', passwordHash: 'synthetic', approvalStatus: 'APPROVED', ...extra },
  });
  const admin = await user('ADMIN');
  const student = await user('STUDENT', {
    verifiedAt: new Date(), emailVerifiedAt: new Date(),
    studentProfile: { create: { cif: '0' + String(crypto.randomInt(10_000_000)).padStart(7, '0'), firstName: 'Persona', lastName: 'Sintética', major: 'Carrera QA', registrationReviewedAt: new Date() } },
  });
  const legacy = await user('COMPANY', { companyProfile: { create: {
    companyName: 'Empresa histórica ' + suffix, contactName: 'Contacto QA', nif: suffix, sector: 'Construcción e Ingeniería',
    phone: '00000000', location: 'Managua', officeAddress: 'Zona QA', approvalStatus: 'APPROVED',
  } } });
  const historical = await db.companyProfile.findUniqueOrThrow({ where: { userId: legacy.id } });
  const registration = {
    email: 'new-' + suffix + '@example.invalid', companyName: 'Empresa nueva ' + suffix, nif: 'QA-' + suffix,
    contactName: 'Contacto QA', sector: '  TRANSPORTE   Y ALMACENAMIENTO ', phone: '00000000',
    recruiterAcademicLevel: 'OTHER', recruiterJobTitle: 'Responsable de talento QA', corporatePhone: '22550000',
    location: 'Managua', officeAddress: 'Zona QA', description: 'Empresa sintética desechable.',
    consentAccepted: true, consentVersion: 'pilot-2026-10-24',
  };
  let profile;
  let newUser;

  await t.test('contrato público y repetible, catálogo inmutable, alta nueva y rechazo de valores reservados', async () => {
    const route = '/auth/register/company/sectors';
    const original = await json(await call(route), 200);
    assert.deepEqual(original, { version: 1, sectors: require('../src/constants/companySectors').sectors });
    await json(await call(route, { method: 'POST', token: key(legacy), body: { label: 'Sector arbitrario' } }), 404);
    await json(await call(route, { method: 'PUT', token: key(admin), body: { label: 'Sector arbitrario' } }), 404);
    assert.deepEqual(await json(await call(route), 200), original);
    await json(await call('/auth/register/company', { method: 'POST', body: { ...registration, sector: '  NO  LABORA ' } }), 400);
    await json(await call('/auth/register/company', { method: 'POST', body: registration }), 201);
    newUser = await db.user.findUniqueOrThrow({ where: { email: registration.email } });
    profile = await db.companyProfile.findUniqueOrThrow({ where: { userId: newUser.id } });
    assert.deepEqual([profile.sector, profile.approvalStatus], ['Transporte y almacenamiento', 'PENDING']);
    assert.equal((await db.companyProfile.findUniqueOrThrow({ where: { id: historical.id } })).sector, historical.sector);
  });

  async function makeJob(company, title, sector) {
    const vacancy = { title, description: 'Vacante sintética ' + suffix, requirements: 'Prueba QA', sector,
      targetCareers: [], opportunityType: 'VACANCY', modality: 'REMOTE', slotsAvailable: 2, applicationLimit: 25,
      schedule: 'Horario QA', contactDetails: 'fixture@example.invalid', benefitsConditions: 'Prueba QA' };
    const job = await db.job.create({ data: { ...vacancy, companyProfileId: company.id, status: 'OPEN', publishedAt: new Date() } });
    const version = await db.jobVersion.create({ data: { ...vacancy, jobId: job.id, versionNumber: 1, approvedByUserId: admin.id } });
    await db.job.update({ where: { id: job.id }, data: { currentVersionId: version.id } });
    return { id: job.id, versionId: version.id };
  }

  await t.test('consulta de perfil, filtros de vacantes, administración y exportaciones sin reescribir el historial', async () => {
    await db.user.update({ where: { id: newUser.id }, data: { approvalStatus: 'APPROVED', mustChangePassword: false } });
    await db.companyProfile.update({ where: { id: profile.id }, data: { approvalStatus: 'APPROVED' } });
    const oldJob = await makeJob(historical, 'Vacante histórica T14', 'Construccion e Ingenieria');
    const newJob = await makeJob(profile, 'Vacante nueva T14', null);
    const application = await db.application.create({ data: { userId: student.id, jobId: oldJob.id, jobVersionId: oldJob.versionId } });
    assert.ok((await json(await call('/participants/jobs/catalog', { token: key(student) }), 200)).filters.sectors.includes(profile.sector));
    const catalog = async (sector) => json(await call('/participants/jobs/catalog?' + new URLSearchParams({ sector, search: suffix }), { token: key(student) }), 200);
    assert.deepEqual((await catalog('construccion e ingeniería')).jobs.map((row) => row.id), [oldJob.id]);
    assert.equal((await catalog('Construcción')).pagination.total, 0);
    assert.deepEqual((await catalog('transporte y almacenamiento')).jobs.map((row) => row.id), [newJob.id]);

    const own = '/company/profile';
    assert.equal((await json(await call(own, { token: key(newUser) }), 200)).sector, profile.sector);
    await json(await call(own, { method: 'PUT', token: key(legacy), body: { sector: 'No labora' } }), 400);
    assert.equal((await json(await call(own, { method: 'PUT', token: key(legacy), body: { sector: 'construccion e ingenieria' } }), 200)).sector, historical.sector);
    const search = '/admin/workspace/companies?' + new URLSearchParams({ search: profile.sector });
    await json(await call(search, { token: key(newUser) }), 403);
    const adminList = await json(await call(search, { token: key(admin) }), 200);
    assert.ok(adminList.rows.some((row) => row.id === profile.id && row.sector === profile.sector));
    const detail = await json(await call('/admin/workspace/companies/' + historical.id, { token: key(admin) }), 200);
    assert.ok(JSON.stringify(detail).includes(historical.sector));

    const getReport = async () => {
      const { generatedAt, ...report } = await json(await call('/admin/reports', { token: key(admin) }), 200);
      assert.ok(generatedAt);
      return report;
    };
    const before = await getReport();
    const changed = await json(await call(own, { method: 'PUT', token: key(newUser), body: { sector: ' Administracio\u0301n   PUBLICA ' } }), 200);
    assert.equal(changed.sector, 'Administración pública');
    assert.deepEqual(await getReport(), before);
    const file = await call('/admin/reports/export?format=xlsx', { token: key(admin) });
    assert.equal(file.status, 200);
    const workbook = new (require('exceljs').Workbook)();
    await workbook.xlsx.load(Buffer.from(await file.arrayBuffer()));
    assert.ok(workbook.worksheets.length > 1);
    const pdf = await call('/admin/reports/export?format=pdf', { token: key(admin) });
    assert.equal(pdf.status, 200);
    assert.equal(Buffer.from(await pdf.arrayBuffer()).subarray(0, 5).toString(), '%PDF-');
    const companyExport = await call('/company/reports/export', { token: key(legacy) });
    assert.equal(companyExport.status, 200);
    await workbook.xlsx.load(Buffer.from(await companyExport.arrayBuffer()));
    assert.ok(workbook.getWorksheet('Vacantes'));
    assert.equal((await db.jobVersion.findUniqueOrThrow({ where: { id: oldJob.versionId } })).sector, 'Construccion e Ingenieria');
    assert.equal((await db.application.findUniqueOrThrow({ where: { id: application.id } })).jobVersionId, oldJob.versionId);
    assert.equal((await db.companyProfile.findUniqueOrThrow({ where: { id: historical.id } })).sector, historical.sector);
  });
});
