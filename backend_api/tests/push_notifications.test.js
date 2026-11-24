'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {
  pushMessage,
  createPushService,
  allowsPush,
} = require('../src/services/pushNotifications');
test('lista del piloto por evento, estado y rol', () => {
  for (const role of ['STUDENT', 'ALUMNI', 'COMPANY', 'ADMIN']) {
    assert.equal(
      Boolean(pushMessage('APPLICATION_STATUS', role)),
      ['STUDENT', 'ALUMNI'].includes(role)
    );
    assert.equal(
      Boolean(pushMessage('NEW_APPLICANT', role)),
      role === 'COMPANY'
    );
    for (const status of ['OPEN', 'REJECTED', 'ARCHIVED', undefined])
      assert.equal(
        Boolean(pushMessage('VACANCY_STATUS', role, { status })),
        role === 'COMPANY' && ['OPEN', 'REJECTED'].includes(status)
      );
    for (const type of [
      'SECURITY',
      'ACCOUNT_VERIFICATION',
      'COMPANY_APPROVAL',
      'GENERIC',
    ])
      assert.equal(pushMessage(type, role), null);
  }
});
test('las preferencias de correo no suprimen push y los rechazos conservan su regla', async () => {
  const db = {
    companyProfile: {
      findUnique: async () => ({
        notifyNewApplicants: false,
        notifyJobApproval: false,
      }),
    },
  };
  assert.equal(
    await allowsPush(
      db,
      { type: 'APPLICATION_STATUS' },
      {
        id: 'u',
        role: 'STUDENT',
        notificationPreferences: { applicationEmail: false },
      }
    ),
    true
  );
  assert.equal(
    await allowsPush(
      db,
      { type: 'APPLICATION_STATUS' },
      {
        id: 'u',
        role: 'STUDENT',
        notificationPreferences: { applicationUpdates: false },
      }
    ),
    false
  );
  assert.equal(
    await allowsPush(
      db,
      { type: 'NEW_APPLICANT' },
      { id: 'u', role: 'COMPANY' }
    ),
    false
  );
  assert.equal(
    await allowsPush(
      db,
      { type: 'VACANCY_STATUS', metadata: { status: 'OPEN' } },
      { id: 'u', role: 'COMPANY' }
    ),
    false
  );
  assert.equal(
    await allowsPush(
      db,
      { type: 'VACANCY_STATUS', metadata: { status: 'REJECTED' } },
      { id: 'u', role: 'COMPANY' }
    ),
    true
  );
});
test('la entrega push solo consulta los campos necesarios del usuario', async (t) => {
  const previous = process.env.PUSH_ENABLED;
  process.env.PUSH_ENABLED = 'true';
  t.after(() => {
    if (previous === undefined) delete process.env.PUSH_ENABLED;
    else process.env.PUSH_ENABLED = previous;
  });

  const findUnique = t.mock.fn(async () => null);
  const db = {
    pushDelivery: { updateMany: async () => {}, findUnique },
    $queryRaw: async () => [{ id: 'delivery' }],
  };

  await createPushService({ db }).flush();

  assert.equal(findUnique.mock.callCount(), 1);
  assert.deepEqual(findUnique.mock.calls[0].arguments[0].include.notification.include.user, {
    select: { id: true, role: true, authVersion: true, notificationPreferences: true },
  });
});

for (const scenario of [
  'accepted',
  'invalid',
  'retry',
  'reassigned',
  'revoked',
  'preference',
])
  test(`entrega ${scenario}`, async () => {
    const previous = process.env.PUSH_ENABLED;
    process.env.PUSH_ENABLED = 'true';
    const updates = [];
    const disabled = [];
    let sends = 0;
    const item = { id: 'd', attempts: 1, installationRevision: 1 };
    const record = {
      installation: {
        id: 'i',
        token: 'private',
        userId: scenario === 'reassigned' ? 'other' : 'u',
        enabled: true,
        revision: 1,
        authVersion: 0,
      },
      notification: {
        id: 'n',
        userId: 'u',
        type: 'APPLICATION_STATUS',
        user: {
          id: 'u',
          role: 'STUDENT',
          authVersion: scenario === 'revoked' ? 1 : 0,
          notificationPreferences: {
            applicationUpdates: scenario !== 'preference',
          },
        },
      },
    };
    const db = {
      pushDelivery: {
        updateMany: async (x) => {
          updates.push(x);
          return { count: 1 };
        },
        findUnique: async () => record,
      },
      pushInstallation: { updateMany: async (x) => disabled.push(x) },
      $queryRaw: async () => [item],
    };
    try {
      await createPushService({
        db,
        send: async (m) => {
          sends++;
          assert.deepEqual(m.data, { notificationId: 'n', version: '1' });
          assert.equal(m.notification.body.includes('private'), false);
          if (scenario === 'invalid')
            throw { code: 'messaging/registration-token-not-registered' };
          if (scenario === 'retry')
            throw { code: 'messaging/server-unavailable' };
        },
      }).flush();
      const expected = {
        accepted: 'ACCEPTED',
        invalid: 'FAILED',
        retry: 'PENDING',
        reassigned: 'CANCELLED',
        revoked: 'CANCELLED',
        preference: 'CANCELLED',
      }[scenario];
      assert.equal(updates.at(-1).data.status, expected);
      assert.equal(
        sends,
        ['reassigned', 'revoked', 'preference'].includes(scenario) ? 0 : 1
      );
      assert.equal(disabled.length, scenario === 'invalid' ? 1 : 0);
      assert.equal(updates.at(-1).where.attempts, 1);
    } finally {
      if (previous === undefined) delete process.env.PUSH_ENABLED;
      else process.env.PUSH_ENABLED = previous;
    }
  });

test('el detalle de un aviso con recurso eliminado devuelve 404', async () => {
  const { createDeviceHandlers } = require('../src/services/pushNotifications');
  const handler = createDeviceHandlers({
    notification: {
      findFirst: async () => ({
        type: 'APPLICATION_STATUS',
        metadata: { applicationId: 'removed' },
      }),
    },
    application: { findFirst: async () => null },
  });
  let status;
  await handler.getNotification(
    {
      params: { notificationId: 'notice' },
      user: { id: 'owner', role: 'STUDENT' },
    },
    {
      status: (code) => ({
        json: () => {
          status = code;
        },
      }),
    },
    (error) => {
      throw error;
    }
  );
  assert.equal(status, 404);
});
