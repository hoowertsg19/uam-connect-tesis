'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const dotenvPath = require.resolve('dotenv');
require.cache[dotenvPath] = { id: dotenvPath, filename: dotenvPath, loaded: true, exports: { config: () => ({}) } };
const db = {};
const prismaPath = require.resolve('../src/config/prisma');
require.cache[prismaPath] = { id: prismaPath, filename: prismaPath, loaded: true, exports: db };
const company = require('../src/controllers/companyController');
const vacancy = require('../src/services/vacancyService');
const fixture = (status) => ({ id: 'j', companyProfileId: 'c', title: 'Oferta', description: 'Descripción', requirements: 'Requisitos', opportunityType: 'VACANCY', modality: 'REMOTE', location: 'Remoto', targetCareers: ['Ingeniería'], schedule: 'Medio tiempo', contactDetails: 'rrhh@company.example', benefitsConditions: 'Experiencia', slotsAvailable: 2, applicationLimit: 20, currentVersionId: status === 'DRAFT' ? null : 'version', currentVersion: { id: 'version', title: 'Oferta' }, status, _count: { applications: 0, versions: 0, decisions: 0 } });
function scenario(before, after) {
  let stored = fixture(after); let deleted = false; const queries = [];
  db.companyProfile = { findUnique: async () => ({ id: 'c', approvalStatus: 'APPROVED', user: { email: 'rrhh@company.example' } }) };
  db.job = { findUnique: async () => fixture(before), findFirst: async () => fixture(before), delete: async () => { deleted = true; } };
  db.jobEvent = { findFirst: async () => null };
  const tx = {
    $queryRaw: async (sql) => {
      const query = String(sql);
      queries.push(query);
      return query.includes('"CompanyProfile"') ? [{ operationStatus: 'ENABLED' }] : [stored];
    },
    job: { findUnique: async () => stored, findFirst: async () => stored, update: async ({ data }) => { stored = { ...stored, ...data }; return stored; }, delete: async () => { deleted = true; } },
    jobEvent: { create: async () => ({ id: 'event' }), findFirst: async () => null, deleteMany: async () => ({ count: 0 }) },
    activityLog: { create: async () => ({}) },
  };
  db.$transaction = async (run) => run(tx);
  return { status: () => stored.status, deleted: () => deleted, queries };
}
const req = (body = {}) => ({ params: { jobId: 'j' }, user: { userId: 'u' }, body });
const res = () => ({ status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; } });

test('guardar no saca de revisión una oportunidad enviada por otra petición', async () => {
  const s = scenario('DRAFT', 'PENDING_APPROVAL');
  await assert.rejects(vacancy.saveDraftVacancyForCompany({ userId: 'u', jobId: 'j', payload: { title: 'Cambio' } }), { statusCode: 409 });
  assert.equal(s.status(), 'PENDING_APPROVAL');
});
test('enviar no crea una segunda revisión basada en una lectura vieja', async () => {
  const s = scenario('DRAFT', 'PENDING_APPROVAL');
  await assert.rejects(vacancy.publishDraftVacancyForCompany({ userId: 'u', jobId: 'j', payload: {}, notifyAdmins: false }), { statusCode: 409 });
  assert.equal(s.status(), 'PENDING_APPROVAL');
});
for (const [name, method, before, after, body] of [
  ['revisar', 'reviseMyJob', 'OPEN', 'CLOSED', {}],
  ['descartar', 'discardJobRevision', 'PAUSED', 'PENDING_APPROVAL', {}],
  ['pausar', 'updateMyJobStatus', 'OPEN', 'CLOSED', { status: 'PAUSED' }],
  ['eliminar', 'deleteMyJob', 'DRAFT', 'PENDING_APPROVAL', {}],
]) test(`${name} valida el estado confirmado bajo el candado de Job`, async () => {
  const s = scenario(before, after); const response = res();
  await company[method](req(body), response);
  assert.equal(response.code, 409);
  assert.equal(s.status(), after); assert.equal(s.deleted(), false);
  assert.match(s.queries[0], /FROM "CompanyProfile".*FOR SHARE/s);
  assert.match(s.queries[1], /FROM "Job".*FOR UPDATE/s);
});
