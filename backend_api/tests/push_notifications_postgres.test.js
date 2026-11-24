'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
if (process.env.RUN_DATABASE_TESTS !== '1')
  test('push PostgreSQL', { skip: 'Requiere base aislada' }, () => {});
else {
  const target = new URL(process.env.TEST_DATABASE_URL || 'invalid:');
  if (
    !['localhost', '127.0.0.1', '[::1]'].includes(target.hostname) ||
    !/^\/uam_test_[a-z0-9_]+$/.test(target.pathname)
  )
    throw Error('Base desechable requerida');
  process.env.DATABASE_URL = target.href;
  const db = require('../src/config/prisma');
  const {
    enqueueNotification,
  } = require('../src/services/notificationOutboxService');
  const {
    createPushService,
    createDeviceHandlers,
  } = require('../src/services/pushNotifications');
  test('dos dispositivos, evento repetido, rotación, propiedad y baja', async () => {
    const previous = process.env.PUSH_ENABLED;
    process.env.PUSH_ENABLED = 'true';
    const users = [];
    try {
      for (let i = 0; i < 2; i++)
        users.push(
          await db.user.create({
            data: {
              email: `${randomUUID()}@example.invalid`,
              passwordHash: 'fixture',
              role: 'STUDENT',
            },
          })
        );
      const devices = [randomUUID(), randomUUID()];
      const handlers = createDeviceHandlers(db);
      const put = async (user, id, token) => {
        let status;
        const res = {
          json: () => {
            status = 200;
          },
          status: (c) => ({
            json: () => {
              status = c;
            },
          }),
          sendStatus: (c) => {
            status = c;
          },
        };
        await handlers.put(
          {
            user: { id: user.id, role: user.role, authVersion: 0 },
            params: { installationId: id },
            body: { token, platform: 'android' },
          },
          res,
          (e) => {
            throw e;
          }
        );
        return status;
      };
      for (const id of devices)
        assert.equal(await put(users[0], id, 'token-' + id), 200);
      const event = {
        eventKey: randomUUID(),
        userId: users[0].id,
        type: 'APPLICATION_STATUS',
        message: 'Prueba',
        metadata: { applicationId: 'fixture' },
      };
      await db.$transaction((tx) => enqueueNotification(tx, event));
      await db.$transaction((tx) => enqueueNotification(tx, event));
      assert.equal(
        await db.notification.count({ where: { userId: users[0].id } }),
        1
      );
      assert.equal(
        await db.pushDelivery.count({
          where: { notification: { userId: users[0].id } },
        }),
        2
      );
      assert.equal(
        await put(users[1], devices[0], 'rotated-' + devices[0]),
        200
      );
      const accepted = [];
      await createPushService({
        db,
        send: async (m) => accepted.push(m.token),
      }).flush();
      assert.deepEqual(accepted, ['token-' + devices[1]]);
      assert.equal(
        await db.pushDelivery.count({
          where: { status: 'CANCELLED', notification: { userId: users[0].id } },
        }),
        1
      );
      let denied = false;
      await handlers.getNotification(
        {
          user: { id: users[1].id },
          params: {
            notificationId: (
              await db.notification.findFirst({
                where: { userId: users[0].id },
              })
            ).id,
          },
        },
        {
          status: (c) => ({
            json: () => {
              denied = c === 404;
            },
          }),
        },
        (e) => {
          throw e;
        }
      );
      assert.equal(denied, true);
      let removedTarget = false;
      await handlers.getNotification(
        {
          user: { id: users[0].id, role: 'STUDENT' },
          params: {
            notificationId: (
              await db.notification.findFirst({
                where: { userId: users[0].id },
              })
            ).id,
          },
        },
        {
          status: (code) => ({
            json: () => {
              removedTarget = code === 404;
            },
          }),
        },
        (error) => {
          throw error;
        }
      );
      assert.equal(removedTarget, true);

      await handlers.remove(
        { user: { id: users[0].id }, params: { installationId: devices[1] } },
        { json: () => {} },
        (e) => {
          throw e;
        }
      );
      assert.equal(
        (await db.pushInstallation.findUnique({ where: { id: devices[1] } }))
          .enabled,
        false
      );
    } finally {
      await db.user.deleteMany({
        where: { id: { in: users.map((u) => u.id) } },
      });
      await db.$disconnect();
      if (previous === undefined) delete process.env.PUSH_ENABLED;
      else process.env.PUSH_ENABLED = previous;
    }
  });
}
