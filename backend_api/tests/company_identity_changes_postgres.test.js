'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const { randomUUID, randomInt, randomBytes } = require('node:crypto');
const { once } = require('node:events');
const path = require('node:path');

test('T16 HTTP, decisión transaccional y PostgreSQL 18 aislado', { skip: !process.env.T16_DATABASE_URL, timeout: 60000 }, async (t) => {
  const target = new URL(process.env.T16_DATABASE_URL);
  assert.equal(target.protocol, 'postgresql:');
  assert.equal(target.hostname, '127.0.0.1');
  assert.equal(target.username, 't16_owner');
  assert.match(target.pathname, /^\/uam_t16_[a-f0-9]{8}$/);
  assert.ok(target.port && target.port !== '5432');
  Object.assign(process.env, require('../scripts/test-privacy-env.cjs'), {
    NODE_ENV: 'test', DATABASE_URL: target.href, DOTENV_CONFIG_PATH: path.resolve(__dirname, 'no-real-env'),
    JWT_SECRET: 't16-synthetic-only-key-for-test', MAIL_MODE: 'disabled', PUSH_ENABLED: 'false', AI_EXTERNAL_ENABLED: 'false',
    INTERNSHIP_LIFECYCLE_ENABLED: 'true', INTERNSHIP_EMPLOYMENT_ENABLED: 'true', INSTITUTIONAL_INTERNSHIP_REPORTS_ENABLED: 'true',
  });
  const db = require('../src/config/prisma');
  t.after(() => db.$disconnect());
  const [check] = await db.$queryRaw`SELECT current_database() AS db, inet_server_port()::int AS port, current_setting('server_version_num')::int AS version,
    (SELECT count(*)::int FROM "_prisma_migrations" WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL) AS migrations`;
  assert.equal(check.db, target.pathname.slice(1));
  assert.equal(check.port, Number(target.port));
  assert.equal(Math.floor(check.version / 10000), 18);
  assert.ok(check.migrations >= 34);
  const [migration] = await db.$queryRaw`SELECT finished_at FROM "_prisma_migrations"
    WHERE migration_name = '20261121000000_t16_company_identity_changes' AND rolled_back_at IS NULL`;
  assert.ok(migration?.finished_at);
  const app = require('../src/index');
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const base = 'http://127.0.0.1:' + server.address().port + '/api';
  const sign = (account) => require('jsonwebtoken').sign({
    userId: account.id, role: account.role, authVersion: account.authVersion, jti: randomUUID(),
  }, process.env.JWT_SECRET, { expiresIn: '5m' });

  const nif = () => 'TEST'.slice(0, 3) + randomInt(1000000, 9999999) + '-Q';
  const createProfile = (companyName, approvalStatus = 'APPROVED', identification = nif()) => ({
    companyName, approvalStatus, nif: identification, sector: 'Salud', contactName: 'Responsable anterior',
    phone: '88887777', location: 'Managua', officeAddress: 'Oficina sintética',
  });
  const user = (role, additional = {}) => db.user.create({ data: {
    email: 'qa-' + randomUUID() + '@example.invalid', passwordHash: 'fixture', role, ...additional,
  }, include: { companyProfile: true } });
  const company = (name, status, identification) => user('COMPANY', { companyProfile: { create: createProfile(name, status, identification) } });
  const admin = (isActive) => user('ADMIN', { adminProfile: { create: { firstName: 'QA', lastName: 'Administración', isActive } } });
  const a = await company('Empresa sintética A');
  const b = await company('Empresa sintética B');
  const pendingCompany = await company('Empresa en revisión QA', 'PENDING');
  const reviewer = await admin(true);
  const alternate = await admin(true);
  const inactive = await admin(false);
  const student = await user('STUDENT');
  const ownerPath = '/company/profile/identity-changes';
  const adminPath = '/admin/workspace/companies/identity-changes';
  const own = (company) => db.companyProfile.findUniqueOrThrow({ where: { userId: company.id } });

  async function call(route, actor, method = 'GET', body, headers = {}) {
    const response = await fetch(base + route, { method, headers: {
      ...(actor && { Authorization: 'Bearer ' + (typeof actor === 'string' ? actor : sign(actor)) }),
      ...(body && { 'Content-Type': 'application/json' }), ...headers,
    }, body: body && JSON.stringify(body) });
    return { status: response.status, ...(await response.json()) };
  }
  function ok(response, code = 200) {
    assert.equal(response.status, code, JSON.stringify(response));
    return response.data;
  }
  const key = () => randomBytes(16).toString('hex');
  const proposal = (proposed, revision = 0) => ({ requestKey: key(), proposed, revision, reason: 'Corrección de datos de prueba' });
  const create = (actor, body) => call(ownerPath, actor, 'POST', body);
  const act = (id, actor, decision, reason = 'Resultado de revisión sintético') =>
    call(adminPath + '/' + id + '/decision', actor, 'POST', { decision, reason });
  const cancel = (id, actor) => call(ownerPath + '/' + id + '/cancel', actor, 'POST', {});
  let approved;
  let refused;

  await t.test('valida propuesta, identidad, roles y sesiones', async () => {
    ok(await create(null, proposal({ contactName: 'Persona sintética' })), 401);
    ok(await create(reviewer, proposal({ contactName: 'Persona sintética' })), 403);
    ok(await create(pendingCompany, proposal({ contactName: 'Persona sintética' })), 403);
    ok(await call(adminPath, student), 403);
    ok(await call(adminPath, inactive), 403);
    ok(await create(a, proposal({ companyName: a.companyProfile.companyName })), 422);
    ok(await create(a, proposal({ role: 'ADMIN', companyName: 'Dato válido' })), 400);
    ok(await create(a, { ...proposal({ nif: 'J0310000004340' }), reason: ' ' }), 400);
    ok(await create(a, proposal({ contactName: 'Persona sintética' }, 1)), 409);
    const staleToken = sign(pendingCompany);
    await db.user.update({ where: { id: pendingCompany.id }, data: { authVersion: { increment: 1 } } });
    assert.equal((await call(ownerPath, staleToken)).code, 'SESSION_REVOKED');
  });

  await t.test('reintento idempotente, una pendiente y aislamiento del expediente', async () => {
    const original = proposal({ companyName: 'Compañía sintética Ñ', contactName: 'Responsable propuesto' });
    const responses = await Promise.all([create(a, original), create(a, original)]);
    assert.deepEqual(responses.map((response) => response.status).sort(), [200, 201]);
    approved = responses[0].data;
    assert.equal(approved.id, responses[1].data.id);
    assert.equal((await create(a, { ...original, reason: 'Motivo diferente' })).code, 'IDENTITY_REUSED_KEY');
    assert.equal((await create(a, proposal({ contactName: 'Dato rival' }))).code, 'IDENTITY_PENDING_EXISTS');
    await assert.rejects(db.companyIdentityChange.create({ data: {
      requestKey: key(), companyProfileId: a.companyProfile.id, requestedById: a.id, referenceRevision: 0,
      previous: { companyName: a.companyProfile.companyName }, proposed: { companyName: 'Escritura alternativa' }, reason: 'Fixture QA',
    } }), { code: 'P2002' });
    assert.equal(ok(await call(ownerPath, a)).pendingId, approved.id);
    const record = ok(await call(ownerPath + '/' + approved.id, a));
    assert.equal(record.current.companyName, a.companyProfile.companyName);
    assert.equal(record.proposed.companyName, original.proposed.companyName);
    assert.equal(record.requester, undefined);
    ok(await call(ownerPath + '/' + approved.id, b), 404);
    ok(await cancel(approved.id, b), 404);
    assert.equal((await own(a)).contactName, a.companyProfile.contactName);
    const queue = ok(await call(adminPath, reviewer));
    assert.ok(queue.rows.some((row) => row.id === approved.id));
    assert.equal(queue.rows.find((row) => row.id === approved.id).proposed, undefined);
    assert.equal(ok(await call(adminPath + '/' + approved.id, reviewer)).requester.id, a.id);
    ok(await act(approved.id, a, 'APPROVED'), 403);
    ok(await act(approved.id, inactive, 'APPROVED'), 403);
  });

  await t.test('dos revisores eligen una sola decisión, T15 sigue vigente y se conserva el historial', async (scope) => {
    const args = { description: 'Vacante de QA', requirements: 'Pruebas sintéticas', sector: 'Construcción', modality: 'REMOTE',
      slotsAvailable: 2, applicationLimit: 25, opportunityType: 'INTERNSHIP', targetCareers: [],
      schedule: 'Horario de pruebas', benefitsConditions: 'Aprendizaje', contactDetails: 'fixture@example.invalid' };
    const job = await db.job.create({ data: { ...args, companyProfileId: a.companyProfile.id, title: 'Vacante fijada', status: 'OPEN', publishedAt: new Date() } });
    const version = await db.jobVersion.create({ data: { ...args, jobId: job.id, versionNumber: 1, title: job.title, approvedByUserId: reviewer.id } });
    const jobSnapshot = await db.job.update({ where: { id: job.id }, data: { currentVersionId: version.id } });
    const application = await db.application.create({ data: { userId: student.id, jobId: job.id, jobVersionId: version.id } });
    const identity = await db.institutionalRecord.create({ data: { cif: String(randomInt(10000000, 99999999)), academicStatus: 'STUDENT', sourceBatch: 'QA-T16' } });
    const program = await db.academicProgram.create({ data: { code: 'QA-T16-' + randomUUID() } });
    await db.academicEnrollment.create({ data: { institutionalRecordId: identity.id, programCode: program.code } });
    const placement = await db.internshipPlacement.create({ data: {
      applicationId: application.id, userId: student.id, kind: 'NON_CURRICULAR', status: 'COMPLETED',
      institutionalRecordId: identity.id, programCode: program.code, reservedAt: new Date('2026-01-01Z'),
      startedAt: new Date('2026-01-02Z'), endedAt: new Date('2026-01-03Z'),
    } });
    const result = await db.internshipEmploymentRevision.create({ data: {
      applicationId: application.id, revision: 1, companyProfileId: a.companyProfile.id,
      actorUserId: a.id, actorRole: 'COMPANY', status: 'NOT_HIRED',
    } });
    const ordinary = ok(await call('/company/profile', a, 'PATCH', { sector: 'Enseñanza', description: 'Descripción QA' },
      { 'X-Company-Profile-Revision': '0' }));
    assert.equal(ordinary.revision, 1);
    assert.equal(ok(await call(adminPath + '/' + approved.id, reviewer)).stale, false);
    const reportPath = '/admin/reports?section=internships&companyProfileId=' + a.companyProfile.id;
    const reportBefore = ok(await call(reportPath, reviewer));
    assert.equal(reportBefore.totals.current.notHired, 1);
    const smtp = scope.mock.method(require('../src/utils/mailer'), 'getMailer', () => {
      throw new Error('SMTP no disponible en la prueba sintética');
    });
    const outcomes = await Promise.all([act(approved.id, reviewer, 'APPROVED'), act(approved.id, alternate, 'APPROVED')]);
    assert.equal(smtp.mock.callCount(), 0);
    const reportAfter = ok(await call(reportPath, reviewer));
    assert.deepEqual(reportAfter.totals, reportBefore.totals);
    assert.deepEqual(outcomes.map((response) => response.status).sort(), [200, 409]);
    const winner = outcomes.find((response) => response.status === 200).data;
    assert.equal(winner.status, 'APPROVED');
    assert.ok([reviewer.id, alternate.id].includes(winner.resolver.id));
    const updated = await own(a);
    assert.deepEqual([updated.companyName, updated.contactName, updated.nif, updated.sector, updated.profileRevision, updated.approvalStatus],
      [approved.proposed.companyName, approved.proposed.contactName, a.companyProfile.nif, 'Enseñanza', 2, 'APPROVED']);
    ok(await cancel(approved.id, a), 409);
    assert.deepEqual(await db.job.findUnique({ where: { id: job.id } }), jobSnapshot);
    assert.deepEqual(await db.jobVersion.findUnique({ where: { id: version.id } }), version);
    assert.deepEqual(await db.application.findUnique({ where: { id: application.id } }), application);
    assert.deepEqual(await db.internshipPlacement.findUnique({ where: { applicationId: application.id } }), placement);
    assert.deepEqual(await db.internshipEmploymentRevision.findUnique({
      where: { applicationId_revision: { applicationId: application.id, revision: 1 } },
    }), result);
  });

  await t.test('rechazo con motivo, cancelación y competencia entre propuestas distintas', async () => {
    const pair = await Promise.all([create(b, proposal({ nif: nif() })), create(b, proposal({ contactName: 'Responsable B actualizado' }))]);
    assert.deepEqual(pair.map((response) => response.status).sort(), [201, 409]);
    refused = pair.find((response) => response.status === 201).data;
    ok(await act(refused.id, reviewer, 'REJECTED', ' '), 400);
    const rejected = ok(await act(refused.id, reviewer, 'REJECTED', 'Verificación legal por completar'));
    assert.equal(rejected.status, 'REJECTED');
    assert.equal(ok(await call(ownerPath + '/' + refused.id, b)).resolutionReason, 'Verificación legal por completar');
    assert.equal((await own(b)).profileRevision, 0);
    ok(await act(refused.id, reviewer, 'APPROVED'), 409);
    const another = ok(await create(b, proposal({ nif: nif() })), 201);
    assert.equal(ok(await cancel(another.id, b)).status, 'CANCELLED');
    ok(await cancel(another.id, b), 409);
    ok(await act(another.id, reviewer, 'APPROVED'), 409);
    const ownHistory = ok(await call(ownerPath, b));
    assert.ok(ownHistory.rows.some((row) => row.id === another.id && row.status === 'CANCELLED'));
    assert.ok(ok(await call(adminPath + '?status=REJECTED', reviewer)).rows.some((row) => row.id === refused.id));
  });

  await t.test('duplicidad, revisión crítica obsoleta y auditoría sin valores sensibles', async () => {
    const original = await own(b);
    const collision = ok(await create(b, proposal({ nif: (await own(a)).nif, companyName: 'Nombre que no debe aplicarse' })), 201);
    const rejection = await act(collision.id, reviewer, 'APPROVED');
    assert.equal(rejection.code, 'IDENTITY_NIF_DUPLICATE');
    ok(rejection, 422);
    assert.deepEqual(await own(b), original);
    ok(await cancel(collision.id, b));

    const distinctNif = nif();
    const validNif = ok(await create(b, proposal({ nif: distinctNif })), 201);
    assert.equal(ok(await act(validNif.id, reviewer, 'APPROVED')).current.nif, distinctNif);
    const stale = ok(await create(b, proposal({ contactName: 'Responsable que no debe aplicarse' }, 1)), 201);
    await db.companyProfile.update({ where: { id: b.companyProfile.id }, data: { contactName: 'Otro valor vigente sintético', profileRevision: 2 } });
    assert.equal((await act(stale.id, reviewer, 'APPROVED')).code, 'IDENTITY_PROFILE_STALE');
    assert.equal(ok(await call(adminPath + '/' + stale.id, reviewer)).stale, true);
    assert.equal((await own(b)).contactName, 'Otro valor vigente sintético');

    const records = await db.notification.findMany({ where: { userId: { in: [a.id, b.id] }, type: 'COMPANY_IDENTITY_CHANGE' } });
    assert.equal(records.length, 3);
    assert.ok(records.every((row) => row.channel === 'IN_APP' && row.deliveryStatus === 'SENT'));
    assert.ok(records.some((row) => row.metadata.status === 'REJECTED'));
    assert.match(JSON.stringify(ok(await call('/notifications', a))), /modificación empresarial fue aprobada/);
    const actions = await db.activityLog.findMany({ where: { userId: { in: [a.id, b.id, reviewer.id, alternate.id, inactive.id] },
      entityName: 'CompanyProfile' } });
    for (const action of ['Solicitud de identidad empresarial creada', 'Solicitud de identidad empresarial cancelada',
      'Identidad empresarial aprobada y aplicada', 'Solicitud de identidad empresarial rechazada', 'Decisión de identidad empresarial sin autorización']) {
      assert.ok(actions.some((item) => item.actionType === action), action);
    }
    for (const raw of [...records.map((row) => row.message + JSON.stringify(row.metadata)), ...actions.map((row) => row.details || '')]) {
      assert.ok(!raw.includes(distinctNif) && !raw.includes(a.companyProfile.nif) && !raw.includes('Verificación legal por completar'));
    }
  });

  await t.test('autorrevisión denegada y dos aprobaciones de NIF compiten sin duplicarlo', async () => {
    const odd = await user('ADMIN', {
      adminProfile: { create: { firstName: 'QA', lastName: 'Cuenta histórica', isActive: true } },
      companyProfile: { create: createProfile('Empresa con asociación histórica QA') },
    });
    const self = await db.companyIdentityChange.create({ data: {
      companyProfileId: odd.companyProfile.id, requestedById: odd.id, requestKey: key(), referenceRevision: 0,
      previous: { companyName: odd.companyProfile.companyName }, proposed: { companyName: 'Cambio propio inválido' }, reason: 'Caso sintético de legado',
    } });
    ok(await act(self.id, odd, 'APPROVED'), 403);
    assert.equal((await own(odd)).companyName, odd.companyProfile.companyName);
    assert.equal((await db.companyIdentityChange.findUnique({ where: { id: self.id } })).status, 'PENDING');
    assert.ok(await db.activityLog.findFirst({ where: { userId: odd.id, actionType: 'Intento rechazado de decidir solicitud propia' } }));

    const c = await company('Empresa concurrente C');
    const d = await company('Empresa concurrente D');
    const legalId = nif();
    const [left, right] = await Promise.all([create(c, proposal({ nif: legalId })), create(d, proposal({ nif: legalId }))]);
    const outcomes = await Promise.all([
      act(ok(left, 201).id, reviewer, 'APPROVED'), act(ok(right, 201).id, alternate, 'APPROVED'),
    ]);
    assert.deepEqual(outcomes.map((response) => response.status).sort(), [200, 422]);
    assert.equal(await db.companyProfile.count({ where: { nif: legalId } }), 1);
  });
});
