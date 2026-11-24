'use strict';
const assert = require('node:assert/strict');
const { randomBytes } = require('node:crypto');
const test = require('node:test');

const enabled = process.env.RUN_DATABASE_TESTS === '1' && process.env.RUN_R2_IMAGE_TESTS === '1';
const image = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAAFElEQVR4nGNkmLmCARtgwio6aCUA/qYBURTP7hwAAAAASUVORK5CYII=', 'base64');
const replacement = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAAFElEQVR4nGNkt/dmwAaYsIoOWgkAduoAoXCQq1QAAAAASUVORK5CYII=', 'base64');

test('R2 real con perfiles sintéticos, ACL, sustitución, recuperación y galería', { skip: !enabled }, async t => {
  const local = new URL(process.env.TEST_DATABASE_URL || 'invalid:');
  assert(['localhost', '127.0.0.1'].includes(local.hostname));
  assert(/^\/uam_test_[a-z0-9_]+$/.test(local.pathname));
  assert(local.href === new URL(process.env.DATABASE_URL || 'invalid:').href);
  process.env.IMAGE_STORAGE_PROVIDER = 'r2';
  const db = require('../src/config/prisma');
  const app = require('../src/index');
  const { fixtureAccess } = require('./fixtures/accessSession.cjs');
  const storage = require('../src/services/imageStorage');
  const migration = require('../scripts/migrate-images-to-r2');
  const originals = new Set();
  const objects = new Map();
  t.after(async () => {
    await db.companyPhoto.deleteMany();
    await db.user.updateMany({ data: { profilePictureUrl: null } });
    for (const [id, visibility] of objects) await storage.imageStore.remove(visibility, id);
    await db.$disconnect();
  });

  function open() { return new Promise(resolve => { const listener = app.listen(0, '127.0.0.1', () => resolve(listener)); }); }
  async function close(listener) {
    listener.closeAllConnections();
    await new Promise(resolve => listener.close(resolve));
  }
  let server = await open();
  t.after(() => close(server));

  const user = (role, key) => db.user.create({ data: {
    role, email: key + '@example.invalid', passwordHash: 'synthetic', approvalStatus: 'APPROVED',
    ...(['STUDENT','ALUMNI'].includes(role) && { studentProfile: { create: {
      cif: key, firstName: 'Prueba', lastName: 'Sintético', gender: 'Sin especificar', major: 'Prueba', graduationYear: 2027,
    } } }),
  } });
  const [owner, other, company] = await Promise.all([user('ALUMNI','99280211'), user('STUDENT','99280212'), user('COMPANY','99280213')]);
  const profile = await db.companyProfile.create({ data: {
    userId: company.id, companyName: 'Empresa sintética', contactName: 'Pruebas',
    nif:'r2-synthetic', sector:'Pruebas', phone:'00000000', location:'Managua', approvalStatus:'APPROVED',
  } });
  const request = async (path, { viewer, method = 'GET', bytes, expired } = {}) => {
    const headers = viewer ? { Authorization:'Bearer ' + await fixtureAccess(db, viewer, { options: { expiresIn: expired ? -60 : 180 } }) } : {};
    let body;
    if (bytes) {
      body = new FormData();
      body.append('image', new Blob([bytes], { type:'image/png' }), 'synthetic.png');
    }
    return fetch('http://127.0.0.1:'+server.address().port+path, { method, headers, body });
  };
  const upload = (path, viewer, bytes) => request(path, { method:'POST', viewer, bytes });
  const imagePath = '/api/profile/student/picture';
  const accountPath = '/api/company/profile/picture';
  const galleryPath = '/api/company/profile/gallery';

  let first;
  await t.test('subida auténtica, contenido inválido, fallo recuperable y ACL', async () => {
    const invalid = await upload(imagePath, owner, image.subarray(0, 12));
    assert.equal(invalid.status, 400);
    const oversized = await upload(imagePath, owner, Buffer.concat([image,Buffer.alloc(2*1024*1024)]));
    assert(oversized.status >= 400 && oversized.status < 500);
    const uploaded = await upload(imagePath, owner, image);
    assert.equal(uploaded.status, 200);
    first = (await uploaded.json()).data.profilePictureUrl;
    objects.set(storage.privateId(first.split('/').at(-1)), 'private');
    const own = await request(first, { viewer:owner });
    assert.equal(own.status, 200);
    assert.equal(own.headers.get('cache-control'), 'private, no-store');
    assert.equal(own.headers.get('content-type'), 'image/jpeg');
    assert.equal((await request(first)).status, 401);
    assert.equal((await request(first, { viewer:owner, expired:true })).status, 401);
    assert.equal((await request(first, { viewer:other })).status, 404);
    assert.equal((await request(first, { viewer:company })).status, 404);
    const job = await db.job.create({ data:{ title:'Vacante sintética', description:'Pruebas', status:'OPEN', companyProfileId:profile.id } });
    const application = await db.application.create({ data:{ userId:owner.id, jobId:job.id } });
    const dashboard = await request('/api/company/dashboard', { viewer:company });
    assert.equal(dashboard.status, 200);
    const dashboardRow = (await dashboard.json()).data.recentCandidates.find(row => row.applicationId === application.id);
    assert.equal(dashboardRow.profilePictureUrl, first);
    const applicants = await request('/api/company/jobs/' + job.id + '/applications', { viewer:company });
    assert.equal(applicants.status, 200);
    const applicant = (await applicants.json()).data.applications.find(row => row.id === application.id);
    assert.equal(applicant.user.profilePictureUrl, first);
    assert.equal((await request(first, { viewer:company })).status, 200);
    await db.application.update({ where:{ id:application.id }, data:{ status:'WITHDRAWN', withdrawnAt:new Date() } });
    assert.equal((await request(first, { viewer:company })).status, 404);

    const error = t.mock.method(storage.imageStore, 'write', async () => { throw Error('synthetic network failure'); });
    try { assert.equal((await upload(imagePath, owner, replacement)).status, 500); }
    finally { error.mock.restore(); }
    assert.equal((await request(first, { viewer:owner })).status, 200);
  });

  await t.test('reemplazo, persistencia, eliminación del objeto anterior y acceso directo', async () => {
    const response = await upload(imagePath, owner, replacement);
    assert.equal(response.status, 200);
    const newest = (await response.json()).data.profilePictureUrl;
    const id = storage.privateId(newest.split('/').at(-1));
    objects.set(id, 'private');
    assert.notEqual(newest, first);
    await assert.rejects(storage.imageStore.read('private',storage.privateId(first.split('/').at(-1))));
    const endpoint = new URL(process.env.R2_ENDPOINT || 'https://' + process.env.R2_ACCOUNT_ID + '.r2.cloudflarestorage.com');
    endpoint.pathname = '/uam-connect-private/participants/' + id + '.jpg';
    const unsigned = await fetch(endpoint, { redirect:'error' });
    const reason = await unsigned.text();
    assert([401,403,404].includes(unsigned.status) || (unsigned.status === 400 && /authorization/i.test(reason)));
    await close(server);
    server = await open();
    assert.equal((await request(newest, { viewer:owner })).status, 200);
    assert.equal((await request(first, { viewer:owner })).status, 404);
  });

  await t.test('logo y galería pública, con eliminación limitada al propietario', async () => {
    const logo = await upload(accountPath, company, image);
    assert.equal(logo.status, 200);
    const logoPath = (await logo.json()).data.profilePictureUrl;
    objects.set(storage.publicId(logoPath), 'public');
    const publicLogo = await request(logoPath);
    assert.equal(publicLogo.status, 200);
    assert.equal(publicLogo.headers.get('cross-origin-resource-policy'), 'cross-origin');
    assert.equal((await request(accountPath, { method:'DELETE', viewer:company })).status, 200);
    assert.equal((await request(logoPath)).status, 404);
    const gallery = await upload(galleryPath, company, replacement);
    assert.equal(gallery.status, 201);
    const photo = (await gallery.json()).data;
    objects.set(storage.publicId(photo.url), 'public');
    assert.equal((await request(photo.url)).status, 200);
    assert.equal((await request(galleryPath+'/'+photo.id, { method:'DELETE', viewer:other })).status, 403);
    assert.equal((await request(galleryPath+'/'+photo.id, { method:'DELETE', viewer:company })).status, 200);
    assert.equal((await request(photo.url)).status, 404);
  });

  await t.test('plan cifrado, migración repetible, verificación y reversión con fuentes sintéticas', async () => {
    const cloud = 'fixture-cloud';
    const prefix = 'https://res.cloudinary.com/'+cloud+'/image/upload/v19/';
    const legacy = '/api/profile/photos/'+other.id+'/legacy-19';
    const logo = prefix+'uam_connect_profiles/company_'+company.id+'.jpg';
    const galleryId = 'uam_company_gallery/'+profile.id+'/synthetic';
    await db.user.update({ where:{id:other.id},data:{profilePictureUrl:legacy} });
    await db.user.update({ where:{id:company.id},data:{profilePictureUrl:logo} });
    await db.companyPhoto.create({ data:{ companyProfileId:profile.id, url:prefix+galleryId+'.jpg', publicId:galleryId } });
    const before = await migration.inventory(db, cloud);
    assert.equal(before.candidates.length, 3);
    for (const row of before.candidates) originals.add(row.old);
    const source = async row => { assert(originals.has(row.old)); return row.kind==='GALLERY'?replacement:image; };
    const rows = await migration.prepare(before.candidates, source);
    const encryption = randomBytes(32);
    const encrypted = migration.seal(rows,encryption);
    assert(!encrypted.includes(Buffer.from(logo)));
    assert.throws(() => migration.unseal(encrypted,randomBytes(32)), /JOURNAL_CANNOT_BE_OPENED/);
    for (const row of rows) objects.set(row.objectId, row.visibility);
    const restored = migration.unseal(encrypted,encryption);
    for (const action of ['apply','apply','verify']) {
      assert.deepEqual(await migration.execute(db,source,storage.imageStore,restored,action),{completed:3,failures:{}});
    }
    for (const row of restored) {
      const path = migration.reference(row);
      assert.equal((await request(path, row.visibility==='private'?{viewer:other}:{})).status, 200);
    }
    for (const action of ['rollback','rollback','apply','verify']) {
      assert.deepEqual(await migration.execute(db,source,storage.imageStore,restored,action),{completed:3,failures:{}});
    }
    assert.equal((await migration.inventory(db,cloud)).candidates.length, 0);
  });
});
