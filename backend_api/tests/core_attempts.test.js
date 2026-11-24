'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { applicationIntent, beginApplicationAttempt, readApplicationAttempt } = require('../src/services/applicationAttemptService');
const uuid = '123e4567-e89b-42d3-a456-426614174000';
const version = '123e4567-e89b-42d3-a456-426614174001';
const cv = '123e4567-e89b-42d3-a456-426614174002';
const request = (body = {}, headers = {}) => ({ params: { jobId: 'job' }, user: { id: 'owner' }, headers, body: { jobVersionId: version, idempotencyId: uuid, cvDocumentId: cv, ...body } });

test('UUID canónico mantiene una sola intención aunque el cliente use mayúsculas', () => {
  assert.deepEqual(applicationIntent(request({ idempotencyId: uuid.toUpperCase(), jobVersionId: version.toUpperCase(), cvDocumentId: cv.toUpperCase() })), applicationIntent(request()));
});
test('rechaza dos claves de intención contradictorias', () => {
  assert.throws(() => applicationIntent(request({}, { 'x-idempotency-key': version })), { code: 'INVALID_APPLICATION_INTENT' });
});
test('rechaza CV implícito y también archivo más documento', () => {
  assert.throws(() => applicationIntent(request({ cvDocumentId: '' })), { code: 'AMBIGUOUS_CV_SOURCE' });
  const req = request(); req.file = { buffer: Buffer.from('PDF') };
  assert.throws(() => applicationIntent(req), { code: 'AMBIGUOUS_CV_SOURCE' });
});
test('huella cambia con oferta, versión o CV y permite replay solo del mismo contenido', async () => {
  const intent = applicationIntent(request());
  const rows = [applicationIntent({ ...request(), params: { jobId: 'other' } }), applicationIntent(request({ jobVersionId: uuid })), applicationIntent(request({ cvDocumentId: version }))];
  for (const changed of rows) assert.notEqual(changed.requestHash, intent.requestHash);
  const application = { ...intent, id: 'application' };
  const attempt = { ...intent, id: uuid, state: 'SUCCEEDED', applicationId: 'application' };
  let state;
  const db = { applicationAttempt: { findUnique: async () => attempt, update: async ({ data }) => { state = data.state; } }, application: { findUnique: async () => application } };
  assert.equal((await beginApplicationAttempt(db, intent)).id, 'application');
  assert.equal(state, 'SUCCEEDED');
  await assert.rejects(beginApplicationAttempt(db, rows[2]), { code: 'IDEMPOTENCY_CONFLICT' });
});
test('estado reconcilia confirmación incierta y no revela intentos ajenos', async () => {
  const intent = applicationIntent(request()); let state;
  const db = { applicationAttempt: { findUnique: async () => ({ ...intent, state: 'UNKNOWN' }), update: async ({ data }) => { state = data.state; } }, application: { findUnique: async () => ({ ...intent, id: 'application' }) } };
  assert.deepEqual(await readApplicationAttempt(db, { idempotencyId: uuid, userId: 'owner', jobId: 'job' }), { state: 'SUCCEEDED', applicationId: 'application' });
  assert.equal(state, 'SUCCEEDED');
  assert.deepEqual(await readApplicationAttempt(db, { idempotencyId: uuid, userId: 'outsider', jobId: 'job' }), { state: 'UNKNOWN' });
});
