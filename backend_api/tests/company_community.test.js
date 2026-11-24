'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createCompanyFollow, readCommunity, notifyCompanyFollowers } = require('../src/services/companyCommunity');
const { createCompanyGallery, isGalleryImage } = require('../src/services/companyGallery');
const response = () => ({ code: 200, status(code) { this.code = code; return this; }, json(body) { this.body = body; return this; } });
test('seguir es idempotente; silenciar no elimina seguimiento; no admite cambios ajenos', async () => {
  let record = null;
  const db = { $transaction: fn => fn(db), $queryRaw: async () => [{ id: 'company' }],
    companyProfile: { findFirst: async ({ where }) => { assert.equal(where.id, 'company'); assert.equal(where.approvalStatus, 'APPROVED'); return { id: 'company' }; } },
    companyFollow: {
      upsert: async ({ where, create, update }) => { assert.equal(where.userId_companyProfileId.userId, 'owner'); record = record ? { ...record, ...update } : create; },
      findUnique: async () => record, count: async () => record ? 1 : 0,
      updateMany: async ({ where, data }) => { assert.equal(where.userId, 'owner'); if (!record) return { count: 0 }; record = { ...record, ...data }; return { count: 1 }; },
      deleteMany: async ({ where }) => { assert.equal(where.userId, 'owner'); record = null; },
    } };
  const handler = createCompanyFollow(db);
  const req = body => ({ user: { userId: 'owner', role: 'STUDENT' }, params: { companyId: 'company' }, body });
  for (let i = 0; i < 2; i++) { const res = response(); await handler(req({ following: true }), res); assert.deepEqual(res.body.data, { following: true, notificationsEnabled: true, followers: 1 }); }
  let res = response(); await handler(req({ notificationsEnabled: false }), res); assert.equal(res.body.data.following, true); assert.equal(res.body.data.notificationsEnabled, false);
  res = response(); await handler(req({ following: false }), res); assert.equal(res.body.data.followers, 0);
  res = response(); await handler(req({ notificationsEnabled: true }), res); assert.equal(res.code, 409);
  for (const body of [{ userId: 'other' }, { following: 'yes' }, { following: false, notificationsEnabled: true }, {}]) { res = response(); await handler(req(body), res); assert.equal(res.code, 400); }
  res = response(); await handler({ ...req({ following: true }), user: { role: 'COMPANY' } }, res); assert.equal(res.code, 403);
});
test('métricas cuentan vacantes y procesos, nunca versiones ni personas expuestas', async () => {
  const db = { companyFollow: { count: async () => 8, findUnique: async () => ({ notificationsEnabled: false }) }, companyPhoto: { findMany: async ({ select }) => { assert.equal(select.publicId, undefined); return []; } },
    job: { count: async ({ where }) => { assert.equal(where.companyProfileId, 'company'); return where.applications ? 1 : where.status ? 4 : 7; } } };
  db.$transaction = async (run, options) => { assert.equal(options.isolationLevel, 'RepeatableRead'); return run(db); };
  const data = await readCommunity(db, 'company', 'owner');
  assert.deepEqual(data.metrics, { followers: 8, publishedVacancies: 7, completedProcesses: 4, processesWithSelection: 1, selectionRate: 25 });
  assert.deepEqual(data.subscription, { following: true, notificationsEnabled: false });
  db.job.count = async () => 0; assert.equal((await readCommunity(db, 'company', 'owner')).metrics.selectionRate, null);
});
test('avisos por primera publicación: lotes, deduplicación y sin avisos por revisión', async () => {
  const inserted = new Set(); const batches = [];
  const tx = { companyFollow: { findMany: async ({ where }) => { assert.equal(where.notificationsEnabled, true); assert.equal(where.companyProfileId, 'company'); return Array.from({ length: 1001 }, (_, i) => ({ userId: `u-${i}` })); } },
    notification: { createMany: async ({ skipDuplicates, data }) => { assert.equal(skipDuplicates, true); batches.push(data.length); let count = 0; for (const row of data) { const key = row.userId + row.eventKey; assert.equal(row.channel, 'IN_APP'); assert.equal(row.metadata.jobId, 'job'); if (!inserted.has(key)) { inserted.add(key); count++; } } return { count }; } } };
  const payload = { job: { id: 'job', companyProfileId: 'company', companyProfile: { companyName: 'Empresa' } }, version: { id: 'version', title: 'Oferta' } };
  assert.equal(await notifyCompanyFollowers(tx, payload), 1001); assert.deepEqual(batches, [500, 500, 1]);
  assert.equal(await notifyCompanyFollowers(tx, payload), 0);
  assert.equal(await notifyCompanyFollowers({}, { ...payload, job: { ...payload.job, currentVersionId: 'v1' } }), 0);
});
test('galería valida imágenes y limpia una subida si el límite se alcanza concurrentemente', async () => {
  const png = Buffer.from([137,80,78,71,13,10,26,10,0]);
  assert.equal(isGalleryImage(png), true); assert.equal(isGalleryImage(Buffer.from('not an image')), false);
  assert.equal(isGalleryImage(Buffer.alloc(2 * 1024 * 1024 + 1)), false);
  const removed = [];
  const db = { companyProfile: { findUnique: async () => ({ id: 'own' }) }, companyPhoto: { count: async () => 7 }, $transaction: async fn => fn({ $queryRaw: async () => [], companyPhoto: { count: async () => 8 } }) };
  const service = createCompanyGallery({ db, upload: async () => ({ secure_url: 'https://example.invalid/photo.png', public_id: 'own/photo' }), remove: async id => removed.push(id) });
  const res = response(); await service.add({ user: { userId: 'owner' }, file: { buffer: png }, body: { caption: 'Equipo' } }, res);
  assert.equal(res.code, 409); assert.deepEqual(removed, ['own/photo']);
});
test('galería ajena y archivos falsos no se modifican ni se suben', async () => {
  let touched = false;
  const db = { companyProfile: { findUnique: async () => ({ id: 'own' }) }, companyPhoto: { findFirst: async ({ where }) => { assert.equal(where.companyProfileId, 'own'); return null; } } };
  const service = createCompanyGallery({ db, upload: async () => { touched = true; }, remove: async () => { touched = true; } });
  let res = response(); await service.delete({ user: { userId: 'owner' }, params: { photoId: 'other-photo' } }, res); assert.equal(res.code, 404);
  res = response(); await service.add({ user: { userId: 'owner' }, file: { buffer: Buffer.from('bad') } }, res); assert.equal(res.code, 400); assert.equal(touched, false);
});

test('galería limpia una carga cuando falla el INSERT antes del COMMIT', async () => {
  const removed = [];
  const db = {
    companyProfile: { findUnique: async () => ({ id: 'company-a' }) },
    companyPhoto: { count: async () => 0 },
    $transaction: async callback => callback({
      $queryRaw: async () => [],
      companyPhoto: { count: async () => 0, create: async () => { throw Error('synthetic rollback'); } },
    }),
  };
  const service = createCompanyGallery({
    db, upload: async () => ({ secure_url: 'https://example.invalid/photo.jpg', public_id: 'own/rollback' }),
    remove: async id => removed.push(id),
  });
  const response = await new Promise(resolve => service.add({
    user: { id: 'company-user' }, file: { buffer: Buffer.from([255, 216, 255]) },
  }, { status(code) { return { json() { resolve(code); } }; } }));
  assert.equal(response, 503);
  assert.deepEqual(removed, ['own/rollback']);
});

test('galería R2 limpia el fallo de INSERT y conserva el objeto si el COMMIT es incierto', async t => {
  const storage = require('../src/services/imageStorage');
  const id = 'c334a347-35de-4141-9433-0d846811589b';
  const removed = t.mock.fn(async () => {});
  t.mock.method(storage, 'enabled', () => true);
  t.mock.method(storage, 'prepareImage', async bytes => bytes);
  t.mock.method(storage.imageStore, 'write', async () => id);
  t.mock.method(storage.imageStore, 'remove', removed);
  const req = { user: { id: 'synthetic-owner' }, file: { buffer: Buffer.from([255, 216, 255]) } };

  for (const commitUncertain of [false, true]) {
    const db = {
      companyProfile: { findUnique: async () => ({ id: 'synthetic-company' }) },
      companyPhoto: { count: async () => 0 },
      $transaction: async callback => {
        await callback({
          $queryRaw: async () => [],
          companyPhoto: {
            count: async () => 0,
            create: async () => {
              if (!commitUncertain) throw Error('synthetic INSERT failure');
              return { id: 'synthetic-photo' };
            },
          },
        });
        throw Error('synthetic unknown COMMIT');
      },
    };
    const res = response();
    await createCompanyGallery({ db }).add(req, res);
    assert.equal(res.code, 503);
    assert.equal(removed.mock.callCount(), 1);
  }
  assert.deepEqual(removed.mock.calls[0].arguments, ['public', id]);
});
