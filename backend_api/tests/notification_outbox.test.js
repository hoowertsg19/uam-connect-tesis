'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');
const original = Module.prototype.require;
Module.prototype.require = function (name) {
  if (name === '../config/prisma') return {};
  if (name === '../utils/mailer') return { transporter: {} };
  return original.apply(this, arguments);
};
const exported = require('../src/services/notificationOutboxService');
Module.prototype.require = original;

function fixture(rows = []) {
  let clock = new Date('2026-10-26T14:00:00Z');
  const sql = [];
  const db = {
    async $transaction(fn) { return fn(this); },
    async $queryRaw(strings, ...values) {
      sql.push(strings.join('?'));
      const dates = values.filter(value => value instanceof Date);
      const now = dates[0]; const lease = dates.at(-1);
      const limit = values.find(value => typeof value === 'number');
      const selected = rows.filter(row => row.channel === 'EMAIL' && ['PENDING', 'PROCESSING', 'BLOCKED'].includes(row.deliveryStatus) && row.attempts < 5 && row.nextAttemptAt <= now && (!row.lockedUntil || row.lockedUntil <= now)).slice(0, limit);
      for (const row of selected) Object.assign(row, { deliveryStatus: 'PROCESSING', attempts: row.attempts + 1, lockedUntil: lease });
      return selected.map(row => ({ ...row }));
    },
    notification: {
      async updateMany({ where, data }) {
        const row = rows.find(item => item.id === where.id && item.deliveryStatus === where.deliveryStatus && +item.lockedUntil === +where.lockedUntil && item.attempts === where.attempts);
        if (!row) return { count: 0 };
        Object.assign(row, data); return { count: 1 };
      },
      async upsert({ where, create }) {
        const key = where.eventKey_userId_channel;
        let row = rows.find(item => item.eventKey === key.eventKey && item.userId === key.userId && item.channel === key.channel);
        if (!row) { row = { id: `n-${rows.length}`, attempts: 0, nextAttemptAt: clock, ...create }; rows.push(row); }
        return row;
      },
    },
    systemSetting: { async findUnique() { return { value: JSON.stringify({ staleJobDays: 30, weeklyDigestEnabled: true }) }; } },
    job: { async findMany() { return []; }, async count() { return 0; } },
    companyProfile: { async count() { return 0; } },
    user: { async findMany() { return [{ id: 'admin' }]; }, async count() { return 0; } },
  };
  return { db, rows, sql, now: () => clock, advance: milliseconds => { clock = new Date(+clock + milliseconds); } };
}
const row = (overrides = {}) => ({ id: 'n1', channel: 'EMAIL', deliveryStatus: 'PENDING', attempts: 0, nextAttemptAt: new Date('2026-10-24'), lockedUntil: null, recipient: 'synthetic@example.test', message: 'Aviso', metadata: {}, ...overrides });
const create = options => {
  assert.equal(typeof exported.createNotificationOutboxService, 'function', 'El outbox debe exponer factory aislada sin BD real');
  return exported.createNotificationOutboxService(options);
};

test('sin SMTP queda BLOCKED, nunca SENT y no consume intento de envío', async () => {
  const f = fixture([row()]);
  const service = create({ db: f.db, now: f.now, mailer: { ready: false, reason: 'MAIL_DISABLED' } });
  await service.flushPendingEmails();
  assert.equal(f.rows[0].deliveryStatus, 'BLOCKED'); assert.equal(f.rows[0].sentAt, undefined); assert.equal(f.rows[0].attempts, 0);
});
test('dos consumidores no toman el mismo correo y usan claim con SKIP LOCKED', async () => {
  const f = fixture([row()]); let sent = 0;
  const mailer = { ready: true, from: 'local@example.test', async sendMail() { sent++; return { messageId: 'm' }; } };
  const service = create({ db: f.db, now: f.now, mailer });
  await Promise.all([service.flushPendingEmails(), service.flushPendingEmails()]);
  assert.equal(sent, 1); assert.equal(f.rows[0].deliveryStatus, 'SENT'); assert.match(f.sql[0], /FOR UPDATE SKIP LOCKED/);
});
test('cinco fallos reintentan en 1/5/15/60 minutos y terminan FAILED sin secretos', async () => {
  const f = fixture([row()]); const delays = [1, 5, 15, 60];
  const service = create({ db: f.db, now: f.now, mailer: { ready: true, async sendMail() { throw new Error('secret-password'); } } });
  for (let attempt = 0; attempt < 5; attempt++) {
    await service.flushPendingEmails();
    assert.equal(f.rows[0].attempts, attempt + 1);
    assert.ok(!JSON.stringify(f.rows[0]).includes('secret-password'));
    if (attempt < 4) { assert.equal(+f.rows[0].nextAttemptAt - +f.now(), delays[attempt] * 60000); f.advance(delays[attempt] * 60000); }
  }
  assert.equal(f.rows[0].deliveryStatus, 'FAILED');
});
test('correo OTP descifra solo al enviar, sin adjuntos ni OTP persistido tras SENT', async () => {
  const f = fixture([row({ metadata: { emailSubject: 'Verificación', securityPayload: { ciphertext: 'encrypted' } } })]); let message;
  const service = create({ db: f.db, now: f.now, decryptSecurityMail: () => ({ code: '123456', text: 'Código 123456' }), mailer: { ready: true, async sendMail(value) { message = value; } } });
  await service.flushPendingEmails();
  assert.match(message.text, /123456/); assert.match(message.html, /123456/); assert.match(message.html,/Poppins/);assert.equal(message.attachments.length,1);assert.equal(message.attachments[0].contentType,'image/png');assert.ok(Buffer.isBuffer(message.attachments[0].content));
  assert.equal(f.rows[0].metadata.securityPayload, undefined); assert.ok(!JSON.stringify(f.rows[0]).includes('123456'));
});
test('digest lunes 08 Managua incluye cero y no duplica la semana', async () => {
  const f = fixture(); const service = create({ db: f.db, now: f.now });
  await service.runPeriodicAlerts(); await service.runPeriodicAlerts();
  const digests = f.rows.filter(item => item.eventKey.startsWith('WEEKLY_DIGEST'));
  assert.equal(digests.length, 2); assert.ok(digests.every(item => item.eventKey.includes('2026-W44')));
  assert.ok(digests[0].message.includes('0 empresa'));
});
test('digest no se genera antes de lunes 08 Managua', async () => {
  const f = fixture(); f.advance(-60000);
  const service = create({ db: f.db, now: f.now }); await service.runPeriodicAlerts();
  assert.equal(f.rows.length, 0);
});

test('no deja correos esperando detrás de otros lotes dentro de un lease compartido',async()=>{const f=fixture(Array.from({length:25},(_,index)=>row({id:`batch-${index}`})));let sent=0;const service=create({db:f.db,now:f.now,mailer:{ready:true,async sendMail(){sent++;}}});await service.flushPendingEmails(25);assert.equal(sent,5);assert.equal(f.rows.filter(item=>item.deliveryStatus==='PENDING').length,20);});

test('el outbox conserva el intento si falta OTP y rechaza definitivamente sobres cifrados con una clave anterior', async () => {
  const {randomBytes}=require('node:crypto');
  const {encryptSecurityMail,decryptSecurityMail}=require('../src/services/securityChallengeService');
  const staleKey=randomBytes(32).toString('hex');
  const rotatedKey=randomBytes(32).toString('hex');
  const envelope=encryptSecurityMail({templateId:'verify-email',code:'000000'},staleKey);
  const f=fixture([row({metadata:{securityPayload:envelope}})]);
  let configured=false;
  let sent=0;
  const service=create({
    db:f.db,now:f.now,
    decryptSecurityMail(value){
      if(!configured)throw Object.assign(new Error('configuration unavailable'),{code:'SECURITY_CONFIGURATION_REQUIRED'});
      return decryptSecurityMail(value,rotatedKey);
    },
    mailer:{ready:true,async sendMail(){sent++;}},
  });
  await service.flushPendingEmails();
  assert.equal(f.rows[0].deliveryStatus,'BLOCKED');
  assert.equal(f.rows[0].attempts,0);
  configured=true;
  f.advance(60000);
  await service.flushPendingEmails();
  assert.equal(f.rows[0].deliveryStatus,'FAILED');
  assert.equal(f.rows[0].lastError,'SECURITY_PAYLOAD_INVALID_OR_STALE');
  assert.equal(sent,0);
});
