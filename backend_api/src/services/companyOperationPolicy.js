'use strict';

const suspendedMessage = 'Tu empresa está suspendida. Consulta tus avisos o comunícate con la administración de UAM Connect.';
const publicCompanyWhere = Object.freeze({ operationStatus: 'ENABLED' });
const publicJobWhere = Object.freeze({ status: 'OPEN', reactivationReviewRequired: false, companyProfile: publicCompanyWhere });
const operationSelection = { operationStatus: true, operationRevision: true, lastSuspendedAt: true };
const domain = (message, statusCode, code) => Object.assign(new Error(message), { statusCode, code });

function assertCompanyEnabled(company) {
  if (company?.operationStatus === 'SUSPENDED') throw domain(suspendedMessage, 403, 'COMPANY_SUSPENDED');
}

async function lockCompanyState(tx, companyId) {
  // La operación y la suspensión comparten este bloqueo antes de bloquear la vacante.
  const [company] = await tx.$queryRaw`SELECT "operationStatus"::text FROM "CompanyProfile" WHERE id = ${companyId} FOR SHARE`;
  return company;
}

async function lockOperatingCompany(tx, companyId) {
  assertCompanyEnabled(await lockCompanyState(tx, companyId));
}

function isPublicJob(job) {
  return job?.status === 'OPEN' && !job.reactivationReviewRequired && job.companyProfile?.operationStatus !== 'SUSPENDED';
}

function operationState(company) {
  return {
    approvalStatus: company.approvalStatus,
    operationStatus: company.operationStatus,
    operationRevision: company.operationRevision,
    lastSuspendedAt: company.lastSuspendedAt,
    canOperate: company.approvalStatus === 'APPROVED' && company.operationStatus === 'ENABLED',
  };
}

module.exports = { suspendedMessage, publicCompanyWhere, publicJobWhere, operationSelection, domain, assertCompanyEnabled, lockCompanyState, lockOperatingCompany, isPublicJob, operationState };
