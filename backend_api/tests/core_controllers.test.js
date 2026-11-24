'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const dotenvPath = require.resolve('dotenv');
require.cache[dotenvPath] = { id: dotenvPath, filename: dotenvPath, loaded: true, exports: { config: () => ({ parsed: {} }) } };
const prismaPath = require.resolve('../src/config/prisma');
const database = {};
require.cache[prismaPath] = { id: prismaPath, filename: prismaPath, loaded: true, exports: database };
const company = require('../src/controllers/companyController');
const participant = require('../src/controllers/participantController');
const request = (body = {}) => ({ user: { userId: 'owner', role: 'STUDENT' }, params: { applicationId: 'a', jobId: 'j' }, body, headers: {} });
const result = () => ({ status(code) { this.code = code; return this; }, json(body) { this.body = body; return this; } });

test('dashboard pagina y filtra candidatos sólo de la empresa autenticada', async () => {
  database.companyProfile = { findUnique: async () => ({ id: 'own-company', companyName: 'Empresa' }) };
  database.job = { count: async () => 2 };
  database.application = {
    count: async ({ where }) => { assert.equal(where.job.companyProfileId, 'own-company'); return 9; },
    findMany: async (query) => {
      assert.deepEqual(query.where, { job: { companyProfileId: 'own-company' }, status: 'REVIEWING' });
      assert.equal(query.skip, 4); assert.equal(query.take, 4);
      assert.deepEqual(query.orderBy, [{ appliedAt: 'desc' }, { id: 'asc' }]);
      return [{ id: 'application', status: 'REVIEWING', appliedAt: new Date(), job: { id: 'job', title: 'Oferta' }, user: { studentProfile: { firstName: 'Ana', lastName: 'Pérez' } } }];
    },
  };
  const req = { user: { userId: 'owner' }, query: { candidatesPage: '2', candidateStatus: 'REVIEWING' } };
  let res = result(); await company.getDashboard(req, res);
  assert.equal(res.code, 200);
  assert.deepEqual(res.body.data.candidatesPagination, { page: 2, total: 9, totalPages: 3, limit: 4 });
  assert.equal(res.body.data.recentCandidates[0].applicationId, 'application');
  for (const query of [{ candidatesPage: '-1' }, { candidatesPage: '2x' }, { candidateStatus: 'INVALID' }]) {
    res = result(); await company.getDashboard({ ...req, query }, res); assert.equal(res.code, 400);
  }
});

test('no sobrescribe una decisión final confirmada entre lectura y transacción', async () => {
  let storedStatus = 'ACCEPTED';
  database.companyProfile = { findUnique: async () => ({ id: 'company' }) };
  database.application = { findUnique: async () => ({ id: 'a', jobId: 'j', userId: 'owner', status: 'REVIEWING', job: { companyProfileId: 'company', title: 'Oferta' } }) };
  database.$transaction = async (run) => run({
    $queryRaw: async (strings) => String(strings).includes('FROM "Job"')
      ? [{ id: 'j', companyProfileId: 'company', slotsAvailable: 2, status: 'OPEN', title: 'Oferta' }]
      : [{ id: 'a', jobId: 'j', userId: 'owner', status: storedStatus }],
    application: {
      findUnique: async () => ({ id: 'a', jobId: 'j', userId: 'owner', status: storedStatus }),
      update: async ({ data }) => { storedStatus = data.status; return { id: 'a', jobId: 'j', ...data }; },
    },
    applicationEvent: { create: async () => ({ id: 'event' }) },
    activityLog: { create: async () => ({}) },
    notification: { upsert: async () => ({ id: 'notice' }), create: async () => ({ id: 'notice' }) },
  });
  const res = result();
  await company.updateApplicationStatus(request({ status: 'REJECTED' }), res);
  assert.equal(res.code, 409);
  assert.equal(storedStatus, 'ACCEPTED');
});

test('exige versión publicada y UUID de intención antes de procesar postulación', async () => {
  database.user = { findUnique: async () => null };
  const res = result();
  await participant.applyToJob(request(), res);
  assert.equal(res.code, 400);
  assert.equal(res.body.code, 'INVALID_APPLICATION_INTENT');
});

test('una clave ya usada para otra oportunidad nunca devuelve éxito de aquella', async () => {
  database.application = { findUnique: async () => ({ id: 'a', userId: 'owner', jobId: 'other', jobVersionId: 'v', idempotencyId: '123e4567-e89b-42d3-a456-426614174000', requestHash: 'other' }) };
  database.applicationAttempt = { findUnique: async () => ({ id: '123e4567-e89b-42d3-a456-426614174000', userId: 'owner', jobId: 'other', jobVersionId: 'v', requestHash: 'other', state: 'SUCCEEDED' }) };
  const res = result();
  await participant.applyToJob(request({ jobVersionId: '123e4567-e89b-42d3-a456-426614174001', idempotencyId: '123e4567-e89b-42d3-a456-426614174000', cvDocumentId: '123e4567-e89b-42d3-a456-426614174002' }), res);
  assert.equal(res.code, 409);
  assert.equal(res.body.code, 'IDEMPOTENCY_CONFLICT');
});

test('retirar bloquea Job antes de Application y relee el estado final', async () => {
  const queries = [];
  database.$transaction = async (run) => run({
    application: { findUnique: async () => ({ jobId: 'j' }) },
    $queryRaw: async (strings) => {
      const sql = String(strings); queries.push(sql);
      return sql.includes('FROM "Job"') ? [{ id: 'j' }] : [{ id: 'a', userId: 'owner', jobId: 'j', status: 'ACCEPTED' }];
    },
  });
  const res = result();
  await participant.withdrawApplication(request({ confirmPermanentWithdrawal: true }), res);
  assert.equal(res.code, 409);
  assert.match(queries[0], /FROM "Job"/);
  assert.match(queries[1], /FROM "Application"/);
});

test('reemplazar CV bloquea Job antes de Application y rechaza decisión final', async () => {
  const queries = [];
  database.$transaction = async (run) => run({
    application: { findUnique: async () => ({ jobId: 'j' }) },
    $queryRaw: async (strings) => {
      const sql = String(strings); queries.push(sql);
      return sql.includes('FROM "Job"') ? [{ id: 'j' }] : [{ id: 'a', userId: 'owner', jobId: 'j', status: 'REJECTED' }];
    },
  });
  const res = result(); const req = request(); req.file = { buffer: Buffer.from('no file access expected') };
  await participant.replaceApplicationCv(req, res);
  assert.equal(res.code, 409);
  assert.match(queries[0], /FROM "Job"/);
});
