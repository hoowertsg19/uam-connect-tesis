'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const path = require('node:path');
const { randomUUID, randomInt } = require('node:crypto');

test('T15 HTTP dueño, permisos, revisiones, auditoría e historia en PostgreSQL 18',
  { skip: !process.env.T15_DATABASE_URL, timeout: 60000 }, async (t) => {
  const target = new URL(process.env.T15_DATABASE_URL);
  assert.equal(target.protocol, 'postgresql:');
  assert.equal(target.hostname, '127.0.0.1');
  assert.equal(target.username, 't15_owner');
  assert.match(target.pathname, /^\/uam_t15_[a-f0-9]{8}$/);
  assert.ok(target.port && target.port !== '5432');
  Object.assign(process.env, require('../scripts/test-privacy-env.cjs'), {
    NODE_ENV: 'test', DATABASE_URL: target.href, DOTENV_CONFIG_PATH: path.resolve(__dirname, '.env.test-does-not-exist'),
    JWT_SECRET: 't15-fixture-only-signing-key-example', MAIL_MODE: 'disabled', PUSH_ENABLED: 'false', AI_EXTERNAL_ENABLED: 'false',
  });
  const prisma = require('../src/config/prisma');
  t.after(() => prisma.$disconnect());
  const [info] = await prisma.$queryRaw`SELECT current_database() db, inet_server_port()::int port, current_setting('server_version_num')::int version,
    (SELECT count(*)::int FROM "_prisma_migrations" WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL) migrations`;
  assert.deepEqual(info, { db: target.pathname.slice(1), port: Number(target.port), version: info.version, migrations: info.migrations });
  assert.equal(Math.floor(info.version / 10000), 18);
  assert.ok(info.migrations >= 33);
  const app = require('../src/index');
  const server = await new Promise((resolve) => { const listening = app.listen(0, '127.0.0.1', () => resolve(listening)); });
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const base = 'http://127.0.0.1:' + server.address().port + '/api';
  const { fixtureAccess } = require('./fixtures/accessSession.cjs');
  const sign = (account) => fixtureAccess(prisma, account);
  const byId = (id) => prisma.companyProfile.findUniqueOrThrow({ where: { id } });
  const suffix = randomUUID();
  const companyInfo = (name) => ({
    companyName: name, contactName: 'Contacto sintético', nif: randomUUID(), phone: '88887777',
    location: 'Managua', officeAddress: '', sector: 'Construccion e Ingenieria', description: 'Descripción QA anterior', approvalStatus: 'APPROVED',
  });
  const actor = (role, data = {}) => prisma.user.create({ data: {
    role, email: 't15-' + randomUUID() + '@example.invalid', passwordHash: 'synthetic', ...data,
  } });
  const company = (name, approvalStatus = 'APPROVED') => actor('COMPANY', {
    companyProfile: { create: { ...companyInfo(name), approvalStatus } },
  });
  const owner = await company('Empresa histórica ' + suffix);
  const other = await company('Otra empresa ' + suffix);
  const pending = await company('Empresa en revisión ' + suffix, 'PENDING');
  const admin = await actor('ADMIN');
  const student = await actor('STUDENT');
  const beforeOwner = await prisma.companyProfile.findUniqueOrThrow({ where: { userId: owner.id } });
  const beforeOther = await prisma.companyProfile.findUniqueOrThrow({ where: { userId: other.id } });
  const pathProfile = '/company/profile';
  async function call(route = pathProfile, { token = sign(owner), method = 'GET', body, revision } = {}) {
    const res = await fetch(base + route, { method, headers: {
      ...(token && { Authorization: 'Bearer ' + await token }),
      ...(revision !== undefined && { 'X-Company-Profile-Revision': String(revision) }),
      ...(body !== undefined && { 'Content-Type': 'application/json' }),
    }, body: body === undefined ? undefined : JSON.stringify(body) });
    if (!res.headers.get('content-type')?.includes('application/json')) return { status: res.status, res };
    return { status: res.status, body: await res.json() };
  }
  function ok(result, expected = 200) {
    assert.equal(result.status, expected, JSON.stringify(result.body));
    return result.body?.data;
  }
  const patch = (body, revision = 0, token = sign(owner), method = 'PATCH') =>
    call(pathProfile, { token, method, body, revision });

  await t.test('perfil propio, roles, sesión y asociación unívoca', async () => {
    const profile = ok(await call());
    assert.deepEqual([profile.id, profile.revision, profile.website, profile.sector], [beforeOwner.id, 0, null, beforeOwner.sector]);
    assert.equal(ok(await call(pathProfile, { token: sign(other) })).id, beforeOther.id);
    ok(await call(pathProfile, { token: null }), 401);
    ok(await patch({ description: 'Este dato no debe guardarse' }, 0, sign(admin)), 403);
    ok(await patch({ description: 'Este dato no debe guardarse' }, 0, sign(student)), 403);
    ok(await patch({ description: 'Este dato no debe guardarse' }, 0, sign(pending)), 403);
    await assert.rejects(prisma.companyProfile.create({ data: { ...companyInfo('QA segunda asociación'), userId: owner.id } }), { code: 'P2002' });
    ok(await call(pathProfile + '/' + beforeOther.id, { token: sign(owner), method: 'PATCH', body: { description: 'QA' }, revision: 0 }), 404);
    const staleToken = await sign(other);
    await prisma.user.update({ where: { id: other.id }, data: { authVersion: { increment: 1 } } });
    assert.equal((await patch({ website: 'https://should-not-update.invalid' }, 0, staleToken)).body.code, 'SESSION_REVOKED');
    assert.deepEqual(await byId(beforeOther.id), beforeOther);
  });

  await t.test('múltiples campos protegidos, petición mixta, datos inválidos y precondición sin escrituras', async () => {
    const blocked = await patch({
      companyName: 'Otro nombre ficticio', nif: 'OTRO RUC', approvalStatus: 'PENDING', userId: other.id,
      role: 'ADMIN', email: 'mail-omitido@example.invalid', description: 'Contenido confidencial de prueba',
    });
    ok(blocked, 403);
    assert.equal(blocked.body.code, 'COMPANY_PROFILE_PROTECTED_FIELDS');
    assert.deepEqual(blocked.body.fields, ['approvalStatus', 'companyName', 'email', 'nif', 'role', 'userId']);
    const cross = await patch({ companyProfileId: beforeOther.id, description: 'No aplicar' });
    ok(cross, 403);
    for (const value of [{ phone: '' }, { website: 'javascript:alert(1)' }, { description: 'q'.repeat(1001) },
      { sector: ' No labora ', phone: '12345678' }, { officeAddress: null }, { location: ' ' }, { unknown: 42 }]) {
      ok(await patch(value), 400);
    }
    ok(await call(pathProfile, { method: 'PUT', body: { location: 'León' } }), 428);
    assert.deepEqual(await byId(beforeOwner.id), beforeOwner);
    assert.deepEqual(await byId(beforeOther.id), beforeOther);
    const audits = await prisma.activityLog.findMany({ where: { userId: owner.id, entityName: 'CompanyProfile' } });
    assert.equal(audits.length, 2);
    for (const event of audits) {
      assert.equal(event.actionType, 'Intento rechazado de editar identidad empresarial');
      assert.equal(JSON.parse(event.details).companyProfileId, beforeOwner.id);
      assert.doesNotMatch(event.details, /OTRO RUC|mail-omitido|Contenido confidencial|No aplicar/);
    }
  });

  await t.test('actualización parcial, concurrencia y registros anteriores íntegros', async () => {
    const jobData = {
      title: 'Pasantía T15 ' + suffix, description: 'Trabajo sintético', requirements: 'QA',
      sector: 'Sector de la versión', opportunityType: 'INTERNSHIP', modality: 'REMOTE',
      slotsAvailable: 3, applicationLimit: 25, targetCareers: [], schedule: 'Horario sintético',
      contactDetails: 'fixture@example.invalid', benefitsConditions: 'Aprendizaje',
    };
    const job = await prisma.job.create({ data: { ...jobData, status: 'OPEN', companyProfileId: beforeOwner.id, publishedAt: new Date() } });
    const jobVersion = await prisma.jobVersion.create({ data: { ...jobData, jobId: job.id, versionNumber: 1, approvedByUserId: admin.id } });
    const published = await prisma.job.update({ where: { id: job.id }, data: { currentVersionId: jobVersion.id } });
    const application = await prisma.application.create({ data: {
      userId: student.id, jobId: job.id, jobVersionId: jobVersion.id, status: 'ACCEPTED',
    } });
    const academicRecord = await prisma.institutionalRecord.create({ data: {
      cif: String(randomInt(10000000, 99999999)), academicStatus: 'STUDENT', sourceBatch: 'QA-T15',
    } });
    const program = await prisma.academicProgram.create({ data: { code: 'QA-T15-' + suffix } });
    await prisma.academicEnrollment.create({ data: { institutionalRecordId: academicRecord.id, programCode: program.code } });
    const completed = new Date('2026-10-20T12:00:00Z');
    const placement = await prisma.internshipPlacement.create({ data: {
      applicationId: application.id, userId: student.id, kind: 'NON_CURRICULAR', status: 'COMPLETED', endedAt: completed,
      institutionalRecordId: academicRecord.id, programCode: program.code,
      startedAt: new Date('2026-08-10T12:00:00Z'), reservedAt: new Date('2026-08-01T12:00:00Z'),
    } });
    const employment = await prisma.internshipEmploymentRevision.create({ data: {
      applicationId: application.id, revision: 1, companyProfileId: beforeOwner.id, actorUserId: owner.id,
      actorRole: 'COMPANY', status: 'NOT_HIRED',
    } });
    const report = async () => {
      const { generatedAt, ...rest } = ok(await call('/admin/reports', { token: sign(admin) }));
      assert.ok(generatedAt);
      return rest;
    };
    const before = await report();

    const left = sign(owner);
    const right = sign(owner);
    const results = await Promise.all([
      patch({ description: 'Área de formación Ñ', phone: '+505 99998888' }, 0, left),
      patch({ website: 'https://ficticia.invalid/equipo', location: ' Leo\u0301n ' }, 0, right),
    ]);
    assert.deepEqual(results.map((response) => response.status).sort(), [200, 409]);
    const winner = results.find((response) => response.status === 200).body.data;
    const loser = results.find((response) => response.status === 409);
    assert.equal(loser.body.code, 'COMPANY_PROFILE_REVISION_CONFLICT');
    assert.equal(winner.revision, 1);
    assert.equal((await byId(beforeOwner.id)).officeAddress, '');
    assert.equal((await byId(beforeOwner.id)).sector, beforeOwner.sector);

    const both = ok(await patch({
      phone: '+505 99998888', website: 'https://ficticia.invalid/equipo',
      description: 'Área de formación Ñ', location: 'Leo\u0301n', sector: 'Transporte y almacenamiento',
      officeAddress: 'Edificio Ñ, planta 2',
    }, 1, sign(owner), 'PUT'));
    assert.deepEqual([both.revision, both.location, both.website, both.phone, both.description, both.sector],
      [2, 'León', 'https://ficticia.invalid/equipo', '+505 99998888', 'Área de formación Ñ', 'Transporte y almacenamiento']);
    assert.equal(both.companyName, beforeOwner.companyName);
    assert.equal(both.approvalStatus, 'APPROVED');
    assert.equal(ok(await patch({ officeAddress: both.officeAddress }, 2)).revision, 2);
    assert.equal(ok(await call()).revision, 2);

    const companyDetail = ok(await call('/admin/workspace/companies/' + beforeOwner.id, { token: sign(admin) }));
    assert.equal(companyDetail.website, both.website);
    const list = ok(await call('/admin/workspace/companies?' + new URLSearchParams({ search: both.sector }), { token: sign(admin) }));
    assert.ok(list.rows.some(({ id }) => id === beforeOwner.id));
    const auditRows = await prisma.activityLog.findMany({ where: { userId: owner.id, actionType: 'Perfil empresarial actualizado' } });
    assert.equal(auditRows.length, 2);
    for (const event of auditRows) {
      const payload = JSON.parse(event.details);
      assert.ok(event.createdAt && payload.fields.length);
      assert.equal(payload.companyProfileId, beforeOwner.id);
      assert.doesNotMatch(event.details, /ficticia\.invalid|99998888|formación/);
    }
    const audit = ok(await call('/admin/audit-logs?entityType=CompanyProfile', { token: sign(admin) }));
    assert.match(JSON.stringify(audit), /Perfil empresarial actualizado/);
    ok(await call('/admin/audit-logs?entityType=CompanyProfile', { token: sign(owner) }), 403);
    assert.deepEqual(await report(), before);
    assert.deepEqual(await prisma.job.findUnique({ where: { id: job.id } }), published);
    assert.deepEqual(await prisma.jobVersion.findUnique({ where: { id: jobVersion.id } }), jobVersion);
    assert.deepEqual(await prisma.application.findUnique({ where: { id: application.id } }), application);
    assert.deepEqual(await prisma.internshipPlacement.findUnique({ where: { applicationId: application.id } }), placement);
    assert.deepEqual(await prisma.internshipEmploymentRevision.findUnique({ where: { applicationId_revision: { applicationId: application.id, revision: 1 } } }), employment);
    const cleared = ok(await patch({ website: '', description: null }, 2));
    assert.deepEqual([cleared.website, cleared.description, cleared.phone, cleared.revision], [null, null, both.phone, 3]);
  });

  await t.test('logotipo propio con almacenamiento simulado y auditoría de referencias', async (caseTest) => {
    const images = require('../src/services/imageStorage');
    const originalProvider = process.env.IMAGE_STORAGE_PROVIDER;
    process.env.IMAGE_STORAGE_PROVIDER = 'r2';
    caseTest.after(() => {
      if (originalProvider === undefined) delete process.env.IMAGE_STORAGE_PROVIDER;
      else process.env.IMAGE_STORAGE_PROVIDER = originalProvider;
    });
    const logoId = randomUUID();
    const write = caseTest.mock.method(images.imageStore, 'write', async (visibility, data) => {
      assert.equal(visibility, 'public');
      assert.ok(data.length > 0);
      return logoId;
    });
    const remove = caseTest.mock.method(images.imageStore, 'remove', async () => {});
    const pixels = await require('sharp')({ create: {
      width: 16, height: 16, channels: 3, background: '#0099a8',
    } }).png().toBuffer();
    const body = new FormData();
    body.set('image', new Blob([pixels], { type: 'image/png' }), 'logo-qa.png');
    const uploaded = await fetch(base + pathProfile + '/picture', {
      method: 'POST', headers: { Authorization: 'Bearer ' + await sign(owner) }, body,
    });
    assert.equal(uploaded.status, 200);
    const reference = (await uploaded.json()).data.profilePictureUrl;
    assert.equal(reference, '/api/media/public/' + logoId);
    assert.equal(write.mock.callCount(), 1);
    assert.equal(ok(await call()).profilePictureUrl, reference);
    ok(await call(pathProfile + '/picture', { method: 'DELETE', token: sign(owner) }));
    assert.equal(ok(await call()).profilePictureUrl, null);
    assert.equal(remove.mock.callCount(), 1);
    const events = await prisma.activityLog.findMany({ where: { userId: owner.id, actionType: {
      in: ['Logotipo empresarial actualizado', 'Logotipo empresarial retirado'],
    } } });
    assert.equal(events.length, 2);
    for (const event of events) {
      assert.deepEqual(JSON.parse(event.details), { companyProfileId: beforeOwner.id, fields: ['profilePictureUrl'] });
    }
  });
});
