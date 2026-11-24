'use strict';

const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { createHash, randomBytes } = require('node:crypto');
const { once } = require('node:events');
const path = require('node:path');
const test = require('node:test');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const DAY = 86400000;
const password = 'Inicio-Sec02-2026!';
const isolated = process.env.RUN_DATABASE_TESTS === '1' && process.env.TEST_DATABASE_URL;

async function startBackend(t, serverless = false) {
  const processCode = serverless
    ? 'const server = require("node:http").createServer(require("./api/uam-entry")).listen(0, "127.0.0.1", () => process.send(server.address().port));'
    : 'const server = require("./src/index").listen(0, "127.0.0.1", () => process.send(server.address().port));';
  const child = spawn(process.execPath, ['-e', processCode], {
    cwd: path.resolve(__dirname, '..'),
    stdio: ['ignore', 'ignore', 'ignore', 'ipc'],
    env: {
      ...process.env, AUTH_RATE_LIMIT_MAX: '500',
      ...(serverless && {
        UAM_SERVERLESS: '1', CV_STORAGE_DRIVER: 'r2', IMAGE_STORAGE_PROVIDER: 'r2',
        PRIVACY_POLICY_APPROVED: 'false', PRIVATE_PERSONAL_PROFILE_ENABLED: 'false',
        UAM_CRON_SECRET: randomBytes(48).toString('hex'),
      }),
    },
  });
  const exit = once(child, 'exit');
  const stop = async () => {
    if (child.exitCode === null && child.signalCode === null) child.kill();
    await exit;
  };
  t.after(stop);
  const port = await Promise.race([
    once(child, 'message').then(([message]) => message),
    exit.then(([code]) => { throw new Error('El backend de pruebas no inició (' + code + ').'); }),
  ]);
  return { origin: 'http://127.0.0.1:' + port + '/api/auth', stop };
}

async function http(origin, route, { method = 'GET', body, token } = {}) {
  const res = await fetch(origin + route, {
    method,
    headers: {
      ...(body && { 'Content-Type': 'application/json' }),
      ...(token && { Authorization: 'Bearer ' + token }),
    },
    ...(body && { body: JSON.stringify(body) }),
  });
  return { status: res.status, headers: res.headers, json: await res.json() };
}

function expectCode(result, status, code) {
  assert.equal(result.status, status, result.json.message);
  assert.equal(result.json.code, code);
}

function expiredAccess(token) {
  const { exp, iat, ...claims } = jwt.decode(token);
  return jwt.sign({ ...claims, iat: iat - 901 }, process.env.JWT_SECRET, {
    algorithm: 'HS256', expiresIn: 900,
  });
}

test('SEC-02 sesiones revocables y renovación en dos instancias con PostgreSQL', { skip: !isolated }, async (t) => {
  const url = new URL(process.env.TEST_DATABASE_URL);
  assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(url.hostname));
  assert.match(url.pathname, /^\/uam_test_[a-z0-9_]+$/);
  assert.equal(process.env.DATABASE_URL, process.env.TEST_DATABASE_URL);
  const db = require('../src/config/prisma');
  t.after(() => db.$disconnect());
  const [first, second] = await Promise.all([startBackend(t), startBackend(t)]);
  const { origin: a } = first;
  const { origin: b } = second;
  const account = await db.user.create({
    data: { email: 'admin.sec02@example.invalid', passwordHash: await bcrypt.hash(password, 4), role: 'ADMIN' },
  });
  const login = async (origin = a, withPassword = password) => {
    const { status, headers, json } = await http(origin, '/login', {
      method: 'POST', body: { email: account.email, password: withPassword },
    });
    assert.equal(status, 200, json.message);
    assert.match(headers.get('cache-control'), /no-store/);
    return json.data;
  };
  const refresh = (origin, refreshToken, token) => http(origin, '/refresh', { method: 'POST', body: { refreshToken }, token });
  const me = (origin, token) => http(origin, '/me', { token });
  const logout = (origin, { token, refreshToken } = {}) =>
    http(origin, '/logout', { method: 'POST', token, body: refreshToken && { refreshToken } });
  const row = (id) => db.authSession.findUniqueOrThrow({ where: { id }, include: { refreshTokens: true } });
  const hash = (value) => createHash('sha256').update(value).digest('hex');
  const sid = (data) => jwt.decode(data.token).sid;

  await t.test('emisión, contrato de 15 minutos y almacenamiento de hashes', async () => {
    const pair = await login();
    const claims = jwt.verify(pair.token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
    assert.equal(claims.exp - claims.iat, 900);
    assert.equal(claims.userId, account.id);
    assert.equal(claims.authVersion, account.authVersion);
    assert.equal(claims.role, 'ADMIN');
    assert.match(pair.refreshToken, /^[A-Za-z0-9_-]{43}$/);
    const session = await row(claims.sid);
    assert.equal(+session.absoluteExpiresAt - +session.createdAt, 30 * DAY);
    assert.equal(+session.idleExpiresAt - +session.createdAt, 7 * DAY);
    assert.equal(session.refreshTokens.length, 1);
    assert.equal(session.refreshTokens[0].tokenHash, hash(pair.refreshToken));
    assert.equal(session.refreshTokens[0].consumedAt, null);
    assert.equal((await me(b, pair.token)).status, 200);
  });

  await t.test('JWT vencido permite renovar, JWT legado y renovación desconocida se rechazan', async () => {
    const pair = await login();
    expectCode(await me(a, expiredAccess(pair.token)), 401, 'TOKEN_EXPIRED');
    const legacy = jwt.sign({ userId: account.id, role: account.role, authVersion: 0 }, process.env.JWT_SECRET, { expiresIn: '1d' });
    expectCode(await me(a, legacy), 401, 'INVALID_SESSION');
    expectCode(await refresh(b, randomBytes(32).toString('base64url')), 401, 'INVALID_SESSION');
    expectCode(await refresh(a, { token: pair.refreshToken }), 401, 'INVALID_SESSION');
    const renewed = await refresh(b, pair.refreshToken);
    assert.equal(renewed.status, 200);
    assert.match(renewed.headers.get('cache-control'), /no-store/);
    assert.notEqual(renewed.json.data.token, pair.token);
    assert.notEqual(renewed.json.data.refreshToken, pair.refreshToken);
    assert.equal(sid(renewed.json.data), sid(pair));
    assert.equal((await me(a, renewed.json.data.token)).status, 200);
  });

  await t.test('renovación concurrente concede un único sucesor y la repetición tardía revoca la familia', async () => {
    const pair = await login(a);
    const sibling = await login(b);
    assert.notEqual(sid(sibling), sid(pair));
    const results = await Promise.all([refresh(a, pair.refreshToken), refresh(b, pair.refreshToken)]);
    const accepted = results.find(result => result.status === 200);
    const conflicted = results.find(result => result.status === 409);
    assert.ok(accepted && conflicted, 'Una sola renovación y un conflicto han de completarse.');
    expectCode(conflicted, 409, 'REFRESH_IN_PROGRESS');
    assert.equal(conflicted.json.data, null);
    const next = await refresh(a, accepted.json.data.refreshToken);
    assert.equal(next.status, 200);
    const before = await row(sid(pair));
    assert.equal(before.refreshTokens.length, 3);
    assert.equal(before.refreshTokens.filter(entry => !entry.consumedAt).length, 1);
    await db.authRefreshToken.update({ where: { tokenHash: hash(pair.refreshToken) }, data: { consumedAt: new Date(Date.now() - 60000) } });
    expectCode(await refresh(b, pair.refreshToken), 401, 'SESSION_REVOKED');
    assert.ok((await row(sid(pair))).revokedAt);
    expectCode(await me(b, next.json.data.token), 401, 'SESSION_REVOKED');
    expectCode(await refresh(a, next.json.data.refreshToken), 401, 'SESSION_REVOKED');
    assert.equal((await me(a, sibling.token)).status, 200);
  });

  await t.test('inactividad vence a los siete días y la renovación respeta el límite absoluto', async () => {
    const idle = await login();
    const past = new Date(Date.now() - 60000);
    await db.authSession.update({
      where: { id: sid(idle) }, data: { createdAt: new Date(+past - 7 * DAY), idleExpiresAt: past },
    });
    expectCode(await me(b, idle.token), 401, 'SESSION_REVOKED');
    expectCode(await refresh(a, idle.refreshToken), 401, 'SESSION_REVOKED');

    const capped = await login();
    const cutoff = new Date(Date.now() + 60000);
    await db.authSession.update({
      where: { id: sid(capped) }, data: { absoluteExpiresAt: cutoff, idleExpiresAt: new Date(+cutoff - 30000) },
    });
    const renewed = await refresh(b, capped.refreshToken);
    assert.equal(renewed.status, 200);
    const renewedRow = await row(sid(capped));
    assert.equal(+renewedRow.idleExpiresAt, +cutoff);
    assert.equal(+renewedRow.absoluteExpiresAt, +cutoff);
    await db.authSession.update({
      where: { id: sid(capped) }, data: { createdAt: new Date(+past - 30 * DAY), absoluteExpiresAt: past, idleExpiresAt: past },
    });
    expectCode(await refresh(a, renewed.json.data.refreshToken), 401, 'SESSION_REVOKED');
  });

  await t.test('cierre individual propaga revocación entre instancias y funciona tras expirar el JWT', async () => {
    const left = await login();
    const right = await login(b);
    assert.equal((await logout(a, { token: left.token })).status, 200);
    expectCode(await me(b, left.token), 401, 'SESSION_REVOKED');
    expectCode(await refresh(b, left.refreshToken), 401, 'SESSION_REVOKED');
    assert.equal((await me(a, right.token)).status, 200);
    assert.equal((await logout(b, { token: expiredAccess(right.token), refreshToken: right.refreshToken })).status, 200);
    expectCode(await me(a, right.token), 401, 'SESSION_REVOKED');
  });

  await t.test('las credenciales alteradas o de sesiones distintas no se pueden combinar', async () => {
    const left = await login();
    const right = await login(b);
    expectCode(await refresh(a, right.refreshToken, left.token), 401, 'INVALID_SESSION');
    expectCode(await logout(a, { token: expiredAccess(left.token), refreshToken: right.refreshToken }), 401, 'INVALID_SESSION');
    expectCode(await logout(b, { token: right.token, refreshToken: left.refreshToken }), 401, 'INVALID_SESSION');
    const [header, payload, signature] = left.token.split('.');
    const alteredSignature = (signature[0] === 'A' ? 'B' : 'A') + signature.slice(1);
    const forgedAccess = [header, payload, alteredSignature].join('.');
    expectCode(await me(b, forgedAccess), 401, 'INVALID_SESSION');
    expectCode(await refresh(b, left.refreshToken, forgedAccess), 401, 'INVALID_SESSION');
    const alteredRefresh = (left.refreshToken[0] === 'A' ? 'B' : 'A') + left.refreshToken.slice(1);
    expectCode(await refresh(b, alteredRefresh), 401, 'INVALID_SESSION');
    assert.equal((await me(b, right.token)).status, 200);
    assert.equal((await refresh(b, left.refreshToken, expiredAccess(left.token))).status, 200);
  });

  await t.test('la renovación conserva el rol y las restricciones de empresa', async () => {
    const company = await db.user.create({ data: {
      email: 'empresa.sec02@example.invalid',
      passwordHash: await bcrypt.hash(password, 4),
      role: 'COMPANY',
      companyProfile: { create: {
        companyName: 'Empresa sintética', contactName: 'Pruebas', nif: 'sec02',
        sector: 'Tecnología', phone: '00000000', location: 'Managua', approvalStatus: 'APPROVED',
        operationStatus: 'SUSPENDED',
      } },
    } });
    const signedIn = await http(a, '/login', { method: 'POST', body: { email: company.email, password } });
    assert.equal(signedIn.status, 200);
    const renewed = await refresh(b, signedIn.json.data.refreshToken);
    assert.equal(renewed.status, 200);
    const pair = renewed.json.data;
    assert.equal(jwt.decode(pair.token).role, 'COMPANY');
    expectCode(await http(b.replace(/\/auth$/, ''), '/company/dashboard', { token: pair.token }), 403, 'COMPANY_SUSPENDED');
    assert.equal((await http(a.replace(/\/auth$/, ''), '/company/operation-status', { token: pair.token })).status, 200);
    await db.companyProfile.update({ where: { userId: company.id }, data: { operationStatus: 'ENABLED' } });
    assert.equal((await http(b.replace(/\/auth$/, ''), '/admin/dashboard-stats', { token: pair.token })).status, 403);
    await db.user.update({ where: { id: company.id }, data: { role: 'STUDENT' } });
    expectCode(await me(a, pair.token), 401, 'SESSION_REVOKED');
    expectCode(await refresh(b, pair.refreshToken), 401, 'SESSION_REVOKED');
  });

  await t.test('el mantenimiento depura sesiones vencidas y sus tokens sin tocar sesiones vigentes', async () => {
    const idle = await login();
    const current = await login();
    const old = new Date(Date.now() - 40 * DAY);
    const absolute = new Date(Date.now() - 8 * DAY);
    await db.authSession.update({
      where: { id: sid(idle) },
      data: { createdAt: old, idleExpiresAt: absolute, absoluteExpiresAt: absolute },
    });
    const { pruneExpiredSessions } = require('../src/services/authSessionService');
    assert.equal(await pruneExpiredSessions(db), 1);
    assert.equal(await db.authSession.findUnique({ where: { id: sid(idle) } }), null);
    assert.equal(await db.authRefreshToken.count({ where: { sessionId: sid(idle) } }), 0);
    assert.equal((await me(a, current.token)).status, 200);
  });

  await t.test('reiniciar ambas instancias conserva sesiones y antecedentes de rotación', async () => {
    const pair = await login(a);
    const rotated = await refresh(b, pair.refreshToken);
    assert.equal(rotated.status, 200);
    await Promise.all([first.stop(), second.stop()]);
    const { origin: restarted } = await startBackend(t);
    assert.equal((await me(restarted, rotated.json.data.token)).status, 200);
    const next = await refresh(restarted, rotated.json.data.refreshToken);
    assert.equal(next.status, 200);
    await db.authRefreshToken.update({
      where: { tokenHash: hash(pair.refreshToken) }, data: { consumedAt: new Date(Date.now() - 60000) },
    });
    expectCode(await refresh(restarted, pair.refreshToken), 401, 'SESSION_REVOKED');
    expectCode(await me(restarted, next.json.data.token), 401, 'SESSION_REVOKED');
  });

  await t.test('la entrada serverless comparte las sesiones persistidas del servidor Express', async () => {
    const { origin } = await startBackend(t, true);
    const { origin: regular } = await startBackend(t);
    const pair = await login(origin);
    assert.equal((await me(regular, pair.token)).status, 200);
    const renewed = await refresh(regular, pair.refreshToken, pair.token);
    assert.equal(renewed.status, 200);
    assert.equal((await logout(origin, { token: renewed.json.data.token })).status, 200);
    expectCode(await me(regular, renewed.json.data.token), 401, 'SESSION_REVOKED');
  });

  await t.test('el cambio de contraseña invalida acceso y renovación de todos los dispositivos', async () => {
    const [{ origin: running }, { origin: other }] = await Promise.all([startBackend(t), startBackend(t)]);
    const left = await login(running);
    const right = await login(other);
    const replacement = 'Reemplazo-Sec02-2026!';
    const changed = await http(other, '/update-password', {
      method: 'PATCH', token: right.token, body: { currentPassword: password, newPassword: replacement },
    });
    assert.equal(changed.status, 200, changed.json.message);
    for (const credentials of [left, right]) {
      expectCode(await refresh(running, credentials.refreshToken), 401, 'SESSION_REVOKED');
      expectCode(await me(other, credentials.token), 401, 'SESSION_REVOKED');
    }
    assert.equal((await me(running, (await login(other, replacement)).token)).status, 200);
  });
});
