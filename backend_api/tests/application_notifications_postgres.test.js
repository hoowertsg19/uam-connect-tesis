'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
if (process.env.RUN_DATABASE_TESTS !== '1') {
  test('decisiones y preferencias de avisos en PostgreSQL', { skip: 'Requiere base aislada' }, () => {});
} else {
  const target = new URL(process.env.TEST_DATABASE_URL || 'invalid:');
  if (!['localhost', '127.0.0.1', '[::1]'].includes(target.hostname) || !/^\/uam_test_[a-z0-9_]+$/.test(target.pathname)) throw Error('Base desechable requerida');
  process.env.DATABASE_URL = target.href;
  const db = require('../src/config/prisma');
  const { fixtureAccess } = require('./fixtures/accessSession.cjs');
  test('HTTP: preferencias no bloquean decisiones, reintentos ni cupos concurrentes', async t => {
    const server = await new Promise(resolve => { const s = require('../src/index').listen(0, '127.0.0.1', () => resolve(s)); });
    const suffix = crypto.randomUUID();
    const recipients = [];
    try {
      const company = await db.user.create({ data: { email: `notifs-${suffix}@example.invalid`, passwordHash: 'fixture', role: 'COMPANY', companyProfile: { create: { companyName: 'Empresa ficticia', contactName: 'Equipo de prueba', nif: suffix, sector: 'Tecnología', phone: '00000000', location: 'Managua', officeAddress: 'Ficticia', approvalStatus: 'APPROVED' } } }, include: { companyProfile: true } });
      const token = await fixtureAccess(db, company);
      const change = async (application, status) => {
        const res = await fetch(`http://127.0.0.1:${server.address().port}/api/company/applications/${application.id}/status`, { method: 'PATCH', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ status }) });
        return { code: res.status, body: await res.json() };
      };
      async function fixture(preferences, jobOverride) {
        const user = await db.user.create({ data: { email: `${crypto.randomUUID()}@example.invalid`, passwordHash: 'fixture', role: 'STUDENT', notificationPreferences: preferences } });
        let job = jobOverride;
        if (!job) {
          job = await db.job.create({ data: { companyProfileId: company.companyProfile.id, title: 'Oferta de prueba', description: 'Prueba sintética', status: 'OPEN', slotsAvailable: 1, applicationLimit: 10 } });
          const version = await db.jobVersion.create({ data: { jobId: job.id, versionNumber: 1, title: job.title, description: job.description, opportunityType: 'INTERNSHIP', targetCareers: [], location: 'Managua', modality: 'ON_SITE', slotsAvailable: 1, applicationLimit: 10, schedule: 'Prueba', contactDetails: 'example.invalid', benefitsConditions: 'Prueba' } });
          job = await db.job.update({ where: { id: job.id }, data: { currentVersionId: version.id } });
        }
        const application = await db.application.create({ data: { userId: user.id, jobId: job.id, jobVersionId: job.currentVersionId } });
        return { user, job, application };
      }
      for (const applicationUpdates of [false, true]) for (const applicationEmail of [false, true]) {
        await t.test(`IN_APP=${applicationUpdates}, EMAIL=${applicationEmail}`, async () => {
          for (const result of ['ACCEPTED', 'REJECTED']) {
            const f = await fixture({ applicationUpdates, applicationEmail });
            recipients.push(f.user.id);
            assert.equal((await change(f.application, result)).code, 409);
            const concurrent = await Promise.all([change(f.application, 'REVIEWING'), change(f.application, 'REVIEWING')]);
            assert.deepEqual(concurrent.map(r => r.code).sort(), [200, 409]);
            const success = concurrent.find(r => r.code === 200);
            assert.equal(Boolean(success.body.data.notificationId), applicationUpdates);
            assert.equal((await change(f.application, result)).code, 200);
            assert.equal((await change(f.application, result)).code, 409);
            assert.equal((await db.application.findUnique({ where: { id: f.application.id } })).status, result);
            assert.equal(await db.applicationEvent.count({ where: { applicationId: f.application.id, eventType: 'EV_APP_02' } }), 2);
            assert.equal(await db.notification.count({ where: { userId: f.user.id, channel: 'IN_APP' } }), applicationUpdates ? 2 : 0);
            assert.equal(await db.notification.count({ where: { userId: f.user.id, channel: 'EMAIL' } }), applicationEmail ? 2 : 0);
            assert.equal((await db.job.findUnique({ where: { id: f.job.id } })).status, result === 'ACCEPTED' ? 'CLOSED' : 'OPEN');
          }
        });
      }
      await t.test('dos selecciones compiten por un cupo sin avisos IN_APP', async () => {
        const a = await fixture({ applicationUpdates: false, applicationEmail: false });
        const b = await fixture({ applicationUpdates: false, applicationEmail: false }, a.job);
        await Promise.all([a, b].map(f => change(f.application, 'REVIEWING')));
        const results = await Promise.all([a, b].map(f => change(f.application, 'ACCEPTED')));
        assert.deepEqual(results.map(r => r.code).sort(), [200, 409]);
        assert.equal(await db.application.count({ where: { jobId: a.job.id, status: 'ACCEPTED' } }), 1);
      });
      await t.test('SMTP fallido no revierte decisiones; reintento entrega sin duplicar trabajos', async () => {
        const { createNotificationOutboxService } = require('../src/services/notificationOutboxService');
        let clock = new Date(Date.now() + 1000);
        const where = { userId: { in: recipients }, channel: 'EMAIL', type: 'APPLICATION_STATUS' };
        const before = await db.notification.findMany({ where });
        assert.equal(before.length, 8);
        const failing = createNotificationOutboxService({ db, now: () => clock, mailer: { ready: true, async sendMail() { throw Error('simulated-smtp-failure'); } } });
        for (let n = 0; n < 50; n++) if (!(await failing.flushPendingEmails()).length) break;
        const failed = await db.notification.findMany({ where });
        assert.ok(failed.every(row => row.deliveryStatus === 'PENDING' && row.attempts === 1 && row.lastError === 'MAIL_DELIVERY_FAILED'));
        assert.equal(await db.application.count({ where: { userId: { in: recipients }, status: { in: ['ACCEPTED', 'REJECTED'] } } }), 8);
        clock = new Date(+clock + 61000);
        const sent = [];
        const working = createNotificationOutboxService({ db, now: () => clock, mailer: { ready: true, async sendMail(message) { sent.push(message); } } });
        for (let n = 0; n < 50; n++) if (!(await working.flushPendingEmails()).length) break;
        const delivered = await db.notification.findMany({ where });
        assert.equal(delivered.length, 8);
        assert.ok(delivered.every(row => row.deliveryStatus === 'SENT' && row.attempts === 2));
        const ownAddresses = new Set((await db.user.findMany({
          where: { id: { in: recipients } }, select: { email: true },
        })).map(row => row.email));
        const ownMails = sent.filter(message => ownAddresses.has(message.to) && /Novedades de tu postulación/.test(message.subject));
        assert.equal(ownMails.length, 8);
        assert.ok(ownMails.every(message => /Seguimiento de tu postulación/.test(message.html) && /Mis postulaciones/.test(message.text)));
        assert.ok(ownMails.some(message => /En revisión/.test(message.text)));
        assert.ok(ownMails.some(message => /no seleccionada/.test(message.text)));
        assert.ok(ownMails.some(message => /fue seleccionada/.test(message.text)));
        assert.equal((await working.flushPendingEmails()).length, 0);
      });
    } finally {
      await new Promise(resolve => server.close(resolve));
      await db.$disconnect();
    }
  });
}
