
'use strict';
const assert = require('node:assert/strict');
const test = require('node:test');
const pilot = require('../src/config/academicPilot');
const { getPrivacyPolicy } = require('../src/services/privacyPolicy');
const { createMailer } = require('../src/utils/mailer');
const { createNotificationOutboxService } = require('../src/services/notificationOutboxService');
const { createSecurityChallengeService } = require('../src/services/securityChallengeService');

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

test('the local academic demo preserves registration scope and uses only loopback mail and storage', async () => {
  const local = {
    ...env,
    NODE_ENV: 'test', UAM_LOCAL_ACADEMIC_DEMO: 'true',
    DATABASE_URL: 'postgresql://uam_campus_runtime:synthetic@127.0.0.1:55461/uam_campus_local',
    CV_STORAGE_DRIVER: 'local', IMAGE_STORAGE_PROVIDER: 'local',
    MAIL_MODE: 'local', SMTP_HOST: '127.0.0.1', SMTP_PORT: '1125',
  };
  assert.doesNotThrow(() => pilot.assertRuntime(local));
  assert.equal(getPrivacyPolicy(local).registrationAvailable, true);
  const delivered = [];
  const mailer = createMailer({ env: local, createTransport(options) {
    assert.equal(options.host, '127.0.0.1');
    assert.equal(options.port, 1125);
    return { sendMail: async message => delivered.push(message.to) };
  } });
  await mailer.sendMail({ to: student.email });
  await assert.rejects(mailer.sendMail({ to: admin.email }), { code: 'PILOT_MAIL_RECIPIENT_FORBIDDEN' });
  assert.deepEqual(delivered, [student.recipient]);

  for (const override of [
    { NODE_ENV: 'production' }, { VERCEL: '1' }, { UAM_SERVERLESS: '1' }, { UAM_LOCAL_ACADEMIC_DEMO: 'false' },
    { DATABASE_URL: local.DATABASE_URL.replace('127.0.0.1', 'remote.example.test') },
    { DATABASE_URL: local.DATABASE_URL + '?host=remote.example.test' },
    { SMTP_HOST: 'remote.example.test' }, { IMAGE_STORAGE_PROVIDER: 'r2' },
  ]) {
    const invalid = { ...local, ...override };
    assert.throws(() => pilot.assertRuntime(invalid), /ACADEMIC_PILOT_ISOLATION_REQUIRED/);
    assert.equal(getPrivacyPolicy(invalid).registrationAvailable, false);
    assert.equal(createMailer({ env: invalid, createTransport: () => assert.fail() }).ready, false);
  }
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

test('autoriza entregas directas a correos reales de jueces y empresas, rechaza reenvíos antiguos y marca cuentas compartidas', async () => {
  const judge1 = { role: 'STUDENT', email: 'juez1.revision@uamv.edu.ni', cif: '00997101' };
  const judge2 = { role: 'ALUMNI', email: 'juez2.revision@uamv.edu.ni', cif: '00997102' };
  const judge3 = { role: 'STUDENT', email: 'juez3.revision@uamv.edu.ni', cif: '00997103' };
  const judge4 = { role: 'STUDENT', email: 'juez4.revision@uamv.edu.ni', cif: '00997104' };
  const sharedStudent = { role: 'STUDENT', email: 'demo-uam-compartido@uamv.edu.ni', cif: '00997001', shared: true, mailEnabled: false };
  const realCompany = { role: 'COMPANY', email: 'talento@empresa-aliada.com.ni', nif: 'J0310000099999', shared: true };

  const reviewEnv = {
    ...env,
    UAM_PILOT_IDENTITIES: JSON.stringify([judge1, judge2, judge3, judge4, sharedStudent, realCompany]),
    UAM_SHARED_REVIEW_ACCOUNTS: `${admin.email},${sharedStudent.email}`,
  };

  assert.equal(pilot.recipientFor(judge1.email, reviewEnv), judge1.email);
  assert.equal(pilot.recipientFor(judge2.email, reviewEnv), judge2.email);
  assert.equal(pilot.recipientFor(judge3.email, reviewEnv), judge3.email);
  assert.equal(pilot.recipientFor(judge4.email, reviewEnv), judge4.email);
  assert.equal(pilot.recipientFor(realCompany.email, reviewEnv), realCompany.email);
  assert.equal(pilot.isPilotAccount(sharedStudent, reviewEnv), true);
  assert.equal(pilot.recipientFor(sharedStudent.email, reviewEnv), null);

  assert.equal(pilot.isSharedReviewAccount(admin, reviewEnv), true);
  assert.equal(pilot.isSharedReviewAccount(sharedStudent, reviewEnv), true);
  assert.equal(pilot.isSharedReviewAccount(realCompany, reviewEnv), true);
  assert.equal(pilot.isSharedReviewAccount(judge1, reviewEnv), false);

  // Rechaza configuración que intente redirigir a un buzón antiguo de demostración a un correo autorizado real.
  assert.equal(pilot.recipientFor(judge1.email, {
    ...reviewEnv,
    UAM_PILOT_IDENTITIES: JSON.stringify([{ ...judge1, recipient: 'legacy-demo@example.test' }]),
  }), null);
  assert.equal(pilot.recipientFor(realCompany.email, {
    ...reviewEnv,
    UAM_PILOT_IDENTITIES: JSON.stringify([{ ...realCompany, recipient: 'legacy-demo@example.test' }]),
  }), null);
  assert.equal(pilot.recipientFor(sharedStudent.email, {
    ...reviewEnv,
    UAM_PILOT_IDENTITIES: JSON.stringify([{ ...sharedStudent, recipient: 'legacy-demo@example.test' }]),
  }), null);

  // En modo piloto, issueReset exige buzón habilitado, correo verificado y coincidencia de padrón/aprobación.
  const prevPilot = process.env.UAM_ACADEMIC_PILOT;
  const prevIdentities = process.env.UAM_PILOT_IDENTITIES;
  process.env.UAM_ACADEMIC_PILOT = 'true';
  process.env.UAM_PILOT_IDENTITIES = reviewEnv.UAM_PILOT_IDENTITIES;
  try {
    let queued = 0;
    const makeDb = (account) => ({
      $transaction: async (fn) => fn(makeDb(account)),
      $queryRaw: async () => [account],
      user: {
        findUnique: async () => account,
      },
      passwordResetToken: {
        findFirst: async () => null,
        create: async () => ({ id: 'reset-1', sentAt: new Date('2026-12-02T12:00:00.000Z') }),
      },
      notification: {
        create: async () => { queued++; return { id: 'notif-1' }; },
      },
    });
    const service = (rosterRecord) => createSecurityChallengeService({
      db: makeDb(rosterRecord.account),
      roster: { lookupCif: async () => rosterRecord.match },
      secret: 'test-otp-secret-with-at-least-32-chars',
      now: () => new Date('2026-12-02T12:00:00.000Z'),
    });

    // Cuenta compartida ficticia sin buzón: no encola ni falla (respuesta neutral).
    await service({
      account: { id: 'u1', email: sharedStudent.email, role: 'STUDENT', deactivatedAt: null, emailVerifiedAt: new Date(), studentProfile: { cif: sharedStudent.cif } },
      match: { record: { active: true, academicStatus: 'STUDENT', institutionalEmail: sharedStudent.email } },
    }).issueReset(sharedStudent.email);
    assert.equal(queued, 0);

    // Estudiante verificado y coincidente con padrón: encola hacia su correo institucional.
    await service({
      account: { id: 'u2', email: judge1.email, role: 'STUDENT', deactivatedAt: null, emailVerifiedAt: new Date(), studentProfile: { cif: judge1.cif } },
      match: { record: { active: true, academicStatus: 'STUDENT', institutionalEmail: judge1.email } },
    }).issueReset(judge1.email);
    assert.equal(queued, 1);

    // Estudiante sin correo verificado: no encola.
    await service({
      account: { id: 'u3', email: judge1.email, role: 'STUDENT', deactivatedAt: null, emailVerifiedAt: null, studentProfile: { cif: judge1.cif } },
      match: { record: { active: true, academicStatus: 'STUDENT', institutionalEmail: judge1.email } },
    }).issueReset(judge1.email);
    assert.equal(queued, 1);

    // Empresa aprobada: encola.
    await service({
      account: { id: 'u4', email: realCompany.email, role: 'COMPANY', deactivatedAt: null, companyProfile: { approvalStatus: 'APPROVED' } },
      match: null,
    }).issueReset(realCompany.email);
    assert.equal(queued, 2);
  } finally {
    if (prevPilot === undefined) delete process.env.UAM_ACADEMIC_PILOT;
    else process.env.UAM_ACADEMIC_PILOT = prevPilot;
    if (prevIdentities === undefined) delete process.env.UAM_PILOT_IDENTITIES;
    else process.env.UAM_PILOT_IDENTITIES = prevIdentities;
  }
});
