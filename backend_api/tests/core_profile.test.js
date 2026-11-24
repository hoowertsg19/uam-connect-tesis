'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const database = {};
const calls = [];
const storageKey = 'local_cv:profile-unique.pdf';
function stub(moduleName, value) {
  const id = require.resolve(moduleName);
  require.cache[id] = { id, filename: id, loaded: true, exports: value };
}
stub('../src/config/prisma', database);
stub('../src/utils/cloudinaryUploader', { uploadToCloudinary: async () => { throw new Error('not used'); } });
stub('../src/utils/cvStorage', {
  createImmutableCvDocument: async (_tx, options) => {
    options.onStorageKey?.(storageKey);
    return { cvDocument: { id: 'document' }, storageKey };
  },
  markUploadOutcomeUnknown: async (key) => { calls.push(['unknown', key]); },
  cleanupUnreferencedStorageKey: async (key) => { calls.push(['cleanup', key]); },
});
const controller = require('../src/controllers/profileController');
function response() { return { status(code) { this.code = code; return this; }, json(value) { this.body = value; return this; } }; }
function request() { return { user: { id: 'owner' }, file: { buffer: Buffer.from('PDF validated by storage'), originalname: 'CV.pdf' } }; }
test('perfil propio expone CIF, condición y aprobación sin campos privados', async () => {
  database.studentProfile = { findUnique: async ({ where, include }) => {
    assert.equal(where.userId, 'owner');
    assert.equal(include.user.select.role, true);
    return { id: 'p', userId: 'owner', cif: '22010001',
      user: { email: 'test@example.invalid', role: 'ALUMNI', approvalStatus: 'PENDING', passwordHash: 'private' } };
  }};
  const res = response();
  await controller.getStudentProfile({ user: { id: 'owner' } }, res);
  assert.equal(res.code, 200);
  assert.equal(res.body.data.cif, '22010001');
  assert.equal(res.body.data.role, 'ALUMNI');
  assert.equal(res.body.data.approvalStatus, 'PENDING');
  assert.equal(JSON.stringify(res.body).includes('passwordHash'), false);
});
test('perfil: conserva carga y marca UNKNOWN si se perdió la confirmación de commit', async () => {
  calls.length = 0;
  database.studentProfile = { findUnique: async () => ({ id: 'profile', userId: 'owner' }) };
  database.$transaction = async (run) => {
    await run({ studentProfile: { update: async () => ({ id: 'profile', userId: 'owner' }) } });
    throw new Error('connection lost after COMMIT');
  };
  const res = response();
  await controller.uploadStudentCv(request(), res);
  assert.equal(res.code, 500);
  assert.deepEqual(calls, [['unknown', storageKey]]);
});
test('perfil: limpia archivo huérfano después de rollback confirmado del callback', async () => {
  calls.length = 0;
  database.studentProfile = { findUnique: async () => ({ id: 'profile', userId: 'owner' }) };
  database.$transaction = async (run) => run({ studentProfile: { update: async () => { throw new Error('update failed before commit'); } } });
  const res = response();
  await controller.uploadStudentCv(request(), res);
  assert.equal(res.code, 500);
  assert.deepEqual(calls, [['cleanup', storageKey]]);
});
