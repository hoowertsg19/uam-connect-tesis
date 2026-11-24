'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const express = require('express');
const dotenvPath = require.resolve('dotenv');
require.cache[dotenvPath] = { id: dotenvPath, filename: dotenvPath, loaded: true, exports: { config: () => ({}) } };
const bytes = require('./corePdfFixture')();
const createdAt = new Date('2026-10-24T00:00:00Z');
const document = { id: 'old', userId: 'owner', storageKey: 'local_cv:old.pdf', originalName: 'anterior.pdf', sha256: 'a'.repeat(64), byteSize: bytes.length, mimeType: 'application/pdf', createdAt };
const application = { id: 'a', userId: 'owner', cvDocumentId: 'new', jobVersion: { id: 'v', title: 'Versión consultada' }, job: { companyProfile: { userId: 'company-owner' } }, events: [{ id: 'ev', eventType: 'EV_APP_04', actorUserId: 'owner', fromStatus: 'PENDING', toStatus: 'PENDING', previousCvDocumentId: 'old', newCvDocumentId: 'new', createdAt: new Date('2026-10-24T00:00:00Z'), metadata: {} }] };
const db = {
  application: { findUnique: async () => application },
  cvDocument: { findMany: async () => [document], findFirst: async ({ where }) => where.id === 'old' && where.userId === 'owner' ? document : null },
  user: { findMany: async () => [{ id: 'owner', role: 'STUDENT', studentProfile: { firstName: 'Ana', lastName: 'Pérez' } }] },
};
const prismaPath = require.resolve('../src/config/prisma');
require.cache[prismaPath] = { id: prismaPath, filename: prismaPath, loaded: true, exports: db };
const authPath = require.resolve('../src/middlewares/authMiddleware');
const verifyToken = (req, res, next) => { req.user = { userId: req.headers['x-user'] || 'owner', role: req.headers['x-role'] || 'STUDENT' }; next(); };
require.cache[authPath] = { id: authPath, filename: authPath, loaded: true, exports: { verifyToken, requireParticipant: (q, s, n) => n(), requireCompany: (q, s, n) => n() } };

test('historial propio/empresa contiene eventos, actor y documentos sin claves privadas', async (t) => {
  const app = express();
  app.use('/participants', require('../src/routes/participantRoutes'));
  app.use('/company', require('../src/routes/companyRoutes'));
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve)); t.after(() => new Promise((resolve) => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}`;
  for (const [prefix, user, role] of [['participants', 'owner', 'STUDENT'], ['company', 'company-owner', 'COMPANY']]) {
    const res = await fetch(`${base}/${prefix}/applications/a/history`, { headers: { 'x-user': user, 'x-role': role } });
    assert.equal(res.status, 200);
    const { data } = await res.json();
    assert.equal(data.applicationId, 'a');
    assert.equal(data.jobVersion.id, 'v');
    assert.equal(data.events[0].actor.name, 'Ana Pérez');
    assert.equal(data.events[0].previousCvDocumentId, 'old');
    assert.deepEqual(data.documents, [{ id: 'old', originalName: 'anterior.pdf', sha256: 'a'.repeat(64), byteSize: bytes.length, mimeType: 'application/pdf', createdAt: createdAt.toISOString(), downloadAvailable: true }]);
    assert.equal(JSON.stringify(data).includes('storageKey'), false);
  }
});

test('descarga histórica propia/empresa sirve el documento anterior; terceros y documentos ajenos reciben 404', async (t) => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'uam-history-'));
  process.env.CV_LOCAL_DIR = directory;
  await fs.writeFile(path.join(directory, 'old.pdf'), bytes);
  t.after(() => fs.rm(directory, { recursive: true, force: true }));
  const app = express(); app.use('/participants', require('../src/routes/participantRoutes')); app.use('/company', require('../src/routes/companyRoutes'));
  const server = app.listen(0, '127.0.0.1'); await new Promise((resolve) => server.once('listening', resolve));
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}`;
  for (const [prefix, user, role] of [['participants', 'owner', 'STUDENT'], ['company', 'company-owner', 'COMPANY']]) {
    const res = await fetch(`${base}/${prefix}/applications/a/documents/old`, { headers: { 'x-user': user, 'x-role': role } });
    assert.equal(res.status, 200); assert.match(res.headers.get('cache-control'), /no-store/);
    assert.deepEqual(Buffer.from(await res.arrayBuffer()), bytes);
  }
  for (const [user, doc] of [['outsider', 'old'], ['owner', 'other']]) {
    const res = await fetch(`${base}/participants/applications/a/documents/${doc}`, { headers: { 'x-user': user } });
    assert.equal(res.status, 404);
  }
});
