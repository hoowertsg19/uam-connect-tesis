'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs/promises');
const path = require('node:path');
const { makeCvFixtures } = require('./cvFormatFixtures');

test('T11 HTTP y almacenamiento privado con PostgreSQL 18', {
  skip: !process.env.T11_DATABASE_URL && 'Requiere un clúster desechable T11.',
}, async (t) => {
  const target = new URL(process.env.T11_DATABASE_URL);
  assert.equal(target.protocol, 'postgresql:');
  assert.equal(target.hostname, '127.0.0.1');
  assert.ok(target.port && target.port !== '5432');
  assert.match(target.pathname, /^\/uam_(?:test_)?t11_[a-z0-9]+$/);
  const root = await fs.mkdtemp(path.join(require('node:os').tmpdir(), 'uam-cv-t11-'));
  const storage = path.join(root, 'cvs');
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  Object.assign(process.env, require('../scripts/test-privacy-env.cjs'), {
    NODE_ENV: 'test', DATABASE_URL: target.href, CV_STORAGE_DRIVER: 'local', CV_LOCAL_DIR: storage,
    INSTITUTIONAL_ROSTER_DIR: path.join(root, 'rosters'),
    JWT_SECRET: 'synthetic-t11-local-only-57x9lD2',
    MAIL_MODE: 'disabled', AI_EXTERNAL_ENABLED: 'false', PUSH_ENABLED: 'false',
    DOTENV_CONFIG_PATH: path.join(root, 'does-not-exist'),
  });
  const { fixtureAccess } = require('./fixtures/accessSession.cjs');
  const db = require('../src/config/prisma');
  t.after(() => db.$disconnect());
  const [instance] = await db.$queryRaw`SELECT current_database() AS db, current_setting('server_version_num')::int AS version`;
  assert.equal(instance.db, target.pathname.slice(1));
  assert.equal(Math.floor(instance.version / 10_000), 18);
  const app = require('../src/index');
  const server = await new Promise((resolve) => {
    const listener = app.listen(0, '127.0.0.1', () => resolve(listener));
  });
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}/api`;
  const fixtureId = crypto.randomUUID();
  const fixtures = await makeCvFixtures();
  const admin = await db.user.create({ data: { email: `admin-${fixtureId}@example.invalid`, passwordHash: 'fixture', role: 'ADMIN' } });
  async function participant(number) {
    return db.user.create({ data: {
      email: `t11-${number}-${fixtureId}@uamv.edu.ni`, passwordHash: 'fixture', role: 'STUDENT',
      approvalStatus: 'APPROVED', verifiedAt: new Date(), emailVerifiedAt: new Date(),
      studentProfile: { create: { cif: `00${crypto.randomInt(100000, 999999)}`, firstName: 'Estudiante', lastName: 'Prueba', major: 'Carrera ficticia', registrationReviewedAt: new Date() } },
    }, include: { studentProfile: true } });
  }
  async function company(number) {
    return db.user.create({ data: {
      email: `t11-company-${number}-${fixtureId}@example.invalid`, passwordHash: 'fixture', role: 'COMPANY',
      companyProfile: { create: { companyName: 'Empresa ficticia T11', contactName: 'Prueba', nif: `${number}-${fixtureId}`, sector: 'Tecnología', phone: '00000000', location: 'Managua', approvalStatus: 'APPROVED' } },
    }, include: { companyProfile: true } });
  }
  const [owner, other, employer, otherCompany] = await Promise.all([participant(1), participant(2), company(1), company(2)]);
  const book = new (require('exceljs').Workbook)();
  const sheet = book.addWorksheet('Padron');
  sheet.addRow(['cif', 'academicStatus', 'firstName', 'lastName', 'email', 'major', 'active', 'graduationYear', 'gender', 'faculty']);
  for (const user of [owner, other]) {
    sheet.addRow([user.studentProfile.cif, user.role, 'Estudiante', 'Prueba', user.email, 'Carrera ficticia', true, 2028, 'Femenino', 'Facultad ficticia']);
  }
  await require('../src/services/institutionalRosterSource').activateRoster({
    buffer: Buffer.from(await book.xlsx.writeBuffer()), actorUserId: admin.id, filename: 'fixture-t11.xlsx',
  });
  const token = (user) => fixtureAccess(db, user);
  const ownerToken = token(owner);
  async function request(route, actor = ownerToken, { method = 'GET', body, json } = {}) {
    return fetch(base + route, { method, headers: {
      ...(actor ? { Authorization: `Bearer ${await actor}` } : {}),
      ...(json ? { 'Content-Type': 'application/json' } : {}),
    }, body: json ? JSON.stringify(json) : body });
  }
  function multipart([name, , bytes], fields = {}, key = 'cv') {
    const form = new FormData();
    for (const [field, value] of Object.entries(fields)) form.set(field, value);
    form.set(key, new Blob([bytes], { type: 'application/octet-stream' }), name);
    return form;
  }
  async function readJson(response, status) {
    const value = await response.json();
    assert.equal(response.status, status, JSON.stringify(value));
    assert.doesNotMatch(JSON.stringify(value), /local_cv:|supabase_cv:|storageKey|privatePersonalProfile|academicGrades|passport|ethnicity|disability/i);
    return value.data;
  }
  async function verifyDownload(response, expected) {
    const [name, mime, bytes] = expected;
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('Content-Type'), mime);
    assert.equal(response.headers.get('Content-Disposition'), `attachment; filename="${name}"`);
    assert.equal(response.headers.get('X-Content-Type-Options'), 'nosniff');
    assert.equal(response.headers.get('Cache-Control'), 'private, no-store');
    assert.deepEqual(Buffer.from(await response.arrayBuffer()), bytes);
  }
  async function newJob() {
    const job = await db.job.create({ data: { companyProfileId: employer.companyProfile.id, title: 'Vacante ficticia T11', description: 'Fixture', slotsAvailable: 1, applicationLimit: 10, status: 'OPEN' } });
    const version = await db.jobVersion.create({ data: {
      jobId: job.id, versionNumber: 1, approvedByUserId: admin.id, title: job.title, description: job.description, requirements: '', opportunityType: 'VACANCY',
      targetCareers: [], location: 'Managua', modality: 'ON_SITE', slotsAvailable: 1, applicationLimit: 10, schedule: 'Fixture', contactDetails: 'example.invalid', benefitsConditions: 'Fixture',
    } });
    await db.job.update({ where: { id: job.id }, data: { currentVersionId: version.id } });
    return { ...job, version };
  }
  let first;
  let last;
  for (const [index, fixture] of fixtures.entries()) {
    await t.test(`perfil y postulación con ${fixture[0]}`, async () => {
      const updated = await readJson(await request('/profile/student/cv', ownerToken, { method: index ? 'PATCH' : 'POST', body: multipart(fixture) }), 200);
      assert.equal(updated.cvDocument.id, updated.currentCvDocumentId);
      assert.equal(updated.cvDocument.originalName, fixture[0]);
      assert.equal(updated.cvDocument.mimeType, fixture[1]);
      assert.equal(updated.cvDocument.byteSize, fixture[2].length);
      assert.ok(updated.cvDocument.createdAt);
      assert.equal(updated.cvDocument.downloadAvailable, true);
      await verifyDownload(await request('/profile/student/cv/download'), fixture);
      const job = await newJob();
      const fields = { jobVersionId: job.version.id, idempotencyId: crypto.randomUUID() };
      const route = index === 0 ? '/applications' : `/participants/jobs/${job.id}/apply`;
      const input = () => index === 0 ? multipart(fixture, { ...fields, jobId: job.id }, 'cvFile') : multipart(fixture, fields);
      const applied = await readJson(await request(route, ownerToken, { method: 'POST', body: input() }), 201);
      if (index === 0) {
        const replay = await readJson(await request(route, ownerToken, { method: 'POST', body: input() }), 200);
        assert.equal(replay.applicationId, applied.applicationId);
      }
      const current = `/company/applications/${applied.applicationId}`;
      await verifyDownload(await request(`${current}/cv`, token(employer)), fixture);
      await verifyDownload(await request(`/participants/applications/${applied.applicationId}/cv`), fixture);
      const list = await readJson(await request(`/company/jobs/${job.id}/applications`, token(employer)), 200);
      assert.equal(list.applications[0].cvDocument.mimeType, fixture[1]);
      const history = await readJson(await request(`${current}/history`, token(employer)), 200);
      assert.equal(history.documents[0].mimeType, fixture[1]);
      assert.equal(history.documents[0].id, applied.cvDocumentId);
      if (index === 0) first = applied;
      last = { applied, job, profileDoc: updated.currentCvDocumentId };
    });
  }
  await t.test('permisos, revocación y conservación de referencias históricas', async () => {
    const historical = `/company/applications/${first.applicationId}/documents/${first.cvDocumentId}`;
    await readJson(await request(historical, token(otherCompany)), 404);
    await readJson(await request(`/company/applications/${first.applicationId}/cv`, token(otherCompany)), 403);
    await readJson(await request('/profile/student/cv/download', token(otherCompany)), 403);
    await readJson(await request(`/participants/applications/${first.applicationId}/cv`, token(other)), 404);
    await readJson(await request('/profile/student/cv/download', null), 401);
    await verifyDownload(await request(historical, token(employer)), fixtures[0]);
    await verifyDownload(await request(`/applications/${first.applicationId}/documents/${first.cvDocumentId}`, token(admin)), fixtures[0]);
    const replacement = await readJson(await request(`/participants/applications/${first.applicationId}/cv`, ownerToken, { method: 'PATCH', json: { cvDocumentId: last.profileDoc } }), 200);
    assert.equal(replacement.cvDocument.id, last.profileDoc);
    assert.equal(replacement.cvDocument.mimeType, 'image/png');
    await verifyDownload(await request(historical, token(employer)), fixtures[0]);
    await readJson(await request(`/company/applications/${first.applicationId}/documents/${last.applied.cvDocumentId}`, token(employer)), 404);
    await readJson(await request('/profile/student/cv', ownerToken, { method: 'DELETE' }), 200);
    await readJson(await request('/profile/student/cv/download'), 404);
    await verifyDownload(await request(historical, token(employer)), fixtures[0]);
    await db.user.update({ where: { id: other.id }, data: { authVersion: { increment: 1 } } });
    const revoked = await request('/profile/student/cv/download', token(other));
    assert.equal(revoked.status, 401);
    assert.equal((await revoked.json()).code, 'SESSION_REVOKED');
    await db.application.update({ where: { id: last.applied.applicationId }, data: { status: 'REJECTED' } });
    await readJson(await request(`/participants/applications/${last.applied.applicationId}/cv`, ownerToken, { method: 'PATCH', body: multipart(fixtures[1]) }), 409);
    await verifyDownload(await request(`/company/applications/${last.applied.applicationId}/cv`, token(employer)), fixtures[4]);
  });
  await t.test('rechazos HTTP y reintento tras fallo de almacenamiento sin afectar documentos previos', async () => {
    for (const [name, bytes, status, code] of [
      ['CV.doc', Buffer.from('fixture'), 415, 'UNSUPPORTED_CV_FORMAT'],
      ['CV.png', fixtures[0][2], 400, 'INVALID_CV'],
      ['CV.png', Buffer.alloc(0), 400, 'INVALID_CV'],
      ['CV.png', Buffer.alloc(5 * 1024 * 1024 + 1), 413, 'CV_TOO_LARGE'],
    ]) {
      const response = await request('/profile/student/cv', ownerToken, { method: 'POST', body: multipart([name, '', bytes]) });
      assert.equal(response.status, status);
      assert.equal((await response.json()).code, code);
    }
    const file = path.join(root, 'not-a-directory');
    await fs.writeFile(file, 'Fixture');
    process.env.CV_LOCAL_DIR = file;
    try {
      const response = await request('/profile/student/cv', ownerToken, { method: 'POST', body: multipart(fixtures[1]) });
      assert.equal(response.status, 503);
      assert.equal((await response.json()).code, 'CV_STORAGE_UNAVAILABLE');
      const intent = await db.fileUploadIntent.findFirst({ where: { userId: owner.id }, orderBy: { createdAt: 'desc' } });
      assert.equal(intent.state, 'CLEANED');
      assert.equal(await db.cvDocument.count({ where: { storageKey: intent.storageKey } }), 0);
    } finally {
      process.env.CV_LOCAL_DIR = storage;
    }
    const result = await readJson(await request('/profile/student/cv', ownerToken, { method: 'POST', body: multipart(fixtures[1]) }), 200);
    assert.equal(result.cvDocument.mimeType, fixtures[1][1]);
    await verifyDownload(await request('/profile/student/cv/download'), fixtures[1]);
    await verifyDownload(await request(`/company/applications/${first.applicationId}/documents/${first.cvDocumentId}`, token(employer)), fixtures[0]);
    assert.equal((await fs.readdir(storage)).length, 11);
  });
});
