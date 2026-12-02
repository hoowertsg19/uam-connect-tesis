'use strict';

const assert = require('node:assert/strict');
const { once } = require('node:events');
const test = require('node:test');
const bcrypt = require('bcryptjs');
const express = require('express');
const jwt = require('jsonwebtoken');

test('T04 autentica por CIF en la misma sesión y conserva el acceso heredado', async (t) => {
  process.env.JWT_SECRET = 't04-synthetic-only-not-for-deployment';
  delete process.env.PARTICIPANT_CIF_LOGIN;
  const password = 'Synthetic-T04-Password!';
  const passwordHash = await bcrypt.hash(password, 12);
  function account(role, cif) {
    return {
      id: role.toLowerCase(), role, email: `${role.toLowerCase()}@example.invalid`, passwordHash,
      approvalStatus: 'APPROVED', verifiedAt: new Date(), emailVerifiedAt: new Date(), authVersion: 7,
      mustChangePassword: false,
      studentProfile: cif ? { cif, firstName: 'Participante', registrationReviewedAt: new Date() } : null,
      companyProfile: role === 'COMPANY' ? { approvalStatus: 'APPROVED' } : null,
      adminProfile: role === 'ADMIN' ? { firstName: 'Administrador' } : null,
    };
  }
  const student = account('STUDENT', '00112233');
  const alumni = account('ALUMNI', '00001234');
  const company = account('COMPANY', '00007777');
  const admin = account('ADMIN', '00008888');
  // Datos de doble titulación sintéticos en la misma identidad. La consulta de login no debe pedirlos.
  student.studentProfile.academicEnrollments = [{ programCode: 'TEST-A' }, { programCode: 'TEST-B' }];
  const accounts = [student, alumni, company, admin];
  const queries = [];
  const sessions = new Map();
  const prismaPath = require.resolve('../src/config/prisma');
  const db = {
    async $transaction(callback) {
      return callback(db);
    },
    async $queryRaw(_query, id) {
      return accounts.filter((user) => user.id === id);
    },
    authSession: {
      async create({ data }) {
        sessions.set(data.id, data);
      },
      async findUnique({ where }) {
        const session = sessions.get(where.id);
        if (!session) return null;
        return { ...session, user: accounts.find(({ id }) => id === session.userId) };
      },
    },
    user: {
      async findUnique(query) {
        queries.push(query);
        const { id, email } = query.where;
        return accounts.find((user) => user.id === id || user.email === email) ?? null;
      },
      async findFirst(query) {
        queries.push(query);
        assert.deepEqual(query.where.role.in, ['STUDENT', 'ALUMNI']);
        assert.deepEqual(Object.keys(query.where.studentProfile.is), ['cif']);
        assert.deepEqual(Object.keys(query.include.studentProfile.select),
          ['firstName', 'lastName', 'registrationReviewedAt']);
        return accounts.find((user) => query.where.role.in.includes(user.role) &&
          user.studentProfile?.cif === query.where.studentProfile.is.cif) ?? null;
      },
    },
  };
  require.cache[prismaPath] = { id: prismaPath, filename: prismaPath, loaded: true, exports: db };
  const security = require('../src/services/securityChallengeService');
  const resetEmails = [];
  t.mock.method(security, 'issueReset', async (email) => resetEmails.push(email));

  const app = express();
  app.use(express.json());
  app.use('/api/auth', require('../src/routes/authRoutes'));
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(async () => {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
    delete require.cache[prismaPath];
    delete process.env.PARTICIPANT_CIF_LOGIN;
  });
  const base = `http://127.0.0.1:${server.address().port}/api/auth`;
  async function post(path, body) {
    const res = await fetch(base + path, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    });
    return { status: res.status, json: await res.json() };
  }
  const login = (body) => post('/login', { password, ...body });
  const me = (token) => fetch(base + '/me', { headers: { Authorization: 'Bearer ' + token } });
  let cifToken;

  await t.test('capacidad apagada rechaza CIF sin consultar el padrón ni las cuentas', async () => {
    const result = await login({ cif: student.studentProfile.cif });
    assert.equal(result.status, 403);
    assert.equal(result.json.code, 'CIF_LOGIN_DISABLED');
    assert.equal(queries.length, 0);
  });

  await t.test('correo de estudiante, empresa y administración mantienen su contrato', async () => {
    for (const user of [student, company, admin]) {
      const result = await login({ email: user.email });
      assert.equal(result.status, 200);
      assert.equal(result.json.data.user.id, user.id);
      const claims = jwt.verify(result.json.data.token, process.env.JWT_SECRET);
      assert.equal(claims.role, user.role);
      assert.equal(claims.authVersion, 7);
    }
  });

  process.env.PARTICIPANT_CIF_LOGIN = 'true';
  await t.test('CIF con ceros iniciales autentica estudiantes y egresados sin escoger carrera', async () => {
    for (const user of [student, alumni]) {
      const result = await login({ cif: user.studentProfile.cif });
      assert.equal(result.status, 200);
      assert.equal(result.json.data.user.id, user.id);
      assert.equal(result.json.data.user.role, user.role);
      assert.equal('cif' in result.json.data.user, false);
      assert.equal('academicEnrollments' in result.json.data.user, false);
      if (user === student) cifToken = result.json.data.token;
    }
    assert.equal((await me(cifToken)).status, 200);
  });

  await t.test('CIF inválido o identificadores ambiguos se rechazan antes de consultar cuentas', async () => {
    const before = queries.length;
    for (const body of [{ cif: 112233 }, { cif: '1234567' }, { cif: '00112233\n' },
      { cif: '00112233', email: student.email }, { cif: '00112233', password: {} }]) {
      assert.equal((await login(body)).status, 400);
    }
    assert.equal(queries.length, before);
  });

  await t.test('CIF inexistente, contraseña incorrecta y roles ajenos tienen el mismo 401', async () => {
    const expected = await login({ cif: '99998888' });
    assert.equal(expected.status, 401);
    assert.deepEqual(await login({ cif: student.studentProfile.cif, password: 'incorrecta' }), expected);
    assert.deepEqual(await login({ cif: company.studentProfile.cif }), expected);
    assert.deepEqual(await login({ cif: admin.studentProfile.cif }), expected);
  });

  await t.test('los tokens por CIF respetan expiración y revocación', async () => {
    const now = Math.floor(Date.now() / 1000);
    const expired = jwt.sign({ ...jwt.decode(cifToken), iat: now - 60, exp: now - 1 }, process.env.JWT_SECRET);
    const expiration = await me(expired);
    assert.equal(expiration.status, 401);
    assert.equal((await expiration.json()).code, 'TOKEN_EXPIRED');
    student.authVersion += 1;
    const revoked = await me(cifToken);
    assert.equal(revoked.status, 401);
    assert.equal((await revoked.json()).code, 'SESSION_REVOKED');
    const fresh = await login({ cif: student.studentProfile.cif });
    assert.equal((await me(fresh.json.data.token)).status, 200);
  });

  await t.test('la recuperación por correo conserva su respuesta uniforme', async () => {
    const known = await post('/forgot-password', { email: student.email });
    assert.equal(known.status, 200);
    assert.deepEqual(await post('/forgot-password', { email: 'unknown@example.invalid' }), known);
    assert.deepEqual(resetEmails, [student.email, 'unknown@example.invalid']);
    assert.equal((await post('/forgot-password', { cif: student.studentProfile.cif })).status, 400);
  });

  await t.test('el presupuesto de intentos vale también para CIF inexistentes', async () => {
    const cif = '99991111';
    for (let attempt = 0; attempt < 10; attempt += 1) {
      assert.equal((await login({ cif })).status, 401);
    }
    const before = queries.length;
    const limited = await login({ cif });
    assert.equal(limited.status, 429);
    assert.equal(limited.json.code, 'RATE_LIMITED');
    assert.equal(queries.length, before);
  });
});
