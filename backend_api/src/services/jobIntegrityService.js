'use strict';
const { lockOperatingCompany } = require('./companyOperationPolicy');
const { domainError } = require('./applicationIntegrityService');
const MATERIAL_FIELDS = [
  'title', 'description', 'requirements', 'sector', 'opportunityType', 'targetCareers',
  'location', 'modality', 'offersSalary', 'salaryMin', 'salaryMax', 'salaryRange',
  'slotsAvailable', 'applicationLimit', 'schedule', 'contactDetails', 'benefitsConditions', 'applicationDeadline',
];
async function lockCompanyJob(tx, jobId, companyProfileId, include = undefined) {
  await lockOperatingCompany(tx, companyProfileId);
  const rows = await tx.$queryRaw`SELECT * FROM "Job" WHERE id = ${jobId} FOR UPDATE`;
  if (!rows[0] || rows[0].companyProfileId !== companyProfileId) throw domainError('Oportunidad no encontrada.', 404, 'JOB_NOT_FOUND');
  const job = await tx.job.findUnique({ where: { id: jobId }, ...(include ? { include } : {}) });
  if (!job || job.companyProfileId !== companyProfileId) throw domainError('Oportunidad no encontrada.', 404, 'JOB_NOT_FOUND');
  return job;
}
const snapshotData = (version) => Object.fromEntries(MATERIAL_FIELDS.map((field) => [field, version[field]]));
const normalized = (value, field) => field === 'applicationDeadline' && value ? new Date(value).toISOString() : value ?? null;
const hasMaterialChanges = (job, version) => !version || MATERIAL_FIELDS.some((field) => JSON.stringify(normalized(job[field], field)) !== JSON.stringify(normalized(version[field], field)));
module.exports = { lockCompanyJob, snapshotData, hasMaterialChanges };
