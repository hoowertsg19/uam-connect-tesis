'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
if (process.env.RUN_DATABASE_TESTS !== '1') {
  test('preferencias concurrentes PostgreSQL', { skip: 'Requiere base aislada' }, () => {});
} else {
  const target = new URL(process.env.TEST_DATABASE_URL || 'invalid:');
  if (!['localhost', '127.0.0.1', '::1', '[::1]'].includes(target.hostname) || !/^\/uam_test_[a-z0-9_]+$/.test(target.pathname)) throw new Error('Se requiere una base local desechable.');
  process.env.DATABASE_URL = target.href;
  const db = require('../src/config/prisma');
  const { createParticipantNotificationPreferences } = require('../src/services/participantNotificationPreferences');
  const response = () => ({ status(code) { this.code = code; return this; }, json(body) { this.body = body; return this; } });
  test('persistencia por cuenta y cambios concurrentes no pierden preferencias', async () => {
    try {
      const suffix = crypto.randomUUID();
      const own = await db.user.create({ data: { email: `own-${suffix}@example.invalid`, passwordHash: 'fixture', role: 'STUDENT' } });
      const other = await db.user.create({ data: { email: `other-${suffix}@example.invalid`, passwordHash: 'fixture', role: 'ALUMNI' } });
      const handler = createParticipantNotificationPreferences(db);
      await Promise.all(['applicationEmail', 'applicationUpdates'].map(async key => {
        const res = response();
        await handler.update({ user: { id: own.id, role: 'STUDENT' }, body: { [key]: false } }, res);
        assert.equal(res.body.success, true);
      }));
      const saved = await db.user.findUnique({ where: { id: own.id } });
      assert.deepEqual(saved.notificationPreferences, { applicationEmail: false, applicationUpdates: false });
      const res = response();
      await handler.get({ user: { id: other.id, role: 'ALUMNI' } }, res);
      assert.deepEqual(res.body.data, { applicationEmail: true, applicationUpdates: true });
    } finally { await db.$disconnect(); }
  });
}
