'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const dotenvPath = require.resolve('dotenv');
require.cache[dotenvPath] = { id: dotenvPath, filename: dotenvPath, loaded: true, exports: { config: () => ({}) } };
const { createPublicCompanyProfile } = require('../src/services/publicCompanyProfile');
const result = () => ({ code: 200, status(code) { this.code = code; return this; }, json(body) { this.body = body; return this; } });
const req = query => ({ user: { userId: 'participant' }, params: { companyId: 'company' }, query });
function fixture() {
  const company = { id: 'company', companyName: 'Empresa', sector: 'Tecnología', location: 'Managua', description: 'Presentación', user: { profilePictureUrl: null }, contactName: 'PRIVATE', nif: 'PRIVATE', rejectionReason: 'PRIVATE', phone: 'PRIVATE', email: 'PRIVATE' };
  const version = { id: 'published', title: 'Oferta publicada', description: 'Descripción pública', requirements: 'SQL', modality: 'REMOTE', opportunityType: 'INTERNSHIP', sector: 'Tecnología', location: 'Managua', slotsAvailable: 1, applicationLimit: 25, offersSalary: false, targetCareers: [], applicationDeadline: new Date('2050-01-01') };
  return {
    $transaction: async function (run) { return run(this); },
    companyProfile: { findFirst: async ({ where, select }) => {
      assert.deepEqual(where, { id: 'company', operationStatus: 'ENABLED', approvalStatus: 'APPROVED', user: { role: 'COMPANY', approvalStatus: 'APPROVED' } });
      for (const key of ['nif', 'contactName', 'email', 'phone', 'rejectionReason']) assert.equal(select[key], undefined);
      return company;
    } },
    job: { count: async () => 0, findMany: async ({ where }) => { assert.deepEqual(where, { companyProfileId: 'company', status: 'OPEN', reactivationReviewRequired: false, companyProfile: { operationStatus: 'ENABLED' } }); return Array.from({ length: 14 }, (_, i) => ({ id: `job-${i}`, title: 'DRAFT_PRIVATE', status: 'OPEN', currentVersion: { ...version, id: `version-${i}` } })); } },
    companyFollow: { count: async () => 0, findUnique: async () => null },
    companyPhoto: { findMany: async () => [] },
    user: { findUnique: async () => ({ studentProfile: null }) },
    application: {
      groupBy: async ({ where }) => { assert.equal(where.job.companyProfileId, 'company'); return [{ jobId: 'job-0', status: 'ACCEPTED', _count: { _all: 1 } }]; },
      findMany: async ({ where }) => { assert.equal(where.userId, 'participant'); return [{ jobId: 'job-1' }]; },
    },
    savedJob: { findMany: async ({ where }) => { assert.equal(where.userId, 'participant'); return [{ jobId: 'job-1', createdAt: new Date() }]; } },
  };
}
test('perfil público seguro: sólo empresa aprobada, datos públicos y versiones publicadas con capacidad real', async () => {
  const res = result(); await createPublicCompanyProfile(fixture())(req({}), res);
  assert.equal(res.code, 200); assert.equal(res.body.data.pagination.total, 13);
  assert.equal(res.body.data.jobs.length, 12);
  assert.ok(res.body.data.jobs.every(j => j.title === 'Oferta publicada'));
  assert.ok(res.body.data.jobs.every(j => j.companyProfile.id === 'company'));
  assert.equal(res.body.data.jobs.find(j => j.id === 'job-1').saved, true);
  assert.equal(res.body.data.jobs.find(j => j.id === 'job-1').hasApplied, true);
  assert.doesNotMatch(JSON.stringify(res.body), /PRIVATE|DRAFT_PRIVATE/);
});
test('paginación estable y parámetros inválidos no consultan empresas', async () => {
  let res = result(); await createPublicCompanyProfile(fixture())(req({ page: '2' }), res);
  assert.equal(res.body.data.jobs.length, 1); assert.equal(res.body.data.pagination.page, 2);
  res = result(); await createPublicCompanyProfile(fixture())(req({ page: '999' }), res);
  assert.equal(res.body.data.jobs.length, 1); assert.equal(res.body.data.pagination.page, 2);
  for (const page of ['0', '-1', '1oops', ['1'], '1000001']) {
    res = result(); await createPublicCompanyProfile({})(req({ page }), res); assert.equal(res.code, 400);
  }
});
test('empresa no disponible no consulta vacantes ni revela detalles', async () => {
  const res = result(); await createPublicCompanyProfile({ companyProfile: { findFirst: async () => null } })(req({}), res);
  assert.equal(res.code, 404); assert.equal(res.body.success, false);
});
test('error de red o almacenamiento devuelve estado recuperable', async () => {
  const res = result(); await createPublicCompanyProfile({ companyProfile: { findFirst: async () => { throw Object.assign(new Error('fixture'), { code: 'OFFLINE' }); } } })(req({}), res);
  assert.equal(res.code, 503);
});
