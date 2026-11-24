'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
if (process.env.RUN_DATABASE_TESTS !== '1') {
  test('comunidad de empresa en PostgreSQL real', { skip: 'Requiere base aislada' }, () => {});
} else {
  const target = new URL(process.env.TEST_DATABASE_URL || 'invalid:');
  if (!['localhost', '127.0.0.1', '[::1]'].includes(target.hostname) || !/^\/uam_test_[a-z0-9_]+$/.test(target.pathname)) throw new Error('Se requiere una base local desechable.');
  process.env.DATABASE_URL = target.href;
  process.env.JWT_SECRET = 'community-fixture-key-at-least-32-characters';
  const dotenvPath = require.resolve('dotenv');
  require.cache[dotenvPath] = { id: dotenvPath, filename: dotenvPath, loaded: true, exports: { config: () => ({}) } };
  const db = require('../src/config/prisma');
  const { createCompanyGallery } = require('../src/services/companyGallery');
  const { fixtureAccess } = require('./fixtures/accessSession.cjs');
  test('seguimiento→publicación→aviso; galería concurrente, filtros y métricas sin PII', { timeout: 60000 }, async t => {
    const app = require('../src/index');
    const server = await new Promise(resolve => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
    t.after(async () => { await new Promise(resolve => server.close(resolve)); await db.$disconnect(); });
    const base = `http://127.0.0.1:${server.address().port}/api`;
    const suffix = crypto.randomUUID();
    async function actor(role) {
      return db.user.create({ data: { email: `${role}-${suffix}@example.invalid`, passwordHash: 'fixture', role, verifiedAt: new Date(), emailVerifiedAt: new Date(), approvalStatus: 'APPROVED' } });
    }
    const student = await actor('STUDENT'), admin = await actor('ADMIN'), companyUser = await actor('COMPANY');
    const otherUser = await db.user.create({ data: { email: `other-${suffix}@example.invalid`, passwordHash: 'fixture', role: 'COMPANY' } });
    const company = await db.companyProfile.create({ data: { userId: companyUser.id, companyName: 'Empresa comunitaria', contactName: 'PRIVATE_CONTACT', nif: `nif-${suffix}`, sector: 'Tecnología', phone: 'PRIVATE_PHONE', location: 'Managua', approvalStatus: 'APPROVED' } });
    await db.companyProfile.create({ data: { userId: otherUser.id, companyName: 'Otra empresa', contactName: 'Otro', nif: `other-${suffix}`, sector: 'Tecnología', phone: '', location: 'León', approvalStatus: 'APPROVED' } });
    const token = user => fixtureAccess(db, user);
    async function api(path, user, method = 'GET', body) {
      const result = await fetch(base + path, { method, headers: { ...(user ? { Authorization: `Bearer ${await token(user)}` } : {}), 'Content-Type': 'application/json' }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
      return { status: result.status, body: await result.json() };
    }
    const followPath = `/participants/companies/${company.id}/follow`;
    assert.equal((await api(followPath, null, 'PUT', { following: true })).status, 401);
    assert.equal((await api(followPath, companyUser, 'PUT', { following: true })).status, 403);
    const concurrent = await Promise.all(Array.from({ length: 4 }, () => api(followPath, student, 'PUT', { following: true })));
    assert.ok(concurrent.every(result => result.status === 200));
    assert.equal(await db.companyFollow.count({ where: { companyProfileId: company.id } }), 1);
    let ownProfile = await api('/company/profile', companyUser);
    assert.equal(ownProfile.status, 200);
    assert.deepEqual(ownProfile.body.data.metrics, { followers: 1, publishedVacancies: 0, activeVacancies: 0 });
    async function publish(title, existing) {
      const snapshot = { title, description: 'Desarrolla soluciones y aprende con el equipo.', requirements: 'SQL', opportunityType: 'INTERNSHIP', targetCareers: ['Ingeniería en Sistemas'], sector: 'Tecnología', location: 'Managua', modality: 'REMOTE', offersSalary: false, slotsAvailable: 2, applicationLimit: 25, schedule: 'Medio tiempo', contactDetails: 'seleccion@example.invalid', benefitsConditions: 'Acompañamiento y aprendizaje.' };
      const job = existing ? await db.job.update({ where: { id: existing.id }, data: { status: 'PENDING_APPROVAL' } }) : await db.job.create({ data: { ...snapshot, companyProfileId: company.id, status: 'PENDING_APPROVAL' } });
      const event = await db.jobEvent.create({ data: { jobId: job.id, eventType: 'EV_JOB_02', actorUserId: companyUser.id, fromStatus: 'DRAFT', toStatus: 'PENDING_APPROVAL', metadata: { submittedSnapshot: snapshot } } });
      const result = await api(`/admin/jobs/${job.id}/status`, admin, 'PATCH', { status: 'OPEN', reviewRequestEventId: event.id });
      assert.equal(result.status, 200, JSON.stringify(result.body));
      return db.job.findUnique({ where: { id: job.id } });
    }
    const first = await publish('Analista SQL');
    let notices = await db.notification.findMany({ where: { userId: student.id, type: 'COMPANY_NEW_JOB' } });
    assert.equal(notices.length, 1); assert.equal(notices[0].metadata.jobId, first.id);
    const inbox = await api('/notifications', student); assert.equal(inbox.status, 200);
    assert.ok(inbox.body.data.notifications.some(n => n.type === 'COMPANY_NEW_JOB'));
    await api(followPath, student, 'PUT', { notificationsEnabled: false });
    const second = await publish('Diseñador');
    assert.equal(await db.notification.count({ where: { userId: student.id, type: 'COMPANY_NEW_JOB' } }), 1);
    await db.application.create({ data: { userId: student.id, jobId: first.id, jobVersionId: first.currentVersionId, status: 'ACCEPTED' } });
    const alumni = await actor('ALUMNI');
    await db.application.create({ data: { userId: alumni.id, jobId: first.id, jobVersionId: first.currentVersionId, status: 'ACCEPTED' } });
    await db.job.update({ where: { id: first.id }, data: { status: 'CLOSED' } });
    let profile = await api(`/participants/companies/${company.id}`, student);
    assert.equal(profile.status, 200, JSON.stringify(profile.body));
    assert.deepEqual(profile.body.data.metrics, { followers: 1, publishedVacancies: 2, completedProcesses: 1, processesWithSelection: 1, selectionRate: 100 });
    // El encabezado privado distingue historial de publicaciones y ofertas abiertas.
    // Los borradores y las vacantes de otra empresa no deben aumentar esos contadores.
    await db.job.create({ data: { companyProfileId: company.id, title: 'Borrador privado', status: 'DRAFT', description: '', requirements: '', location: 'Managua', modality: 'REMOTE' } });
    const otherCompany = await db.companyProfile.findUnique({ where: { userId: otherUser.id } });
    await db.job.create({ data: { companyProfileId: otherCompany.id, title: 'Oferta ajena', status: 'OPEN', description: '', requirements: '', location: 'Managua', modality: 'REMOTE' } });
    ownProfile = await api('/company/profile', companyUser);
    assert.deepEqual(ownProfile.body.data.metrics, { followers: 1, publishedVacancies: 2, activeVacancies: 1 });
    assert.doesNotMatch(JSON.stringify(profile.body), /PRIVATE_CONTACT|PRIVATE_PHONE|nif-/);
    await api(followPath, student, 'PUT', { notificationsEnabled: true });
    await publish('Analista SQL actualizado', first);
    profile = await api(`/participants/companies/${company.id}`, student); assert.equal(profile.body.data.metrics.publishedVacancies, 2);
    ownProfile = await api('/company/profile', companyUser);
    assert.deepEqual(ownProfile.body.data.metrics, { followers: 1, publishedVacancies: 2, activeVacancies: 2 });
    assert.equal(await db.notification.count({ where: { userId: student.id, type: 'COMPANY_NEW_JOB' } }), 1, 'La versión dos no avisa como nueva oferta.');
    profile = await api(`/participants/companies/${company.id}?search=Diseñador&modality=REMOTE&opportunityType=INTERNSHIP`, student);
    assert.deepEqual(profile.body.data.jobs.map(job => job.id), [second.id]);
    profile = await api(`/participants/companies/${company.id}?modality=ON_SITE`, student); assert.equal(profile.body.data.pagination.total, 0);
    const destroyed = []; let serial = 0;
    const gallery = createCompanyGallery({ db, upload: async () => { const n = ++serial; return { secure_url: `https://example.invalid/photo-${n}.png`, public_id: `private-photo-id-${n}` }; }, remove: async id => destroyed.push(id) });
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j8ZkAAAAASUVORK5CYII=', 'base64');
    const results = await Promise.all(Array.from({ length: 10 }, async (_, i) => {
      const res = { code: 200, status(code) { this.code = code; return this; }, json(body) { this.body = body; return this; } };
      await gallery.add({ user: { userId: companyUser.id }, file: { buffer: png }, body: { caption: `Equipo ${i}` } }, res); return res;
    }));
    assert.equal(results.filter(result => result.code === 201).length, 8); assert.equal(results.filter(result => result.code === 409).length, 2);
    assert.equal(await db.companyPhoto.count({ where: { companyProfileId: company.id } }), 8); assert.equal(destroyed.length, serial - 8);
    profile = await api(`/participants/companies/${company.id}`, student); assert.equal(profile.body.data.gallery.length, 8); assert.doesNotMatch(JSON.stringify(profile.body.data.gallery), /private-photo-id/);
    const photoId = profile.body.data.gallery[0].id;
    const own = await api('/company/profile/gallery', companyUser); assert.equal(own.body.data.photos.length, 8);
    assert.equal((await api('/company/profile/gallery', student)).status, 403);
    const res = { status(code) { this.code = code; return this; }, json(body) { this.body = body; return this; } };
    await gallery.delete({ user: { userId: otherUser.id }, params: { photoId } }, res); assert.equal(res.code, 404);
    const ownRes = { status(code) { this.code = code; return this; }, json(body) { this.body = body; return this; } };
    await gallery.delete({ user: { userId: companyUser.id }, params: { photoId } }, ownRes); assert.equal(ownRes.body.success, true);
    assert.equal(await db.companyPhoto.count({ where: { companyProfileId: company.id } }), 7);
    await api(followPath, student, 'PUT', { following: false }); await api(followPath, student, 'PUT', { following: false });
    assert.equal(await db.companyFollow.count({ where: { companyProfileId: company.id } }), 0);
    ownProfile = await api('/company/profile', companyUser);
    assert.equal(ownProfile.body.data.metrics.followers, 0);
    assert.equal((await api(followPath, student, 'PUT', { notificationsEnabled: true })).status, 409);
  });
}
