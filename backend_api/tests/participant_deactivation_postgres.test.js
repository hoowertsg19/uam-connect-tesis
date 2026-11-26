'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcryptjs');
const { once } = require('node:events');
const { createSession } = require('../src/services/authSessionService');

test('desactivación administrativa por CIF revoca estudiantes y egresados y conserva su historial', {
  skip: process.env.RUN_DATABASE_TESTS !== '1',
  timeout: 45000,
}, async t => {
  const url = new URL(process.env.TEST_DATABASE_URL);
  assert.equal(url.hostname, '127.0.0.1');
  assert.notEqual(url.port, '5432');
  assert.match(url.pathname, /^\/uam_test_[a-z0-9_]+$/);
  assert.equal(url.href, process.env.DATABASE_URL);
  process.env.PARTICIPANT_CIF_LOGIN = 'true';
  process.env.AUTH_RATE_LIMIT_MAX = '100';
  const db = require('../src/config/prisma');
  t.after(() => db.$disconnect());
  const server = require('../src/index').listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  const origin = 'http://127.0.0.1:' + server.address().port + '/api';
  const password = 'Sintetica-Pa06!2026';
  const passwordHash = await bcrypt.hash(password, 4);
  const date = new Date();
  const account = (role, tag, extra = {}) => db.user.create({
    data: { email: tag + '@example.invalid', role, passwordHash, ...extra },
  });
  const participant = (role, cif, approvalStatus = 'APPROVED') => account(role, 'persona-' + cif, {
    approvalStatus, verifiedAt: approvalStatus === 'APPROVED' ? date : null,
    emailVerifiedAt: date,
    studentProfile: { create: { cif, firstName: 'Prueba', lastName: 'Sintética', major: 'Sistemas', registrationReviewedAt: date } },
  });
  const admin = await account('ADMIN', 'pa06-admin');
  const student = await participant('STUDENT', '00013101');
  const alumni = await participant('ALUMNI', '00013102');
  const pending = await participant('ALUMNI', '00013103', 'PENDING');
  const company = await account('COMPANY', 'pa06-company', {
    companyProfile: { create: {
      companyName: 'Empresa QA', contactName: 'Contacto QA', nif: 'QA13101',
      sector: 'Tecnología y Software', phone: '88887777', location: 'Managua', approvalStatus: 'APPROVED',
    } },
  });
  const companyProfile = await db.companyProfile.findUniqueOrThrow({ where: { userId: company.id } });
  const job = await db.job.create({
    data: { companyProfileId: companyProfile.id, title: 'Vacante QA', description: 'Vacante sintética', status: 'OPEN' },
  });
  const application = await db.application.create({ data: { userId: student.id, jobId: job.id } });
  assert.ok(application.id);

  async function call(route, status, { method = 'GET', token, body } = {}) {
    const response = await fetch(origin + route, {
      method,
      headers: {
        ...(token && { Authorization: 'Bearer ' + token }),
        ...(body && { 'Content-Type': 'application/json' }),
      },
      ...(body && { body: JSON.stringify(body) }),
    });
    const result = await response.json();
    assert.equal(response.status, status, result.message);
    return result;
  }
  const login = (identifier, status = 200) => call('/auth/login', status, {
    method: 'POST', body: { ...identifier, password },
  });
  const { token: adminToken } = (await login({ email: admin.email })).data;
  const { token: pendingToken } = (await login({ email: pending.email })).data;
  const pendingSelf = (await call('/auth/me', 200, { token: pendingToken })).data;
  assert.equal(pendingSelf.approvalStatus, 'PENDING');

  for (const [person, cif] of [[student, '00013101'], [alumni, '00013102']]) {
    const session = (await login({ email: person.email })).data;
    const second = (await login({ cif })).data;
    const deactivate = (token, confirmation, status) => call('/admin/participants/' + person.id + '/deactivate', status, {
      method: 'POST', token, body: { cif: confirmation },
    });
    await deactivate(undefined, cif, 401);
    await deactivate(pendingToken, cif, 403);
    await deactivate(adminToken, Number(cif), 400);
    await deactivate(adminToken, '00099999', 404);
    const found = (await call('/admin/participants?search=' + cif, 200, { token: adminToken })).data;
    assert.equal(found.length, 1);
    assert.equal(found[0].id, person.id);
    assert.equal(found[0].deactivatedAt, null);

    const result = await deactivate(adminToken, cif, 200);
    assert.ok(result.data.deactivatedAt);
    const replay = await deactivate(adminToken, cif, 200);
    assert.equal(replay.data.deactivatedAt, result.data.deactivatedAt);
    for (const { token, refreshToken } of [session, second]) {
      assert.equal((await call('/auth/me', 401, { token })).code, 'SESSION_REVOKED');
      const refresh = await call('/auth/refresh', 401, { method: 'POST', body: { refreshToken } });
      assert.equal(refresh.code, 'SESSION_REVOKED');
    }
    await login({ email: person.email }, 401);
    await login({ cif }, 401);
    assert.equal(await createSession(db, person), null, 'selección de usuario anterior al corte');
    const persisted = await db.user.findUniqueOrThrow({
      where: { id: person.id }, include: { studentProfile: true, authSessions: { include: { refreshTokens: true } } },
    });
    assert.equal(persisted.authVersion, person.authVersion + 1);
    assert.equal(persisted.approvalStatus, person.approvalStatus);
    assert.deepEqual(persisted.verifiedAt, person.verifiedAt);
    assert.equal(persisted.studentProfile.cif, cif);
    assert.equal(persisted.authSessions.length, 2);
    assert.ok(persisted.authSessions.every(active => active.revokedAt &&
      active.refreshTokens.every(credential => credential.consumedAt)));
    const audit = await db.activityLog.findMany({
      where: { userId: admin.id, subjectUserId: person.id, actionType: 'Cuenta de participante desactivada' },
    });
    assert.equal(audit.length, 1);
    assert.equal(audit[0].details, null);
  }
  const history = await db.application.findUniqueOrThrow({ where: { id: application.id } });
  assert.equal(history.status, application.status);
  await call('/auth/me', 200, { token: pendingToken });
});
