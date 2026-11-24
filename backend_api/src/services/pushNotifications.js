'use strict';
const retryMinutes = [1, 5, 15, 60];
function pushMessage(type, role, metadata = {}) {
  if (type === 'APPLICATION_STATUS' && ['STUDENT', 'ALUMNI'].includes(role))
    return 'Hay una actualización en tu postulación';
  if (role !== 'COMPANY') return null;
  if (type === 'NEW_APPLICANT') return 'Recibiste una nueva postulación';
  if (
    type === 'VACANCY_STATUS' &&
    ['OPEN', 'REJECTED'].includes(metadata?.status)
  )
    return 'Ya puedes consultar la decisión sobre tu vacante';
  return null;
}
async function allowsPush(db, notification, user) {
  if (!pushMessage(notification.type, user?.role, notification.metadata))
    return false;
  const pilot = (process.env.PUSH_PILOT_USER_IDS || '')
    .split(',')
    .map((id) => id.trim())
    .filter(Boolean);
  if (pilot.length && !pilot.includes(user.id)) return false;
  if (notification.type === 'APPLICATION_STATUS')
    return user.notificationPreferences?.applicationUpdates !== false;
  const profile = await db.companyProfile.findUnique({
    where: { userId: user.id },
    select: { notifyNewApplicants: true, notifyJobApproval: true },
  });
  if (notification.type === 'NEW_APPLICANT')
    return profile?.notifyNewApplicants !== false;
  return (
    notification.metadata?.status !== 'OPEN' ||
    profile?.notifyJobApproval !== false
  );
}
async function enqueuePush(db, notification) {
  if (!notification || process.env.PUSH_ENABLED !== 'true') return;
  const user = await db.user.findUnique({
    where: { id: notification.userId },
    select: { id: true, role: true, notificationPreferences: true },
  });
  if (!(await allowsPush(db, notification, user))) return;
  const installations = await db.pushInstallation.findMany({
    where: { userId: user.id, enabled: true },
  });
  if (installations.length)
    await db.pushDelivery.createMany({
      data: installations.map((i) => ({
        notificationId: notification.id,
        installationId: i.id,
        installationRevision: i.revision,
      })),
      skipDuplicates: true,
    });
}
function firebaseSender() {
  const {
    getApps,
    initializeApp,
    applicationDefault,
  } = require('firebase-admin/app');
  const { getMessaging } = require('firebase-admin/messaging');
  if (!getApps().length) initializeApp({ credential: applicationDefault() });
  return getMessaging();
}
function createPushService({ db, send, now = () => new Date() }) {
  async function flush(limit = 5) {
    if (process.env.PUSH_ENABLED !== 'true') return [];
    const date = now();
    const lease = new Date(+date + 120000);
    const batch = Math.min(5, Math.max(1, Math.floor(Number(limit) || 5)));
    await db.pushDelivery.updateMany({
      where: {
        status: 'PROCESSING',
        attempts: { gte: 5 },
        lockedUntil: { lte: date },
      },
      data: {
        status: 'FAILED',
        lockedUntil: null,
        lastError: 'DELIVERY_OUTCOME_UNKNOWN',
      },
    });
    const items = await db.$queryRaw`
      WITH candidates AS (
        SELECT id FROM "PushDelivery" WHERE status IN ('PENDING','PROCESSING')
        AND "nextAttemptAt" <= ${date} AND ("lockedUntil" IS NULL OR "lockedUntil" <= ${date}) AND attempts < 5
        ORDER BY "createdAt" LIMIT ${batch} FOR UPDATE SKIP LOCKED
      ) UPDATE "PushDelivery" d SET status='PROCESSING', attempts=attempts+1, "lockedUntil"=${lease}
      FROM candidates WHERE d.id=candidates.id RETURNING d.*`;
    return Promise.all(
      items.map(async (item) => {
        const finish = (data) =>
          db.pushDelivery.updateMany({
            where: {
              id: item.id,
              status: 'PROCESSING',
              attempts: item.attempts,
              lockedUntil: lease,
            },
            data: { ...data, lockedUntil: null },
          });
        const record = await db.pushDelivery.findUnique({
          where: { id: item.id },
          include: {
            installation: true,
            notification: {
              include: {
                user: {
                  select: {
                    id: true,
                    role: true,
                    authVersion: true,
                    notificationPreferences: true,
                  },
                },
              },
            },
          },
        });
        if (!record) return;
        const { installation: installation, notification } = record;
        if (
          !installation.enabled ||
          installation.userId !== notification.userId ||
          installation.revision !== item.installationRevision ||
          installation.authVersion !== notification.user.authVersion ||
          !(await allowsPush(db, notification, notification.user))
        ) {
          await finish({
            status: 'CANCELLED',
            lastError: 'RECIPIENT_OR_PREFERENCE_CHANGED',
          });
          return;
        }
        try {
          await (send || ((message) => firebaseSender().send(message)))({
            token: installation.token,
            notification: {
              title: 'UAM Connect',
              body: pushMessage(
                notification.type,
                notification.user.role,
                notification.metadata
              ),
            },
            data: { notificationId: notification.id, version: '1' },
            android: {
              priority: 'high',
              notification: { channelId: 'uam_updates', tag: notification.id },
            },
            apns: {
              headers: { 'apns-collapse-id': notification.id },
              payload: { aps: { sound: 'default' } },
            },
          });
          await finish({
            status: 'ACCEPTED',
            acceptedAt: now(),
            lastError: null,
          });
        } catch (error) {
          const code = error.code || 'PUSH_DELIVERY_FAILED';
          const invalid = [
            'messaging/registration-token-not-registered',
            'messaging/invalid-registration-token',
          ].includes(code);
          if (invalid)
            await db.pushInstallation.updateMany({
              where: { id: installation.id, revision: installation.revision },
              data: { enabled: false },
            });
          const transient = [
            'messaging/server-unavailable',
            'messaging/internal-error',
            'messaging/quota-exceeded',
            'app/network-error',
            'ECONNRESET',
            'ETIMEDOUT',
            'EAI_AGAIN',
          ].includes(code);
          await finish({
            status:
              invalid || !transient || item.attempts >= 5
                ? 'FAILED'
                : 'PENDING',
            lastError: code,
            nextAttemptAt: new Date(
              +now() + (retryMinutes[item.attempts - 1] || 60) * 60000
            ),
          });
        }
        return item.id;
      })
    );
  }
  return { flush };
}
function createDeviceHandlers(db) {
  const uid = (req) => req.user.userId || req.user.id;
  const validId = (id) =>
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      id
    );
  return {
    put: async (req, res, next) => {
      const { installationId } = req.params;
      const { token, platform, enabled = true } = req.body || {};
      if (
        !validId(installationId) ||
        typeof token !== 'string' ||
        token.length < 20 ||
        token.length > 4096 ||
        !['android', 'ios'].includes(platform) ||
        typeof enabled !== 'boolean'
      )
        return res
          .status(400)
          .json({ success: false, message: 'Dispositivo inválido.' });
      if (!['STUDENT', 'ALUMNI', 'COMPANY'].includes(req.user.role))
        return res.sendStatus(403);
      try {
        await db.$transaction(async (tx) => {
          // Serializa registros concurrentes de una misma instalación o token.
          const keys = [installationId, token].sort();
          for (const key of keys)
            await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${key}, 0))`;
          await tx.pushInstallation.deleteMany({
            where: { token, id: { not: installationId } },
          });
          const previous = await tx.pushInstallation.findUnique({
            where: { id: installationId },
          });
          const changed =
            previous &&
            (previous.userId !== uid(req) ||
              previous.token !== token ||
              previous.enabled !== enabled ||
              previous.authVersion !== (req.user.authVersion || 0));
          await tx.pushInstallation.upsert({
            where: { id: installationId },
            create: {
              id: installationId,
              userId: uid(req),
              authVersion: req.user.authVersion || 0,
              platform,
              token,
              enabled,
            },
            update: {
              userId: uid(req),
              authVersion: req.user.authVersion || 0,
              platform,
              token,
              enabled,
              ...(changed ? { revision: { increment: 1 } } : {}),
            },
          });
        });
        res.json({
          success: true,
          data: { installationId, enabled },
          message: 'Dispositivo actualizado.',
        });
      } catch (e) {
        next(e);
      }
    },
    remove: async (req, res, next) => {
      if (!validId(req.params.installationId)) return res.sendStatus(400);
      try {
        await db.pushInstallation.updateMany({
          where: { id: req.params.installationId, userId: uid(req) },
          data: { enabled: false, revision: { increment: 1 } },
        });
        res.json({
          success: true,
          data: null,
          message: 'Dispositivo desvinculado.',
        });
      } catch (e) {
        next(e);
      }
    },
    getNotification: async (req, res, next) => {
      try {
        const record = await db.notification.findFirst({
          where: {
            id: req.params.notificationId,
            userId: uid(req),
            channel: 'IN_APP',
          },
          select: {
            id: true,
            type: true,
            metadata: true,
            message: true,
            isRead: true,
          },
        });
        if (!record)
          return res
            .status(404)
            .json({ success: false, message: 'Aviso no disponible.' });
        if (
          record.type === 'APPLICATION_STATUS' &&
          ['STUDENT', 'ALUMNI'].includes(req.user.role)
        ) {
          const applicationId = record.metadata?.applicationId;
          const application =
            typeof applicationId === 'string' &&
            (await db.application.findFirst({
              where: { id: applicationId, userId: uid(req) },
              select: { id: true },
            }));
          if (!application)
            return res
              .status(404)
              .json({ success: false, message: 'Postulación no disponible.' });
        }
        if (
          ['NEW_APPLICANT', 'VACANCY_STATUS'].includes(record.type) &&
          req.user.role === 'COMPANY'
        ) {
          const jobId = record.metadata?.jobId;
          const job =
            typeof jobId === 'string' &&
            (await db.job.findFirst({
              where: { id: jobId, companyProfile: { userId: uid(req) } },
              select: { id: true },
            }));
          if (!job)
            return res
              .status(404)
              .json({ success: false, message: 'Vacante no disponible.' });
        }
        res.json({ success: true, data: record });
      } catch (e) {
        next(e);
      }
    },
  };
}
module.exports = {
  pushMessage,
  allowsPush,
  enqueuePush,
  createPushService,
  createDeviceHandlers,
};
