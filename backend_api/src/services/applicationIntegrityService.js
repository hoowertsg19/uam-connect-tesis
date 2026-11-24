'use strict';

const domainError = (message, statusCode = 409, code = 'INVALID_STATUS_TRANSITION') =>
  Object.assign(new Error(message), { statusCode, code });

// Todos los escritores comparten el mismo orden. La primera lectura es solo el
// identificador inmutable del padre; ningún estado leído antes del candado decide.
async function lockApplication(tx, applicationId) {
  const pointer = await tx.application.findUnique({ where: { id: applicationId }, select: { jobId: true } });
  if (!pointer) throw domainError('Postulación no encontrada.', 404, 'APPLICATION_NOT_FOUND');
  const jobs = await tx.$queryRaw`SELECT * FROM "Job" WHERE id = ${pointer.jobId} FOR UPDATE`;
  const applications = await tx.$queryRaw`SELECT * FROM "Application" WHERE id = ${applicationId} FOR UPDATE`;
  const application = applications[0];
  if (!jobs[0] || !application || application.jobId !== pointer.jobId) {
    throw domainError('Postulación no encontrada.', 404, 'APPLICATION_NOT_FOUND');
  }
  return { application, job: jobs[0] };
}

function assertCompanyTransition(application, status) {
  const next = { PENDING: ['REVIEWING'], REVIEWING: ['ACCEPTED', 'REJECTED'] };
  if (!(next[application.status] || []).includes(status)) {
    throw domainError(`No se puede cambiar de "${application.status}" a "${status}".`);
  }
}

module.exports = { domainError, lockApplication, assertCompanyTransition };
