'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const dotenvPath = require.resolve('dotenv');
require.cache[dotenvPath] = { id: dotenvPath, filename: dotenvPath, loaded: true, exports: { config: () => ({}) } };
const version = '123e4567-e89b-42d3-a456-426614174001';
const key = '123e4567-e89b-42d3-a456-426614174000'; // gitleaks:allow -- UUID ficticio de idempotencia, no una credencial.
const cvId = '123e4567-e89b-42d3-a456-426614174002';
const db = {};
const prismaPath = require.resolve('../src/config/prisma');
require.cache[prismaPath] = { id: prismaPath, filename: prismaPath, loaded: true, exports: db };
const sourcePath = require.resolve('../src/services/institutionalRosterSource');
require.cache[sourcePath] = { id: sourcePath, filename: sourcePath, loaded: true, exports: { assertParticipantEligibility: async (user) => { if (!user?.emailVerifiedAt || !user?.verifiedAt || user?.approvalStatus !== 'APPROVED') throw Object.assign(new Error('Not eligible'), { statusCode: 403, code: 'PARTICIPANT_NOT_ENABLED' }); } } };
const { applyToJob, getApplicationAttempt } = require('../src/controllers/participantController');
const request = (body = {}) => ({ user: { id: 'owner', role: 'STUDENT' }, params: { jobId: 'job', idempotencyId: key }, headers: {}, query: { jobId: 'job' }, body: { jobVersionId: version, idempotencyId: key, cvDocumentId: cvId, ...body } });
const response = () => ({ status(code) { this.code = code; return this; }, json(body) { this.body = body; return this; }, setHeader() {} });
function scenario({ commit = 'ok', currentVersionId = version, cvOwner = 'owner', reviewed = true } = {}) {
  const attempts = new Map(); const applications = []; const events = []; let unreadable = false;
  const applicant = { id: 'owner', role: 'STUDENT', emailVerifiedAt: new Date(), verifiedAt: new Date(), approvalStatus: 'APPROVED', studentProfile: { firstName: 'Ana', registrationReviewedAt: reviewed ? new Date() : null } };
  db.user = { findUnique: async () => applicant };
  db.applicationAttempt = {
    findUnique: async ({ where }) => attempts.get(where.id) || null,
    create: async ({ data }) => { attempts.set(data.id, { ...data }); return attempts.get(data.id); },
    update: async ({ where, data }) => Object.assign(attempts.get(where.id), data),
    updateMany: async ({where,data}) => {const row=attempts.get(where.id);if(!row||where.state?.in&&!where.state.in.includes(row.state))return{count:0};Object.assign(row,data);return{count:1};},
  };
  db.application = {
    findUnique: async ({ where }) => { if (unreadable) throw new Error('database unavailable'); return applications.find(a => where.idempotencyId ? a.idempotencyId === where.idempotencyId : a.userId === where.userId_jobId.userId && a.jobId === where.userId_jobId.jobId) || null; },
    count: async ({ where }) => applications.filter(a => a.jobId === where.jobId && (typeof where.status === 'string' ? a.status === where.status : a.status !== 'WITHDRAWN')).length,
    create: async ({ data }) => { const app = { ...data, id: 'application', appliedAt: new Date() }; applications.push(app); return app; },
  };
  db.cvDocument = { findFirst: async ({ where }) => where.id === cvId && where.userId === cvOwner ? { id: cvId, userId: cvOwner, storageKey: 'local_cv:owned.pdf' } : null };
  db.jobVersion = { findUnique: async ({where}) => where.id === version ? { id: version, jobId: 'job', title: 'Oferta', slotsAvailable: 2, applicationLimit: 10, applicationDeadline: null } : null };
  db.job = { findUnique: async () => ({ companyProfileId: 'company' }) };
  db.$queryRaw = async (sql) => String(sql).includes('"CompanyProfile"') ? [{ operationStatus: 'ENABLED' }]
    : [{ id: 'job', companyProfileId: 'company', currentVersionId, slotsAvailable: 2, applicationLimit: 10, status: 'OPEN', title: 'Oferta' }];
  db.applicationEvent = { create: async ({ data }) => { events.push(data); return { ...data, id: 'event' }; } };
  db.activityLog = { create: async () => ({}) };
  db.companyProfile = { findUnique: async () => null };
  db.$transaction = async (run) => {
    let result;
    try { result = await run(db); } catch (error) { applications.length = 0; events.length = 0; throw error; }
    if (commit !== 'ok') { unreadable = commit === 'unreadable'; throw new Error('Lost COMMIT response'); }
    return result;
  };
  return { attempts, applications, events, restoreRead: () => { unreadable = false; } };
}
test('no permite postular sin completar revisión del registro', async () => {
  const s = scenario({ reviewed: false }); const res = response();
  await applyToJob(request(), res);
  assert.equal(res.code, 403);
  assert.equal(res.body.code, 'REGISTRATION_REVIEW_REQUIRED');
  assert.equal(s.applications.length, 0);
});
test('postulación registra versión/CV explícitos, evento y éxito en la misma transacción', async () => {
  const s = scenario(); const res = response(); await applyToJob(request(), res);
  assert.equal(res.code, 201); assert.equal(s.applications.length, 1); assert.equal(s.events.length, 1);
  assert.equal(s.applications[0].jobVersionId, version); assert.equal(s.applications[0].cvDocumentId, cvId);
  assert.equal(s.applications[0].requestHash, '94f62a1ab75640093980f7240b651fb497128618e50bfe3d161033fc8010cde2');
  assert.equal(s.attempts.get(key).state, 'SUCCEEDED'); assert.equal(s.events[0].eventType, 'EV_APP_01');
  const replay = response(); await applyToJob(request(), replay);
  assert.equal(replay.code, 200); assert.equal(replay.body.data.applicationId, 'application'); assert.equal(s.applications.length, 1); assert.equal(s.events.length, 1);
});
test('rechazo de versión ausente o CV ajeno no crea postulación y finaliza intento FAILED', async () => {
  for (const fixture of [{ currentVersionId: null }, { cvOwner: 'outsider' }]) {
    const s = scenario(fixture); const res = response(); await applyToJob(request(), res);
    assert.equal(res.code, fixture.cvOwner ? 404 : 409); assert.equal(s.applications.length, 0); assert.equal(s.events.length, 0); assert.equal(s.attempts.get(key).state, 'FAILED');
  }
});
test('respuesta COMMIT perdida se reconcilia como éxito sin segunda postulación', async () => {
  const s = scenario({ commit: 'lost' }); const res = response(); await applyToJob(request(), res);
  assert.equal(res.code, 200); assert.equal(res.body.data.idempotentReplay, true); assert.equal(s.applications.length, 1); assert.equal(s.attempts.get(key).state, 'SUCCEEDED');
});
test('lectura de COMMIT incierta conserva UNKNOWN y el endpoint confirma después el mismo intento', async () => {
  const s = scenario({ commit: 'unreadable' }); const res = response(); await applyToJob(request(), res);
  assert.equal(res.code, 503); assert.equal(res.body.code, 'COMMIT_OUTCOME_UNKNOWN'); assert.equal(s.attempts.get(key).state, 'SUCCEEDED'); assert.equal(s.applications.length, 1); // El estado confirmado en BD no se degrada aunque el cliente no pueda leerlo.
  s.restoreRead(); const state = response(); await getApplicationAttempt(request(), state);
  assert.equal(state.code, 200); assert.deepEqual(state.body.data, { state: 'SUCCEEDED', applicationId: 'application' });
});
