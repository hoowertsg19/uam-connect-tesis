
'use strict';
const assert = require('node:assert/strict');
const test = require('node:test');
const pilot = require('../src/config/academicPilot');
const { getPrivacyPolicy } = require('../src/services/privacyPolicy');
const { createMailer } = require('../src/utils/mailer');
const { createNotificationOutboxService } = require('../src/services/notificationOutboxService');

const student = { role: 'STUDENT', email: 'demo-uam-student@uamv.edu.ni', cif: '00990001', recipient: 'authorized@example.test' };
const admin = { role: 'ADMIN', email: 'academic-admin@example.test' };
const company = { role: 'COMPANY', email: 'demo-uam-company@example.test', nif: 'DEMO-UAM-TEST', recipient: student.recipient };
const identities = [student, company];
const date = new Date('2026-11-27T15:32:40.000Z');
const cutoff = '2026-11-27T15:00:00.000Z';
const env = {
  UAM_ACADEMIC_PILOT: 'true',
  UAM_PILOT_IDENTITIES: JSON.stringify(identities),
  UAM_PILOT_OPERATOR_EMAIL: admin.email,
  R2_ACCOUNT_ID: '59abcc16821adc10117469dd29b208b5',
  UAM_PILOT_REGISTRATION_ENABLED: 'true',
  UAM_PILOT_MAIL_CUTOVER: cutoff,
  DATABASE_URL: 'postgresql://web01_runtime.yhpazjiaunwhtyvlhgcs@aws-1-us-west-2.pooler.supabase.com:6543/postgres?sslmode=verify-full',
  CV_STORAGE_DRIVER: 'r2',
  IMAGE_STORAGE_PROVIDER: 'r2',
  R2_DOCUMENT_BUCKET: 'uam-connect-private',
  R2_PRIVATE_BUCKET: 'uam-connect-private',
  R2_PUBLIC_BUCKET: 'uam-connect-public',
  FRONTEND_URL: 'https://web.example.test',
  PRIVACY_POLICY_APPROVED: 'false',
  PRIVACY_POLICY_VERSION: 'academic-pilot-2026',
  PRIVACY_RESPONSIBLE: 'Coordinación de demostración',
  PRIVACY_CONTACT_EMAIL: 'privacy@example.test',
  PRIVACY_PURPOSE: 'Validación del piloto académico',
  PRIVACY_NOTICE_TEXT: 'Este es un piloto académico y sólo admite datos sintéticos. La finalidad es validar los recorridos de la demostración académica.',
  PRIVACY_RETENTION_DAYS: '7',
  MAIL_MODE: 'smtp',
  SMTP_HOST: 'smtp.gmail.com',
  SMTP_PORT: '465',
  SMTP_USER: 'sender@example.test',
  SMTP_PASS: 'fixture-only',
};

test('the pilot requires the original verified runtime and keeps institutional approval off', () => {
  assert.doesNotThrow(() => pilot.assertRuntime(env));
  for (const override of [
    { DATABASE_URL: env.DATABASE_URL.replace('/postgres', '/uam_academic_pilot') },
    { DATABASE_URL: env.DATABASE_URL.replace('web01_runtime', 'postgres') },
    { DATABASE_URL: env.DATABASE_URL.replace('verify-full', 'require') },
    { R2_DOCUMENT_BUCKET: 'uam-connect-pilot-private' },
    { PRIVACY_POLICY_APPROVED: 'true' },
    { UAM_PILOT_OPERATOR_EMAIL: student.email },
    { UAM_PILOT_IDENTITIES: JSON.stringify([admin]) },
  ]) assert.throws(() => pilot.assertRuntime({ ...env, ...override }), /^Error: ACADEMIC_PILOT_/);
});

test('pilot access binds a role, a permitted email and exact synthetic identity', () => {
  assert.equal(pilot.matchesRegistration(student, env), true);
  assert.equal(pilot.allowsCifLookup(student.cif, env), true);
  assert.equal(pilot.matchesRegistration({ ...student, role: 'ALUMNI' }, env), false);
  assert.equal(pilot.matchesRegistration({ ...student, cif: '00009230' }, env), false);
  assert.equal(pilot.matchesRegistration({ ...student, email: 'intruder@uamv.edu.ni' }, env), false);
  assert.equal(pilot.allowsAccount({ ...student, role: 'ADMIN' }, env), false);
  assert.equal(pilot.allowsAccount(student, { ...env, UAM_PILOT_IDENTITIES: JSON.stringify([admin]) }), false);
  assert.equal(pilot.allowsAccount({ role: 'STUDENT', email: 'legado@uamv.edu.ni' }, env), true);
  assert.equal(pilot.allowsAccount(student, {}), false);
  assert.equal(pilot.mayOperate(admin, env), true);
  assert.equal(pilot.mayOperate({ ...admin, email: 'other@example.test' }, env), false);
  assert.equal(pilot.allowsCifLookup(student.cif, { ...env, UAM_PILOT_IDENTITIES: '[' }), false);
  assert.equal(pilot.matchesRegistration(company, env), true);
  assert.equal(pilot.matchesRegistration({ ...company, nif: 'DEMO-UAM-OTHER' }, env), false);
});

test('privacy differentiates academic consent from institutional approval', () => {
  assert.deepEqual([getPrivacyPolicy(env).status, getPrivacyPolicy(env).registrationAvailable], ['academic-pilot', true]);
  assert.equal(getPrivacyPolicy({ ...env, UAM_PILOT_REGISTRATION_ENABLED: 'false' }).registrationAvailable, false);
  assert.equal(getPrivacyPolicy({ ...env, PRIVACY_POLICY_VERSION: 'policy-prod-2026' }).registrationAvailable, false);
  assert.equal(getPrivacyPolicy({ ...env, UAM_PILOT_IDENTITIES: '[]' }).registrationAvailable, false);
  assert.equal(getPrivacyPolicy({ ...env, UAM_ACADEMIC_PILOT: 'false' }).registrationAvailable, false);
});

test('SMTP maps a synthetic identity only to a preapproved inbox', async () => {
  const calls = [];
  const mailer = createMailer({ env, createTransport(options) {
    assert.equal(options.secure, true);
    return { sendMail: async message => calls.push(message) };
  } });
  await mailer.sendMail({ to: student.email, subject: 'synthetic' });
  assert.deepEqual(calls.map(item => [item.to, item.from]), [[student.recipient, env.SMTP_USER]]);
  for (const invalid of [
    { to: student.recipient }, { to: admin.email }, { to: student.email, bcc: 'external@example.test' },
    { to: student.email, envelope: { to: 'external@example.test' } },
    { to: [student.email] }, { to: student.email + ', external@example.test' },
  ]) await assert.rejects(mailer.sendMail(invalid), { code: 'PILOT_MAIL_RECIPIENT_FORBIDDEN' });
  assert.equal(calls.length, 1);
  assert.equal(createMailer({ env: { ...env, UAM_PILOT_MAIL_CUTOVER: '' } }).ready, false);
});

test('outbox preserves terminal history and consumes no stale OTP deliveries', async () => {
  const sentAt = new Date('2026-11-27T15:31:00.000Z');
  const challenge = { userId: 'person', consumedAt: null, sentAt, expiresAt: new Date(+date + 15000), attempts: 0 };
  const item = { id: 'notice', userId: 'person', recipient: student.email, eventKey: 'SECURITY:EMAIL:challenge:' + sentAt.toISOString(),
    createdAt: sentAt, lockedUntil: new Date(+date + 1000), attempts: 1, metadata: { securityPayload: {} } };
  for (const [row, state, expected] of [
    [{ ...item }, challenge, null],
    [{ ...item, recipient: 'outsider@example.test' }, challenge, 'PILOT_MAIL_RECIPIENT_FORBIDDEN'],
    [{ ...item, createdAt: new Date(+new Date(cutoff) - 1) }, challenge, 'PILOT_MAIL_BEFORE_CUTOVER'],
    [item, { ...challenge, consumedAt: date }, 'PILOT_OTP_STALE'],
    [item, { ...challenge, expiresAt: date }, 'PILOT_OTP_STALE'],
    [item, { ...challenge, sentAt: date }, 'PILOT_OTP_STALE'],
    [item, { ...challenge, attempts: 5 }, 'PILOT_OTP_STALE'],
    [item, { ...challenge, userId: 'other-user' }, 'PILOT_OTP_STALE'],
  ]) {
    let final;
    let sent = 0;
    const db = {
      notification: { updateMany: async ({ where, data }) => { if (where.id) final = data; return { count: 1 }; } },
      $transaction: async callback => callback({ $queryRaw: async () => [row] }),
      emailVerificationChallenge: { findUnique: async () => state },
    };
    const outbox = createNotificationOutboxService({
      db, now: () => date, env,
      mailer: { ready: true, sendMail: async () => { sent++; } },
      decryptSecurityMail: () => ({ templateId: 'verify-email', code: '123456', audience: 'STUDENT' }),
    });
    const [result] = await outbox.flushPendingEmails();
    assert.equal(result.status, expected ? 'FAILED' : 'SENT');
    assert.equal(final.lastError, expected);
    assert.equal(Object.hasOwn(final.metadata, 'securityPayload'), false);
    assert.equal(sent, expected ? 0 : 1);
  }
});

test('the pilot cannot connect a historical application, participant or employer to synthetic work', async () => {
  const legacyStudent = { role: 'STUDENT', email: 'historico@uamv.edu.ni' };
  const legacyCompany = { role: 'COMPANY', email: 'historica@example.test' };
  const db = (user, employer) => ({
    user: { findUnique: async () => user },
    companyProfile: { findUnique: async () => ({ user: employer }) },
  });
  await pilot.assertApplicationScope(db(student, company), 'subject', 'company', { env, requirePilot: true });
  await pilot.assertApplicationScope(db(legacyStudent, legacyCompany), 'subject', 'company', { env });
  for (const pair of [[student, legacyCompany], [legacyStudent, company], [legacyStudent, legacyCompany]]) {
    await assert.rejects(pilot.assertApplicationScope(db(...pair), 'subject', 'company', { env, requirePilot: true }),
      { code: 'PILOT_SCOPE_FORBIDDEN' });
  }
});

test('PA-01 reserva el RUC de VUCEN al par exacto de la empresa ficticia', () => {
  const fixture = { ...company, email: 'demo-uam-company-b@example.test', nif: 'J0000000000000' };
  const config = rows => ({ ...env, UAM_PILOT_IDENTITIES: JSON.stringify(rows) });
  const allowed = config([student, company, fixture]);
  assert.equal(pilot.matchesRegistration(fixture, allowed), true);
  assert.equal(pilot.recipientFor(fixture.email, allowed), fixture.recipient);
  assert.equal(pilot.matchesRegistration({ ...fixture, nif: 'J0000000000001' }, allowed), false);
  const other = { ...fixture, email: 'demo-uam-other@example.test' };
  assert.equal(pilot.matchesRegistration(other, config([other])), false);
  assert.equal(pilot.matchesRegistration(fixture, config([company])), false);
});
