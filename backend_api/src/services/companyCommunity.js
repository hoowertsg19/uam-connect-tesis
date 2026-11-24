'use strict';
const { publicCompanyWhere, publicJobWhere } = require('./companyOperationPolicy');
const approvedCompany = id => ({ id, ...publicCompanyWhere, approvalStatus: 'APPROVED', user: { role: 'COMPANY', approvalStatus: 'APPROVED' } });
const publishedJobs = companyProfileId => ({ companyProfileId, OR: [{ currentVersionId: { not: null } }, { publishedAt: { not: null } }, { status: 'OPEN' }] });
const photoFields = { id: true, url: true, caption: true, createdAt: true };

async function readCompanyProfileMetrics(db, companyProfileId) {
  return db.$transaction(async tx => {
    const [followers, publishedVacancies, activeVacancies] = await Promise.all([
      tx.companyFollow.count({ where: { companyProfileId } }),
      tx.job.count({ where: publishedJobs(companyProfileId) }),
      tx.job.count({ where: { companyProfileId, ...publicJobWhere } }),
    ]);
    return { followers, publishedVacancies, activeVacancies };
  }, { isolationLevel: 'RepeatableRead' });
}

async function readCommunity(db, companyProfileId, userId) {
  return db.$transaction(tx => readCommunitySnapshot(tx, companyProfileId, userId), { isolationLevel: 'RepeatableRead' });
}
async function readCommunitySnapshot(db, companyProfileId, userId) {
  const closed = { ...publishedJobs(companyProfileId), status: { in: ['CLOSED', 'ARCHIVED'] } };
  const [followers, published, completed, withSelection, subscription, photos] = await Promise.all([
    db.companyFollow.count({ where: { companyProfileId } }),
    db.job.count({ where: publishedJobs(companyProfileId) }),
    db.job.count({ where: closed }),
    db.job.count({ where: { ...closed, applications: { some: { status: 'ACCEPTED' } } } }),
    db.companyFollow.findUnique({ where: { userId_companyProfileId: { userId, companyProfileId } } }),
    db.companyPhoto.findMany({ where: { companyProfileId }, select: photoFields, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }], take: 8 }),
  ]);
  return { metrics: { followers, publishedVacancies: published, completedProcesses: completed, processesWithSelection: withSelection,
    selectionRate: completed > 0 ? Math.round(withSelection * 100 / completed) : null },
    subscription: { following: !!subscription, notificationsEnabled: subscription?.notificationsEnabled === true }, gallery: photos };
}
function createCompanyFollow(db) {
  return async (req, res) => {
    if (!['STUDENT', 'ALUMNI'].includes(req.user.role)) return res.status(403).json({ success: false, message: 'El seguimiento corresponde a participantes.' });
    const body = req.body || {};
    if (!Object.keys(body).length || Object.keys(body).some(key => !['following', 'notificationsEnabled'].includes(key) || typeof body[key] !== 'boolean') || (body.following === false && body.notificationsEnabled === true)) {
      return res.status(400).json({ success: false, message: 'Elige una opción de seguimiento válida.' });
    }
    const companyProfileId = req.params.companyId, userId = req.user.userId || req.user.id;
    try {
      const data = await db.$transaction(async tx => {
        const company = await tx.companyProfile.findFirst({ where: approvedCompany(companyProfileId), select: { id: true } });
        if (!company) throw Object.assign(new Error('La empresa ya no está disponible.'), { statusCode: 404 });
        await tx.$queryRaw`SELECT id FROM "CompanyProfile" WHERE id = ${companyProfileId} FOR UPDATE`;
        const where = { userId_companyProfileId: { userId, companyProfileId } };
        if (body.following === false) await tx.companyFollow.deleteMany({ where: { userId, companyProfileId } });
        else if (body.following === true) await tx.companyFollow.upsert({ where,
          create: { userId, companyProfileId, notificationsEnabled: body.notificationsEnabled ?? true },
          update: typeof body.notificationsEnabled === 'boolean' ? { notificationsEnabled: body.notificationsEnabled } : {} });
        else {
          const updated = await tx.companyFollow.updateMany({ where: { userId, companyProfileId }, data: { notificationsEnabled: body.notificationsEnabled } });
          if (!updated.count) throw Object.assign(new Error('Vuelve a seguir a la empresa antes de activar sus avisos.'), { statusCode: 409 });
        }
        const [record, followers] = await Promise.all([tx.companyFollow.findUnique({ where }), tx.companyFollow.count({ where: { companyProfileId } })]);
        return { following: !!record, notificationsEnabled: record?.notificationsEnabled === true, followers };
      });
      return res.json({ success: true, data });
    } catch (error) {
      const code = error.statusCode || 503;
      return res.status(code).json({ success: false, message: error.statusCode ? error.message : 'No pudimos aplicar el cambio. Tu selección anterior sigue vigente.' });
    }
  };
}

// Se ejecuta dentro de la transacción de primera publicación aprobada.
// Inserción por lotes e idempotencia por oportunidad/persona: sin correos ni avisos de revisiones.
async function notifyCompanyFollowers(tx, { job, version, now = new Date() }) {
  if (job.currentVersionId || job.publishedAt) return 0;
  const followers = await tx.companyFollow.findMany({ where: { companyProfileId: job.companyProfileId,
    notificationsEnabled: true, createdAt: { lte: now }, user: { role: { in: ['STUDENT', 'ALUMNI'] }, approvalStatus: 'APPROVED' } }, select: { userId: true } });
  let delivered = 0;
  for (let start = 0; start < followers.length; start += 500) {
    const result = await tx.notification.createMany({ skipDuplicates: true, data: followers.slice(start, start + 500).map(f => ({
      userId: f.userId, eventKey: `COMPANY_NEW_JOB:${job.id}`, type: 'COMPANY_NEW_JOB', channel: 'IN_APP', deliveryStatus: 'SENT', sentAt: now,
      message: `${job.companyProfile.companyName}: ${version.title}`,
      metadata: { companyId: job.companyProfileId, companyName: job.companyProfile.companyName, jobId: job.id, jobVersionId: version.id },
    })) });
    delivered += result.count;
  }
  return delivered;
}
module.exports = { approvedCompany, publishedJobs, photoFields, readCommunity, readCompanyProfileMetrics, createCompanyFollow, notifyCompanyFollowers };
