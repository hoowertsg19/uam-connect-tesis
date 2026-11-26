'use strict';

const RETRY_MINUTES = [1, 5, 15, 60];
const { renderNotificationEmail } = require('../utils/emailTemplates');
const { brandAttachments } = require('../utils/brand');
const pilot = require('../config/academicPilot');

function managuaCalendar(date) {
  const local = new Date(+date - 6 * 3600000);
  const weekday = local.getUTCDay() || 7;
  const thursday = new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate()));
  thursday.setUTCDate(thursday.getUTCDate() + 4 - weekday);
  const isoYear = thursday.getUTCFullYear();
  const first = new Date(Date.UTC(isoYear, 0, 1));
  const week = Math.ceil((((thursday - first) / 86400000) + 1) / 7);
  return { weekKey: `${isoYear}-W${String(week).padStart(2, '0')}`, weekday, hour: local.getUTCHours() };
}

function createNotificationOutboxService({ db, mailer, now = () => new Date(), decryptSecurityMail, leaseMs = 120000, env = process.env } = {}) {
  const client = () => db || require('../config/prisma');
  const mail = () => mailer || require('../utils/mailer').getMailer();
  const decrypt = value => (decryptSecurityMail || require('./securityChallengeService').decryptSecurityMail)(value);

  async function enqueueNotification(tx, { eventKey, userId, type, message, metadata = null, sendEmail = false, emailSubject = null, emailHtml = null }) {
    const transaction = tx || client();
    const common = { eventKey, userId, type, message };
    // Payload de seguridad jamás se copia al buzón IN_APP.
    const publicMetadata = { ...(metadata || {}) };
    delete publicMetadata.securityPayload;
    delete publicMetadata.emailHtml;
    // Sólo estas dos categorías son opcionales; correo y seguridad conservan su flujo.
    let allowInApp = true;
    if (type === 'NEW_APPLICANT' || (type === 'VACANCY_STATUS' && metadata?.status === 'OPEN')) {
      const prefs = await transaction.companyProfile.findUnique({where:{userId},select:{notifyNewApplicants:true,notifyJobApproval:true}});
      allowInApp = type === 'NEW_APPLICANT' ? prefs?.notifyNewApplicants !== false : prefs?.notifyJobApproval !== false;
    }
    if (type === 'APPLICATION_STATUS') {
      const participant = await transaction.user.findUnique({ where: { id: userId }, select: { notificationPreferences: true } });
      const preferences = participant?.notificationPreferences || {};
      allowInApp = preferences.applicationUpdates !== false;
      sendEmail = sendEmail && preferences.applicationEmail !== false;
    }
    const inAppRecord = allowInApp ? await transaction.notification.upsert({
      where: { eventKey_userId_channel: { eventKey, userId, channel: 'IN_APP' } }, update: {},
      create: { ...common, channel: 'IN_APP', deliveryStatus: 'SENT', sentAt: now(), metadata: publicMetadata },
    }) : null;
    let emailRecord = null;
    if (sendEmail && pilot.enabled(env)) {
      const user = await transaction.user.findUnique({ where: { id: userId }, select: { email: true } });
      sendEmail = !!pilot.recipientFor(user?.email, env);
    }
    if (sendEmail) emailRecord = await transaction.notification.upsert({
      where: { eventKey_userId_channel: { eventKey, userId, channel: 'EMAIL' } }, update: {},
      create: { ...common, channel: 'EMAIL', deliveryStatus: 'PENDING', nextAttemptAt: now(), metadata: { ...(metadata || {}), emailSubject: emailSubject || 'Notificación UAM Connect', ...(emailHtml ? { emailHtml } : {}) } },
    });
    await require('./pushNotifications').enqueuePush(transaction, inAppRecord);
    return { inAppRecord, emailRecord };
  }

  async function claimPendingEmails(limit) {
    const date = now();
    const lockedUntil = new Date(+date + leaseMs);
    const take = Math.min(5, Math.max(1, Math.floor(Number(limit) || 5)));
    const academic = pilot.enabled(env);
    const cutover = academic ? pilot.mailCutover(env) : null;
    if (academic && cutover === null) return [];
    const afterCutover = cutover === null ? null : new Date(cutover);
    await client().notification.updateMany({
      where: { channel: 'EMAIL', deliveryStatus: 'PROCESSING', attempts: { gte: 5 }, lockedUntil: { lte: date },
        ...(afterCutover && { createdAt: { gte: afterCutover } }) },
      data: { deliveryStatus: 'FAILED', lockedUntil: null, lastError: 'DELIVERY_OUTCOME_UNKNOWN' },
    });
    return client().$transaction(tx => tx.$queryRaw`
      WITH candidates AS (
        SELECT id FROM "Notification"
        WHERE channel = 'EMAIL' AND "deliveryStatus" IN ('PENDING', 'PROCESSING', 'BLOCKED')
          AND (${afterCutover}::timestamp IS NULL OR "createdAt" >= ${afterCutover}::timestamp)
          AND "nextAttemptAt" <= ${date}
          AND ("lockedUntil" IS NULL OR "lockedUntil" <= ${date}) AND attempts < 5
        ORDER BY "createdAt" ASC LIMIT ${take} FOR UPDATE SKIP LOCKED
      )
      UPDATE "Notification" AS n
      SET "deliveryStatus" = 'PROCESSING', attempts = attempts + 1, "lockedUntil" = ${lockedUntil}
      FROM candidates WHERE n.id = candidates.id
      RETURNING n.*, (SELECT email FROM "User" WHERE id = n."userId") AS recipient
    `);
  }

  async function finalize(item, data) {
    const result = await client().notification.updateMany({
      where: { id: item.id, deliveryStatus: 'PROCESSING', lockedUntil: item.lockedUntil, attempts: item.attempts },
      data: { ...data, lockedUntil: null },
    });
    return result.count === 1;
  }

  async function terminalPilotMail(item, reason) {
    const metadata = { ...(item.metadata || {}) };
    delete metadata.securityPayload;
    await finalize(item, { deliveryStatus: 'FAILED', lastError: reason, metadata });
    return { id: item.id, status: 'FAILED' };
  }

  async function pilotChallengeIsCurrent(item, security) {
    const event = item.eventKey?.match(/^SECURITY:(EMAIL|RESET):([^:]+):(.+)$/);
    const template = security?.templateId;
    if (!event) return !item.eventKey?.startsWith('SECURITY:') && template !== 'verify-email' && template !== 'password-reset';
    const [, kind, id, issuedAt] = event;
    if (template !== (kind === 'EMAIL' ? 'verify-email' : 'password-reset')) return false;
    const model = kind === 'EMAIL' ? client().emailVerificationChallenge : client().passwordResetToken;
    const challenge = await model.findUnique({
      where: { id },
      select: { userId: true, consumedAt: true, expiresAt: true, sentAt: true, attempts: true },
    });
    return !!challenge && challenge.userId === item.userId && !challenge.consumedAt
      && challenge.attempts < 5 && +new Date(challenge.expiresAt) > +now()
      && challenge.sentAt?.toISOString() === issuedAt;
  }

  async function deliver(item) {
    const academic = pilot.enabled(env);
    const cutover = academic ? pilot.mailCutover(env) : null;
    if (academic && cutover !== null && +new Date(item.createdAt) < cutover) {
      return terminalPilotMail(item, 'PILOT_MAIL_BEFORE_CUTOVER');
    }
    if (academic && !pilot.recipientFor(item.recipient, env)) {
      return terminalPilotMail(item, 'PILOT_MAIL_RECIPIENT_FORBIDDEN');
    }
    const transport = mail();
    if (!transport.ready) {
      await finalize(item, { deliveryStatus: 'BLOCKED', attempts: item.attempts - 1, lastError: transport.reason || 'MAIL_CONFIGURATION_REQUIRED', nextAttemptAt: new Date(+now() + 60000) });
      return { id: item.id, status: 'BLOCKED' };
    }
    if (!item.recipient) {
      await finalize(item, { deliveryStatus: 'FAILED', lastError: 'RECIPIENT_MISSING' });
      return { id: item.id, status: 'FAILED' };
    }
    try {
      const metadata = item.metadata && typeof item.metadata === 'object' ? { ...item.metadata } : {};
      let security = null;
      if (metadata.securityPayload) {
        try {
          security = decrypt(metadata.securityPayload);
        } catch (error) {
          if (error.code === 'SECURITY_CONFIGURATION_REQUIRED') {
            await finalize(item, {
              deliveryStatus: 'BLOCKED', attempts: item.attempts - 1,
              lastError: 'SECURITY_CONFIGURATION_REQUIRED', nextAttemptAt: new Date(+now() + 60000),
            });
            return { id: item.id, status: 'BLOCKED' };
          }
          // Un mensaje cifrado con otra clave no se reenvía ni se descifra con claves antiguas.
          await finalize(item, { deliveryStatus: 'FAILED', lastError: 'SECURITY_PAYLOAD_INVALID_OR_STALE' });
          return { id: item.id, status: 'FAILED' };
        }
      }
      if (academic && !await pilotChallengeIsCurrent(item, security)) {
        return terminalPilotMail(item, 'PILOT_OTP_STALE');
      }
      const content = renderNotificationEmail(item, security, { supportEmail: env.SUPPORT_EMAIL });
      await transport.sendMail({
        from: transport.from, to: item.recipient, subject: metadata.emailSubject || 'Notificación UAM Connect',
        ...content,
        // El trabajador nunca envía adjuntos curriculares.
        attachments: brandAttachments(),
      });
      delete metadata.securityPayload;
      const saved = await finalize(item, { deliveryStatus: 'SENT', sentAt: now(), lastError: null, metadata });
      return { id: item.id, status: saved ? 'SENT' : 'LEASE_LOST' };
    } catch {
      const terminal = item.attempts >= 5;
      await finalize(item, { deliveryStatus: terminal ? 'FAILED' : 'PENDING', lastError: 'MAIL_DELIVERY_FAILED', nextAttemptAt: new Date(+now() + (RETRY_MINUTES[item.attempts - 1] || 60) * 60000) });
      return { id: item.id, status: terminal ? 'FAILED' : 'RETRY_SCHEDULED' };
    }
  }

  async function flushPendingEmails(limit = 25) {
    const claimed = await claimPendingEmails(limit);
    const results = [];
    // Se reservan sólo cinco: todos comienzan inmediatamente, sin agotar lease en una cola interna.
    results.push(...await Promise.all(claimed.map(deliver)));
    return results;
  }

  async function runPeriodicAlerts({ after, limit } = {}) {
    const date = now();
    const calendar = managuaCalendar(date);
    const row = await client().systemSetting.findUnique({ where: { key: 'operational_config' } });
    const settings = row?.value ? JSON.parse(row.value) : {};
    const staleJobDays = Number.isInteger(settings.staleJobDays) && settings.staleJobDays >= 7 && settings.staleJobDays <= 180 ? settings.staleJobDays : 30;
    const admins = await client().user.findMany({ where: { role: 'ADMIN' }, select: { id: true }, ...(limit && { take: 21 }) });
    if (limit && admins.length > 20) throw new Error('SCHEDULED_ADMIN_BATCH_LIMIT');
    const rows = await client().job.findMany({
      ...(limit && { take: limit + 1, orderBy: { id: 'asc' } }),
      where: { ...(after && { id: { gt: after } }), status: 'OPEN', updatedAt: { lt: new Date(+date - staleJobDays * 86400000) }, applications: { none: { updatedAt: { gte: new Date(+date - staleJobDays * 86400000) } } }, events: { none: { createdAt: { gte: new Date(+date - staleJobDays * 86400000) } } } },
      include: { companyProfile: { select: { userId: true, companyName: true } } },
    });
    const staleJobs = limit ? rows.slice(0, limit) : rows;
    let notificationsProcessed = 0;
    await client().$transaction(async tx => {
      for (const job of staleJobs) {
        const recipients = new Set([...admins.map(admin => admin.id), job.companyProfile?.userId].filter(Boolean));
        for (const userId of recipients) {
          await enqueueNotification(tx, {
            eventKey: `STALE_JOB:${job.id}:${calendar.weekKey}`, userId, type: 'VACANCY_STATUS', sendEmail: true,
            message: `La publicación "${job.title}" lleva más de ${staleJobDays} días abierta sin movimiento. Revise si corresponde pausarla o cerrarla.`,
            metadata: { jobId: job.id, staleJobDays }, emailSubject: 'Oportunidad sin movimiento | UAM Connect',
          });
          notificationsProcessed++;
        }
      }
      // Solo lunes desde las 08:00 locales; claves por semana ISO, incluso sin pendientes.
      if (settings.weeklyDigestEnabled !== false && calendar.weekday === 1 && calendar.hour >= 8) {
        const [pendingCompanies, pendingAlumni, pendingJobs] = await Promise.all([
          tx.companyProfile.count({ where: { approvalStatus: 'PENDING' } }),
          tx.user.count({ where: { role: 'ALUMNI', approvalStatus: 'PENDING' } }),
          tx.job.count({ where: { status: 'PENDING_APPROVAL' } }),
        ]);
        for (const admin of admins) {
          await enqueueNotification(tx, {
            eventKey: `WEEKLY_DIGEST:${admin.id}:${calendar.weekKey}`, userId: admin.id, type: 'SYSTEM', sendEmail: true,
            message: `Resumen operativo: ${pendingCompanies} empresa(s), ${pendingAlumni} egresado(s) y ${pendingJobs} oportunidad(es) pendientes de revisión.`,
            metadata: { pendingCompanies, pendingAlumni, pendingJobs }, emailSubject: 'Resumen semanal | UAM Connect',
          });
          notificationsProcessed++;
        }
      }
    });
    return { staleJobsCount: staleJobs.length, notificationsProcessed,
      ...(limit && { nextCursor: rows.length > limit ? staleJobs.at(-1).id : null }) };
  }
  return { enqueueNotification, flushPendingEmails, runPeriodicAlerts };
}

let service;
const defaultService = () => service || (service = createNotificationOutboxService());
module.exports = {
  createNotificationOutboxService, managuaCalendar,
  enqueueNotification: (...args) => defaultService().enqueueNotification(...args),
  flushPendingEmails: (...args) => defaultService().flushPendingEmails(...args),
  runPeriodicAlerts: (...args) => defaultService().runPeriodicAlerts(...args),
};
