'use strict';
const { buildCatalog, parseCatalogQuery } = require('./jobCatalogService');
const { publicCompanyWhere, publicJobWhere } = require('./companyOperationPolicy');
const { readCommunity } = require('./companyCommunity');

// Datos de presentación únicamente. No expone contacto, NIF, correo ni decisiones internas.
function createPublicCompanyProfile(db) {
  return async (req, res) => {
    try {
      const query = parseCatalogQuery({ ...req.query, view: 'explore', limit: '12' });
      const company = await db.companyProfile.findFirst({
        where: { id: req.params.companyId, ...publicCompanyWhere, approvalStatus: 'APPROVED', user: { role: 'COMPANY', approvalStatus: 'APPROVED' } },
        select: { id: true, companyName: true, description: true, sector: true, location: true,
          user: { select: { profilePictureUrl: true } } },
      });
      if (!company) return res.status(404).json({ success: false, message: 'El perfil de esta empresa ya no está disponible.' });
      const userId = req.user.userId || req.user.id;
      const community = await readCommunity(db, company.id, userId);
      const where = { companyProfileId: company.id, ...publicJobWhere };
      const [jobs, counts, bookmarks, applications, participant] = await Promise.all([
        db.job.findMany({ where, include: { currentVersion: true } }),
        db.application.groupBy({ by: ['jobId', 'status'], where: { job: where }, _count: { _all: true } }),
        db.savedJob.findMany({ where: { userId, job: where }, select: { jobId: true, createdAt: true } }),
        db.application.findMany({ where: { userId, job: where }, select: { jobId: true } }),
        db.user.findUnique({ where: { id: userId }, select: { studentProfile: { select: {
          major: true, skills: true, languages: true, preferredTracks: true, preferredModalities: true, preferredCity: true,
        } } } }),
      ]);
      const totals = new Map();
      for (const row of counts) {
        if (!totals.has(row.jobId)) totals.set(row.jobId, {});
        totals.get(row.jobId)[row.status] = row._count._all;
      }
      const input = {
        jobs: jobs.map(job => ({ ...job, companyProfile: company, applicationCounts: totals.get(job.id) || {} })),
        query: { ...query, view: 'recommended' }, profile: participant?.studentProfile || {}, saved: new Map(bookmarks.map(row => [row.jobId, row.createdAt])),
        appliedIds: new Set(applications.map(row => row.jobId)),
      };
      let catalog = await buildCatalog(input);
      const lastPage = Math.max(1, catalog.pagination.totalPages);
      if (query.page > lastPage) catalog = await buildCatalog({ ...input, query: { ...input.query, page: lastPage } });
      return res.json({ success: true, data: {
        ...community,
        company: { id: company.id, name: company.companyName, description: company.description || '',
          sector: company.sector, location: company.location, logoUrl: company.user?.profilePictureUrl || null },
        jobs: catalog.jobs, pagination: catalog.pagination,
      } });
    } catch (error) {
      if (error.statusCode === 400) return res.status(400).json({ success: false, message: 'La página solicitada no es válida.' });
      console.error('[publicCompanyProfile]', error.code || error.name);
      return res.status(503).json({ success: false, message: 'No pudimos cargar la empresa. Inténtalo nuevamente.' });
    }
  };
}
module.exports = { createPublicCompanyProfile };
