'use strict';

const { createHash, randomUUID, timingSafeEqual } = require('node:crypto');
const { pruneExpiredSessions } = require('./authSessionService');
const { pruneRateStore } = require('../middlewares/postgresRateStore');

const prefix = 'web01b:job:';
const cursorKey = prefix + 'alerts-cursor';

function authorize(header, secret) {
  if (typeof secret !== 'string' || secret.length < 32 || typeof header !== 'string' || header.length > 1024) return false;
  const hash = value => createHash('sha256').update(value).digest();
  return timingSafeEqual(hash(header), hash('Bearer ' + secret));
}

function createScheduledJobs({
  db, outbox, cleanup, prune = pruneRateStore, logger = console,
} = {}) {
  const client = () => db || require('../config/prisma');
  const service = () => outbox || require('./notificationOutboxService');
  const reconcile = () => cleanup || require('../utils/cvStorage').reconcileUploadIntents;

  async function run(kind) {
    const prisma = client();
    const key = prefix + kind;
    const lease = randomUUID();
    const state = JSON.stringify({ lease });
    const acquired = await prisma.$executeRaw`
      INSERT INTO "SystemSetting" ("key", "value", "updatedAt")
      VALUES (${key}, ${state}, timezone('UTC', now()) + interval '75 seconds')
      ON CONFLICT ("key") DO UPDATE SET "value" = excluded."value", "updatedAt" = excluded."updatedAt"
      WHERE "SystemSetting"."updatedAt" <= timezone('UTC', now())`;
    if (!acquired) return { status: 'busy' };

    let result = { status: 'failed' };
    try {
      if (kind === 'outbox') {
        const deliveries = await service().flushPendingEmails(5);
        const counts = {};
        for (const { status } of deliveries) counts[status] = (counts[status] || 0) + 1;
        result = { status: 'ok', processed: deliveries.length, counts };
      } else if (kind === 'maintenance') {
        const stored = await prisma.systemSetting.findUnique({ where: { key: cursorKey } });
        const alerts = await service().runPeriodicAlerts({ after: stored?.value || undefined, limit: 4 });
        const cursor = alerts.nextCursor || '';
        await prisma.systemSetting.upsert({ where: { key: cursorKey }, create: { key: cursorKey, value: cursor }, update: { value: cursor } });
        const files = await reconcile()({ limit: 2, olderThanMs: 3600000 });
        const expiredCounters = await prune(prisma);
        const expiredSessions = await pruneExpiredSessions(prisma);
        result = { status: files.failed ? 'partial' : 'ok', alerts: alerts.notificationsProcessed,
          moreAlerts: Boolean(cursor), files, expiredCounters, expiredSessions };
      }
      return result;
    } catch {
      logger.error('[scheduledJobs] BATCH_FAILED', { kind });
      return result;
    } finally {
      await prisma.$executeRaw`UPDATE "SystemSetting" SET "value" = ${JSON.stringify(result)}, "updatedAt" = timezone('UTC', now())
        WHERE "key" = ${key} AND "value" = ${state}`;
      logger.info('[scheduledJobs] batch', { kind, ...result });
    }
  }

  async function handler(req, res) {
    const kind = req.params.kind;
    if (!['outbox', 'maintenance'].includes(kind)) return res.status(404).json({ success: false, data: null });
    if (!authorize(req.get('Authorization'), process.env.UAM_CRON_SECRET)) {
      return res.status(401).json({ success: false, data: null, code: 'SCHEDULER_UNAUTHORIZED' });
    }
    try {
      const data = await run(kind);
      const ok = ['ok', 'busy'].includes(data.status);
      return res.status(ok ? 200 : 503).json({ success: ok, data });
    } catch {
      return res.status(503).json({ success: false, data: null, code: 'SCHEDULER_UNAVAILABLE' });
    }
  }
  return { run, handler };
}

module.exports = { createScheduledJobs, authorize };
