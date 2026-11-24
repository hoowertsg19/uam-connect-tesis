'use strict';

function createNotificationWorker({ outbox, cleanup, push, now = () => Date.now(), logger = console, periodicIntervalMs = 30000, heartbeatPath = process.env.WORKER_HEARTBEAT_PATH } = {}) {
  let active;
  let timer;
  let lastPeriodicAt = -Infinity;
  const service = () => outbox || require('../services/notificationOutboxService');
  const cleanupIntents = () => cleanup || require('../utils/cvStorage').reconcileUploadIntents;
  let components = { outbox: 'UNKNOWN', alerts: 'UNKNOWN', cleanup: 'UNKNOWN' };
  let lastSuccessAt = null;
  async function recordHeartbeat() {
    if (!heartbeatPath) return;
    const fs = require('node:fs/promises');
    const path = require('node:path');
    const healthy = Object.values(components).every(value => value === 'OK');
    if (healthy) lastSuccessAt = new Date(now()).toISOString();
    const value = { schemaVersion: 1, healthy, checkedAt: new Date(now()).toISOString(), lastSuccessAt, components };
    const temporary = `${heartbeatPath}.${process.pid}.tmp`;
    await fs.mkdir(path.dirname(heartbeatPath), { recursive: true, mode: 0o700 });
    await fs.writeFile(temporary, JSON.stringify(value), { mode: 0o600 });
    await fs.rename(temporary, heartbeatPath);
  }
  async function cycle() {
    try { await service().flushPendingEmails(25); components.outbox = 'OK'; }
    catch { components.outbox = 'FAILED'; logger.error('[worker] OUTBOX_CYCLE_FAILED'); }
    if (process.env.PUSH_ENABLED === 'true') {
      try { await (push || require('../services/pushNotifications').createPushService({ db: require('../config/prisma') })).flush(); components.push = 'OK'; }
      catch { components.push = 'FAILED'; logger.error('[worker] PUSH_CYCLE_FAILED'); }
    }
    if (now() - lastPeriodicAt >= periodicIntervalMs) {
      lastPeriodicAt = now();
      try { await service().runPeriodicAlerts(); components.alerts = 'OK'; }
      catch { components.alerts = 'FAILED'; logger.error('[worker] PERIODIC_ALERTS_FAILED'); }
      try { await cleanupIntents()({ limit: 50, olderThanMs: 3600000 }); components.cleanup = 'OK'; }
      catch { components.cleanup = 'FAILED'; logger.error('[worker] UPLOAD_RECONCILIATION_FAILED'); }
    }
    try { await recordHeartbeat(); }
    catch { logger.error('[worker] HEARTBEAT_WRITE_FAILED'); }
  }
  function tick() {
    if (active) return active;
    active = cycle().finally(() => { active = null; });
    return active;
  }
  function start() {
    if (timer) return;
    void tick();
    timer = setInterval(() => void tick(), 5000);
  }
  async function stop() { if (timer) clearInterval(timer); timer = null; if (active) await active; }
  return { tick, start, stop };
}

if (require.main === module) {
  // Cada proceso carga su configuración antes de resolver Prisma y el correo.
  require('dotenv').config({ quiet: true });
  require('../config/runtimeSecurity').validateRuntimeSecurity(process.env, { requireJwt: false });
  require('../config/localPostgres').useLocalPostgres('worker');
  const worker = createNotificationWorker();
  worker.start();
  for (const signal of ['SIGTERM', 'SIGINT']) process.once(signal, async () => {
    await worker.stop();
    const prisma = require('../config/prisma');
    await prisma.$disconnect();
    require('../utils/mailer').getMailer().close();
    process.exit(0);
  });
}
module.exports = { createNotificationWorker };
