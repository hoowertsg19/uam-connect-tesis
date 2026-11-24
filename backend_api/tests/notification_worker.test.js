'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createMailer } = require('../src/utils/mailer');
const { createNotificationWorker } = require('../src/workers/notificationWorker');

test('MAIL_MODE local no requiere credenciales ni finge envío', async () => {
  let options; let sent;
  const mailer = createMailer({ env: { MAIL_MODE: 'local' }, createTransport: config => { options = config; return { async sendMail(message) { sent = message; return { messageId: 'local-1' }; } }; } });
  assert.equal(mailer.ready, true); assert.equal(options.host, 'mailpit'); assert.equal(options.port, 1025); assert.equal(options.auth, undefined);
  await mailer.sendMail({ to: 'synthetic@example.test', text: 'Sintético' }); assert.equal(sent.from, mailer.from);
});
test('MAIL_MODE smtp exige configuración y disabled queda bloqueado', () => {
  assert.equal(createMailer({ env: { MAIL_MODE: 'smtp' } }).ready, false);
  assert.equal(createMailer({ env: { MAIL_MODE: 'disabled' } }).reason, 'MAIL_DISABLED');
  assert.equal(createMailer({ env: { MAIL_MODE: 'strange' } }).ready, false);
});
test('el transporte rechaza adjuntos PDF', async () => {
  const mailer = createMailer({ env: { MAIL_MODE: 'local' }, createTransport: () => ({ sendMail() { assert.fail('No debe enviar CV'); } }) });
  await assert.rejects(mailer.sendMail({ attachments: [{ filename: 'cv.pdf' }] }), error => error.code === 'CV_ATTACHMENT_FORBIDDEN');
});
test('worker procesa cola cada tick, alertas y limpieza cada 30s sin solaparse', async () => {
  let now = 0; let flush = 0; let periodic = 0; let clean = 0;
  const worker = createNotificationWorker({ now: () => now, outbox: { async flushPendingEmails() { flush++; }, async runPeriodicAlerts() { periodic++; } }, cleanup: async options => { assert.equal(options.olderThanMs, 3600000); clean++; } });
  await Promise.all([worker.tick(), worker.tick()]); assert.equal(flush, 1); assert.equal(periodic, 1); assert.equal(clean, 1);
  now = 5000; await worker.tick(); assert.equal(flush, 2); assert.equal(periodic, 1);
  now = 30000; await worker.tick(); assert.equal(periodic, 2); assert.equal(clean, 2);
});
