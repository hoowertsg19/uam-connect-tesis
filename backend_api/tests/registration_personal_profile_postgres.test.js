'use strict';

const assert = require('node:assert/strict');
const { randomBytes, randomUUID, createCipheriv, createDecipheriv } = require('node:crypto');
const { once } = require('node:events');
const { writeFile, readFile, unlink, mkdir } = require('node:fs/promises');
const { join } = require('node:path');
const { execFileSync } = require('node:child_process');
const { test } = require('node:test');
const ExcelJS = require('exceljs');
const { fixtureAccess } = require('./fixtures/accessSession.cjs');

const declared = value => ({ state: 'DECLARED', value });
const declined = { state: 'DECLINED' };
const firstEthnicity = 'T101-ETNICIDAD-SINTETICA';
const firstDisability = 'T101-DISCAPACIDAD-SINTETICA';
const revisedDisability = 'T101-CORRECCION-SINTETICA';
const sensitive = /T101-(?:ETNICIDAD|DISCAPACIDAD|CORRECCION)-SINTETICA/;
const key = () => randomBytes(32).toString('base64');

async function restoreEncryptedDatabase(source, restored, directory, userId, wrappingKey) {
  const destination = new URL(restored);
  assert.equal(destination.protocol, 'postgresql:');
  assert.equal(destination.hostname, '127.0.0.1');
  assert.equal(destination.username, 't101_owner');
  assert.match(destination.pathname, /^\/uam_t101_[a-f0-9]{8}$/);
  assert.ok(destination.port && destination.port !== '5432' && destination.port !== source.port && !destination.search);
  const { PrismaClient } = require('@prisma/client');
  const { PrismaPg } = require('@prisma/adapter-pg');
  const restoredDb = new PrismaClient({ adapter: new PrismaPg({ connectionString: destination.href }) });
  const archivePath = join(directory, 'synthetic-t101-postgres-backup.bin');
  const pg = (command, url, args, input) => execFileSync(join(process.env.T101_PG_BIN, command), [
    '--no-password', '--host', url.hostname, '--port', url.port, '--username', url.username,
    '--dbname', url.pathname.slice(1), ...args,
  ], { input, env: { ...process.env, PGPASSWORD: decodeURIComponent(url.password) }, maxBuffer: 16 * 1024 * 1024 });
  try {
    const [identity] = await restoredDb.$queryRaw`
      SELECT current_database() AS db, rolsuper, to_regclass('"_prisma_migrations"') IS NULL AS empty
      FROM pg_roles WHERE rolname = current_user
    `;
    assert.deepEqual(identity, { db: destination.pathname.slice(1), rolsuper: false, empty: true });
    const dump = pg('pg_dump', source, ['--format=custom', '--no-owner', '--no-privileges']);
    const nonce = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', wrappingKey, nonce);
    const encrypted = Buffer.concat([cipher.update(dump), cipher.final()]);
    dump.fill(0);
    await writeFile(archivePath, Buffer.concat([nonce, cipher.getAuthTag(), encrypted]), { flag: 'wx', mode: 0o600 });
    const archive = await readFile(archivePath);
    const decipher = createDecipheriv('aes-256-gcm', wrappingKey, archive.subarray(0, 12));
    decipher.setAuthTag(archive.subarray(12, 28));
    const recovered = Buffer.concat([decipher.update(archive.subarray(28)), decipher.final()]);
    try {
      pg('pg_restore', destination, ['--exit-on-error', '--no-owner', '--no-privileges'], recovered);
    } finally {
      recovered.fill(0);
    }
    const { configuration, ownProfile } = require('../src/services/personalProfile');
    const result = await ownProfile(restoredDb, configuration(), userId);
    assert.equal(result.values.ethnicity, null);
    assert.deepEqual(result.values.disability, declared(revisedDisability));
    const [migrations] = await restoredDb.$queryRaw`
      SELECT COUNT(*)::int AS total FROM "_prisma_migrations" WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL
    `;
    assert.ok(migrations.total >= 31);
    const audit = await restoredDb.activityLog.findMany({ where: { entityName: 'StudentPersonalInformation' } });
    assert.ok(audit.length > 0 && audit.every(entry => entry.details === null));
  } finally {
    await restoredDb.$disconnect();
    await unlink(archivePath).catch(error => { if (error.code !== 'ENOENT') throw error; });
  }
}

test('T10.1 · alta y consulta privada sobre PostgreSQL 18 desechable', {
  skip: process.env.RUN_T101_DATABASE_TESTS !== '1',
}, async t => {
  const url = new URL(process.env.T101_TEST_DATABASE_URL);
  assert.equal(url.protocol, 'postgresql:');
  assert.equal(url.hostname, '127.0.0.1');
  assert.equal(url.username, 't101_owner');
  assert.match(url.pathname, /^\/uam_t101_[a-f0-9]{8}$/);
  assert.ok(url.port && url.port !== '5432' && !url.search);
  const scratch = process.env.T101_TEST_ROSTER_DIR;
  assert.ok(scratch);
  Object.assign(process.env, require('../scripts/test-privacy-env.cjs'), {
    NODE_ENV: 'test', DATABASE_URL: url.href, MAIL_MODE: 'disabled', INSTITUTIONAL_ROSTER_DIR: scratch,
    JWT_SECRET: key(), OTP_SECRET: key(), PRIVATE_PERSONAL_PROFILE_KEY: key(),
    PRIVATE_PERSONAL_PROFILE_ENABLED: 'true', PRIVATE_PERSONAL_PROFILE_ADMIN_READERS: '',
    PRIVATE_PERSONAL_PROFILE_ETHNICITY_PURPOSE: 'Finalidad ficticia de prueba para etnicidad.',
    PRIVATE_PERSONAL_PROFILE_DISABILITY_PURPOSE: 'Finalidad ficticia de prueba para discapacidad.',
  });
  const db = require('../src/config/prisma');
  t.after(() => db.$disconnect());
  const [identity] = await db.$queryRaw`SELECT current_database() AS db, rolsuper, current_setting('server_version_num') AS version FROM pg_roles WHERE rolname = current_user`;
  assert.equal(identity.db, url.pathname.slice(1));
  assert.equal(identity.rolsuper, false);
  assert.match(identity.version, /^18\d{4}$/);
  assert.equal(await db.user.count(), 0);
  const actor = (tag, role, data = {}) => db.user.create({ data: {
    role, email: `qa-${tag}@example.invalid`, passwordHash: 'fixture-only', ...data,
  } });
  const admin = await actor('admin', 'ADMIN', { adminProfile: { create: { firstName: 'QA', lastName: 'Acceso' } } });
  const denied = await actor('denied', 'ADMIN', { adminProfile: { create: { firstName: 'QA', lastName: 'Denegado' } } });
  const inactive = await actor('inactive', 'ADMIN', { adminProfile: { create: { firstName: 'QA', lastName: 'Inactivo', isActive: false } } });
  const company = await actor('company', 'COMPANY', { companyProfile: { create: {
    companyName: 'Empresa ficticia', contactName: 'QA', nif: 'QA-101', sector: 'QA', phone: '00000000',
    location: 'QA', approvalStatus: 'APPROVED',
  } } });
  process.env.PRIVATE_PERSONAL_PROFILE_ADMIN_READERS = [admin.id, inactive.id].join(',');
  const studentEmail = 'qa-t101-roster-student@uamv.edu.ni';
  const roster = new ExcelJS.Workbook();
  roster.addWorksheet('Padron').addRows([
    ['cif', 'academicStatus', 'fullName', 'email', 'major', 'active', 'graduationYear', 'gender', 'faculty'],
    ['00101001', 'STUDENT', 'Persona QA', studentEmail, 'Carrera sintética', true],
  ]);
  await require('../src/services/institutionalRosterSource').activateRoster({
    buffer: Buffer.from(await roster.xlsx.writeBuffer()), actorUserId: admin.id,
  });
  const server = require('../src/index').listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(async () => { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); });
  const root = `http://127.0.0.1:${server.address().port}/api`;
  const options = '/auth/register/student/personal-information';
  const own = '/profile/student/personal-information';
  const adminPath = user => `/admin/workspace/participants/${user.id}/personal-information`;
  async function request(path, expected, { user, method = 'GET', data, claims = {} } = {}) {
    const response = await fetch(root + path, { method, headers: {
      ...(user ? { Authorization: 'Bearer ' + await fixtureAccess(db, user, { claims }) } : {}),
      ...(data ? { 'Content-Type': 'application/json' } : {}),
    }, body: data && JSON.stringify(data) });
    const body = await response.json();
    assert.equal(response.status, expected, body.message);
    assert.match(response.headers.get('cache-control'), /no-store/);
    if (expected >= 400) assert.doesNotMatch(JSON.stringify(body), sensitive);
    return body.data;
  }
  const registration = (n, personalInformation, extra = {}) => request('/auth/register/student', 201, {
    method: 'POST', data: {
      cif: `001010${String(n).padStart(2, '0')}`, role: 'ALUMNI', email: `qa-alumni-${n}@uamv.edu.ni`,
      firstName: 'Persona', lastName: 'QA', major: 'Programa de prueba', password: 'Synthetic-Only-101!',
      consentAccepted: true, consentVersion: process.env.PRIVACY_POLICY_VERSION,
      ...(personalInformation ? { personalInformation } : {}), ...extra,
    },
  });
  const userFor = result => db.user.findUniqueOrThrow({ where: { id: result.userId } });
  const readAdmin = (user, operator = admin, status = 200) => request(adminPath(user), status, { user: operator });
  const readOwn = user => request(own, 200, { user });
  async function verifyEmail(user, registration) {
    const message = await db.notification.findFirstOrThrow({ where: { userId: user.id, channel: 'EMAIL', type: 'SECURITY' } });
    const { code } = require('../src/services/securityChallengeService').decryptSecurityMail(message.metadata.securityPayload);
    const result = await request('/auth/email-verification/confirm', 200, { method: 'POST', data: {
      requestId: registration.verificationRequestId, code, reviewRegistration: true,
    } });
    assert.equal(result.emailVerified, true);
    assert.doesNotMatch(JSON.stringify(result), sensitive);
  }
  let first;
  let second;
  let withoutDisclosures;

  await t.test('capacidad pública solo informa finalidades y estudiante declara ambos datos', async () => {
    const capabilities = await request(options, 200);
    assert.deepEqual(capabilities, { enabled: true, purposes: {
      ethnicity: process.env.PRIVATE_PERSONAL_PROFILE_ETHNICITY_PURPOSE,
      disability: process.env.PRIVATE_PERSONAL_PROFILE_DISABILITY_PURPOSE,
    } });
    const response = await registration(1, { ethnicity: declared(firstEthnicity), disability: declared(firstDisability) }, {
      role: 'STUDENT', email: studentEmail, prefillFromRoster: true,
    });
    first = await userFor(response);
    assert.equal(response.personalInformationStatus, 'SAVED');
    assert.doesNotMatch(JSON.stringify(response), sensitive);
    const row = await db.studentPersonalInformation.findUniqueOrThrow({ where: { userId: first.id } });
    assert.equal(row.revision, 1);
    assert.doesNotMatch(Buffer.from(row.payload).toString('utf8'), sensitive);
    const preVerification = await readAdmin(first);
    assert.equal(preVerification.ethnicity, null);
    assert.equal(preVerification.disability, null);
    await verifyEmail(first, response);
    assert.deepEqual((await readOwn(first)).values.ethnicity, declared(firstEthnicity));
  });
  await t.test('egresado distingue Sin responder y Prefiero no declarar', async () => {
    const response = await registration(2, { ethnicity: null, disability: declined });
    second = await userFor(response);
    assert.equal(response.personalInformationStatus, 'SAVED');
    const saved = await readOwn(second);
    assert.equal(saved.values.ethnicity, null);
    assert.deepEqual(saved.values.disability, declined);
    const blank = await registration(3, { ethnicity: null, disability: null });
    assert.equal(blank.personalInformationStatus, undefined);
    assert.equal(await db.studentPersonalInformation.findUnique({ where: { userId: blank.userId } }), null);
    withoutDisclosures = await userFor(blank);
  });
  await t.test('una cuenta elegible puede postular sin un registro de información privada', async () => {
    const user = await db.user.update({ where: { id: withoutDisclosures.id }, data: {
      approvalStatus: 'APPROVED', emailVerifiedAt: new Date(), verifiedAt: new Date(),
      institutionalExceptionApproved: true, studentProfile: { update: { registrationReviewedAt: new Date() } },
    } });
    const terms = { title: 'Oportunidad sintética', description: 'Fixture', location: 'QA', schedule: 'QA',
      contactDetails: 'QA', benefitsConditions: 'QA', modality: 'ON_SITE', opportunityType: 'VACANCY',
      targetCareers: [], slotsAvailable: 5, applicationLimit: 10 };
    const organization = await db.companyProfile.findUniqueOrThrow({ where: { userId: company.id } });
    const job = await db.job.create({ data: { ...terms, companyProfileId: organization.id, status: 'OPEN' } });
    const version = await db.jobVersion.create({ data: { ...terms, jobId: job.id, versionNumber: 1 } });
    await db.job.update({ where: { id: job.id }, data: { currentVersionId: version.id } });
    const cv = await db.cvDocument.create({ data: { userId: user.id, storageKey: 't101-fixture-unreferenced-object.pdf',
      sha256: 'a'.repeat(64), originalName: 'cv-sintetico.pdf', byteSize: 100 } });
    const submitted = await request(`/participants/jobs/${job.id}/apply`, 201, { user, method: 'POST', data: {
      jobVersionId: version.id, cvDocumentId: cv.id, idempotencyId: randomUUID(),
    } });
    assert.equal(submitted.status, 'PENDING');
    assert.doesNotMatch(JSON.stringify(submitted), /ethnicity|disability/);
    assert.equal(await db.studentPersonalInformation.findUnique({ where: { userId: user.id } }), null);
  });
  await t.test('edición posterior conserva revisión y permite retirar una respuesta', async () => {
    const { revision } = await readOwn(first);
    const changes = { ethnicity: null, disability: declared(revisedDisability) };
    const payload = { user: first, method: 'PATCH', data: { revision, changes } };
    const result = await request(own, 200, payload);
    assert.equal(result.revision, revision + 1);
    assert.equal(result.values.ethnicity, null);
    assert.deepEqual(result.values.disability, declared(revisedDisability));
    await request(own, 409, payload);
  });
  await t.test('consulta privada filtrada y aislamiento al cambiar de operador o cuenta', async () => {
    const authorized = await readAdmin(first);
    assert.deepEqual(authorized.disability, declared(revisedDisability));
    assert.equal(authorized.ethnicity, null);
    assert.equal('identityNumber' in authorized, false);
    assert.equal('passportNumber' in authorized, false);
    for (const operator of [denied, inactive, company, second]) await readAdmin(first, operator, 403);
    await request(adminPath(first), 401, { user: admin, claims: { authVersion: admin.authVersion + 1 } });
    await request(own, 403, { user: company });
    assert.deepEqual((await readOwn(second)).values.disability, declined);
    assert.deepEqual((await readOwn(first)).values.disability, declared(revisedDisability));
    const originAudit = await db.activityLog.findMany({ where: { entityName: 'StudentPersonalInformation' } });
    assert.ok(originAudit.some(log => log.actionType === 'READ_PERSONAL_INFORMATION' && log.userId === admin.id));
    assert.ok(originAudit.every(log => log.details === null));
    assert.doesNotMatch(JSON.stringify(originAudit), sensitive);
    const noLeak = await db.notification.findMany({ select: { message: true, metadata: true } });
    assert.doesNotMatch(JSON.stringify(noLeak), sensitive);
    for (const path of ['/company/profile', '/company/dashboard', '/company/reports']) {
      const data = await request(path, 200, { user: company });
      assert.doesNotMatch(JSON.stringify(data), /ethnicity|disability|T101-CORRECCION-SINTETICA/);
    }
  });
  await t.test('revocar al lector designado bloquea nuevas consultas con el mismo token', async () => {
    const readers = process.env.PRIVATE_PERSONAL_PROFILE_ADMIN_READERS;
    process.env.PRIVATE_PERSONAL_PROFILE_ADMIN_READERS = '';
    try {
      await readAdmin(first, admin, 403);
      assert.deepEqual(await request(adminPath(first) + '/availability', 200, { user: admin }), { enabled: false });
    } finally {
      process.env.PRIVATE_PERSONAL_PROFILE_ADMIN_READERS = readers;
    }
  });
  await t.test('retirar una finalidad suspende la consulta administrativa sin impedir la retirada por el titular', async () => {
    const purpose = process.env.PRIVATE_PERSONAL_PROFILE_DISABILITY_PURPOSE;
    const previous = await readOwn(first);
    delete process.env.PRIVATE_PERSONAL_PROFILE_DISABILITY_PURPOSE;
    try {
      const view = await readAdmin(first);
      assert.equal(Object.hasOwn(view, 'disability'), false);
      assert.equal(Object.hasOwn(view, 'ethnicity'), true);
      assert.deepEqual((await readOwn(first)).values.disability, previous.values.disability);
      const restored = await request(own, 200, { user: first, method: 'PATCH', data: {
        revision: previous.revision, changes: { disability: null },
      } });
      assert.equal(restored.values.disability, null);
      assert.doesNotMatch(JSON.stringify(restored), sensitive);
    } finally {
      process.env.PRIVATE_PERSONAL_PROFILE_DISABILITY_PURPOSE = purpose;
    }
    const current = await readOwn(first);
    if (current.values.disability === null) {
      assert.equal((await readAdmin(first)).disability, null);
      await request(own, 200, { user: first, method: 'PATCH', data: {
        revision: current.revision, changes: { disability: declared(revisedDisability) },
      } });
    }
  });
  await t.test('AES-GCM rechaza ciphertext adulterado y conserva el estado de auditoría', async () => {
    const where = { userId: first.id };
    const original = await db.studentPersonalInformation.findUniqueOrThrow({ where });
    const modified = Buffer.from(original.payload);
    modified[modified.length - 1] ^= 1;
    const before = await db.activityLog.count({ where: { entityName: 'StudentPersonalInformation' } });
    try {
      await db.studentPersonalInformation.update({ where, data: { payload: modified } });
      await request(own, 500, { user: first });
      await readAdmin(first, admin, 500);
      await request(own, 500, { user: first, method: 'PATCH', data: {
        revision: original.revision, changes: { disability: null },
      } });
      assert.equal(await db.activityLog.count({ where: { entityName: 'StudentPersonalInformation' } }), before);
    } finally {
      await db.studentPersonalInformation.update({ where, data: { payload: original.payload, updatedAt: original.updatedAt } });
    }
    assert.deepEqual((await readOwn(first)).values.disability, declared(revisedDisability));
  });
  await t.test('ausencia de finalidades conserva la negativa explícita y difiere la declaración', async () => {
    delete process.env.PRIVATE_PERSONAL_PROFILE_ETHNICITY_PURPOSE;
    delete process.env.PRIVATE_PERSONAL_PROFILE_DISABILITY_PURPOSE;
    assert.deepEqual((await request(options, 200)).purposes, { ethnicity: null, disability: null });
    const result = await registration(4, { ethnicity: declared(firstEthnicity), disability: declined });
    assert.equal(result.personalInformationStatus, 'DEFERRED');
    const { values, revision } = await readOwn(await userFor(result));
    assert.equal(revision, 1);
    assert.equal(values.ethnicity, null);
    assert.deepEqual(values.disability, declined);
    assert.doesNotMatch(JSON.stringify(result), sensitive);
  });
  await t.test('clave o tabla ausentes no bloquean el alta ni guardan las respuestas', async () => {
    const active = process.env.PRIVATE_PERSONAL_PROFILE_KEY;
    delete process.env.PRIVATE_PERSONAL_PROFILE_KEY;
    try {
      assert.deepEqual(await request(options, 200), { enabled: false });
      const result = await registration(5, { ethnicity: declined });
      assert.equal(result.personalInformationStatus, 'DEFERRED');
      assert.equal(await db.studentPersonalInformation.count({ where: { userId: result.userId } }), 0);
    } finally { process.env.PRIVATE_PERSONAL_PROFILE_KEY = active; }
    // Simula la transición antes de T10 en la única base de pruebas autorizada.
    await db.$executeRaw`ALTER TABLE "StudentPersonalInformation" RENAME TO "StudentPersonalInformation_t101_fixture"`;
    let deferred;
    try {
      assert.deepEqual(await request(options, 200), { enabled: false });
      assert.deepEqual(await readOwn(first), { enabled: false });
      deferred = await registration(6, { disability: declined });
      assert.equal(deferred.personalInformationStatus, 'DEFERRED');
    } finally {
      await db.$executeRaw`ALTER TABLE "StudentPersonalInformation_t101_fixture" RENAME TO "StudentPersonalInformation"`;
    }
    assert.equal(await db.studentPersonalInformation.count({ where: { userId: deferred.userId } }), 0);
    assert.equal((await readOwn(await userFor(deferred))).revision, 0);
  });
  await t.test('respaldo cifrado y recuperación con claves sintéticas sin exponer material', async () => {
    await mkdir(scratch, { recursive: true });
    const backup = join(scratch, 'synthetic-t101-key-backup.bin');
    const live = Buffer.from(process.env.PRIVATE_PERSONAL_PROFILE_KEY, 'base64');
    const wrapping = randomBytes(32);
    const nonce = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', wrapping, nonce);
    const ciphertext = Buffer.concat([cipher.update(live), cipher.final()]);
    await writeFile(backup, Buffer.concat([nonce, cipher.getAuthTag(), ciphertext]), { flag: 'wx', mode: 0o600 });
    try {
      delete process.env.PRIVATE_PERSONAL_PROFILE_KEY;
      assert.deepEqual(await readOwn(first), { enabled: false });
      process.env.PRIVATE_PERSONAL_PROFILE_KEY = key();
      await request(own, 500, { user: first });
      const file = await readFile(backup);
      assert.equal(file.includes(live), false);
      const reader = createDecipheriv('aes-256-gcm', wrapping, file.subarray(0, 12));
      reader.setAuthTag(file.subarray(12, 28));
      const recovered = Buffer.concat([reader.update(file.subarray(28)), reader.final()]);
      process.env.PRIVATE_PERSONAL_PROFILE_KEY = recovered.toString('base64');
      recovered.fill(0);
      assert.deepEqual((await readOwn(first)).values.disability, declared(revisedDisability));
      if (process.env.T101_RESTORE_DATABASE_URL) {
        await restoreEncryptedDatabase(url, process.env.T101_RESTORE_DATABASE_URL, scratch, first.id, wrapping);
      }
    } finally {
      live.fill(0);
      wrapping.fill(0);
      delete process.env.PRIVATE_PERSONAL_PROFILE_KEY;
      await unlink(backup);
    }
  });
});
