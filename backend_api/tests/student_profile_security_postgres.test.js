'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

const isolated = process.env.RUN_DATABASE_TESTS === '1';

test('perfil participante y foto: autorización HTTP y persistencia PostgreSQL', { skip: !isolated }, async (t) => {
  const target = new URL(process.env.TEST_DATABASE_URL || 'invalid:');
  if (!['postgres:', 'postgresql:'].includes(target.protocol) ||
      !['localhost', '127.0.0.1'].includes(target.hostname) ||
      !/^\/uam_test_[a-z0-9_]+$/.test(target.pathname) ||
      target.href !== new URL(process.env.DATABASE_URL || 'invalid:').href) {
    throw new Error('Se requiere una base de pruebas local aislada.');
  }

  const db = require('../src/config/prisma');
  const { fixtureAccess } = require('./fixtures/accessSession.cjs');
  const cloudinary = require('../src/config/cloudinary');
  const rosterDir = await fs.mkdtemp(path.join(os.tmpdir(), 'uam-profile-roster-'));
  process.env.INSTITUTIONAL_ROSTER_DIR = rosterDir;
  t.after(async () => {
    for (const file of await fs.readdir(rosterDir)) {
      assert.match(file, /^[a-f0-9]{64}\.xlsx$/);
      await fs.unlink(path.join(rosterDir, file));
    }
    await fs.rmdir(rosterDir);
  });
  process.env.IMAGE_STORAGE_PROVIDER = 'cloudinary';
  const app = require('../src/index');
  t.after(() => db.$disconnect());

  const server = await new Promise((resolve) => {
    const listener = app.listen(0, '127.0.0.1', () => resolve(listener));
  });
  t.after(async () => {
    server.closeAllConnections();
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  });

  const base = `http://127.0.0.1:${server.address().port}/api`;
  const route = '/profile/student';

  async function account(role, cif) {
    return db.user.create({ data: {
      role, email: role === 'STUDENT' ? 'profile-fixture@uamv.edu.ni' : `${role.toLowerCase()}@example.invalid`,
      passwordHash: 'synthetic-fixture',
      ...(cif ? { studentProfile: { create: {
        cif, firstName: 'Nombre sintético', lastName: 'Apellido sintético', gender: 'Sin especificar',
        major: 'Carrera sintética', graduationYear: 2027, registrationReviewedAt: new Date(),
        skills: ['Inicial'],
      } } } : {}),
    } });
  }

  const [student, alumni, admin, company] = await Promise.all([
    account('STUDENT', '30000001'), account('ALUMNI', '30000002'), account('ADMIN'), account('COMPANY'),
  ]);
  const token = (user) => fixtureAccess(db, user);

  async function call(path, method, user, payload) {
    const headers = user ? { Authorization: `Bearer ${await token(user)}` } : {};
    let body = payload;
    if (payload !== undefined && !(payload instanceof FormData)) {
      headers['Content-Type'] = 'application/json';
      body = JSON.stringify(payload);
    }
    const response = await fetch(base + path, { method, headers, body });
    return { status: response.status, body: await response.json() };
  }

  const profile = (user) => db.studentProfile.findUniqueOrThrow({ where: { userId: user.id } });
  const readUser = (user) => db.user.findUniqueOrThrow({ where: { id: user.id } });

  await t.test('PUT y PATCH guardan solamente los siete campos del titular', async () => {
    const updates = {
      experience: 'Resumen sintético', preferredCity: 'Managua', availability: 'Flexible',
      skills: ['TypeScript'], preferredTracks: ['Desarrollo'], preferredModalities: ['REMOTE'],
      languages: [{ language: 'ENGLISH', level: 'ADVANCED' }],
    };
    const originalStudent = await profile(student);
    for (const [method, user] of [['PATCH', student], ['PUT', alumni]]) {
      const before = await profile(user);
      const response = await call(route, method, user, updates);
      assert.equal(response.status, 200);
      assert.equal(response.body.data.userId, user.id);
      assert.deepEqual(await profile(user), { ...before, ...updates });
    }
    assert.equal((await profile(student)).cif, originalStudent.cif);

    const ownStudent = await profile(student);
    assert.equal((await call(`${route}?userId=${student.id}`, 'PATCH', alumni, { availability: 'Inmediata' })).status, 200);
    assert.deepEqual(await profile(student), ownStudent);
    assert.equal((await profile(alumni)).availability, 'Inmediata');
  });

  await t.test('rechaza campos protegidos e inesperados sin cambiar perfiles ni cuentas', async () => {
    const studentBefore = await profile(student);
    const alumniBefore = await profile(alumni);
    const userBefore = await readUser(student);
    const protectedFields = {
      firstName: 'Cambio', lastName: 'Cambio', gender: 'Cambio', major: 'Otra carrera', graduationYear: 2099,
      cif: '30000009', id: alumniBefore.id, userId: alumni.id, institutionalRecordId: 'otro',
      role: 'ADMIN', email: 'otro@example.invalid', approvalStatus: 'APPROVED',
      verifiedAt: new Date().toISOString(), emailVerifiedAt: null, registrationReviewedAt: null,
      institutionalExceptionApproved: true, authVersion: 99, profilePictureUrl: 'https://example.invalid/foto',
      cvUrl: 'local_cv:ajeno.pdf', currentCvDocumentId: 'otro', unexpected: 'valor',
    };
    for (const method of ['PATCH', 'PUT']) {
      for (const [key, value] of Object.entries(protectedFields)) {
        const result = await call(route, method, student, { [key]: value, availability: 'No debe persistir' });
        assert.equal(result.status, 403, `${method} ${key}`);
        assert.equal(result.body.data, null);
        assert.deepEqual(await profile(student), studentBefore);
      }
      const inherited = JSON.parse('{"__proto__":{"role":"ADMIN"},"experience":"No debe persistir"}');
      assert.equal((await call(route, method, student, inherited)).status, 403);
      assert.equal((await call(route, method, alumni, { firstName: alumniBefore.firstName })).status, 403);
    }
    assert.equal((await call(route, 'PATCH', student, { availability: 'No debe persistir', languages: [{ language: 'OTHER', level: 'BAD' }] })).status, 400);
    assert.equal((await call(route, 'PATCH', student, [])).status, 400);
    assert.equal((await call(route, 'PATCH', null, { availability: 'No debe persistir' })).status, 401);
    assert.equal((await call(route, 'PATCH', admin, { availability: 'No debe persistir' })).status, 403);
    assert.equal((await call(route, 'PATCH', company, { availability: 'No debe persistir' })).status, 403);
    assert.deepEqual(await profile(student), studentBefore);
    assert.deepEqual(await profile(alumni), alumniBefore);
    assert.deepEqual(await readUser(student), userBefore);
  });

  await t.test('el rol administrativo conserva su canal autorizado de verificación', async () => {
    const before = await profile(student);
    const ExcelJS = require('exceljs');
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('Padron');
    sheet.addRow(['cif', 'academicStatus', 'firstName', 'lastName', 'email', 'major', 'active', 'graduationYear', 'gender', 'faculty']);
    sheet.addRow([before.cif, 'STUDENT', before.firstName, before.lastName, student.email, before.major, true, before.graduationYear, before.gender, 'Facultad sintética']);
    await require('../src/services/institutionalRosterSource').activateRoster({
      buffer: Buffer.from(await workbook.xlsx.writeBuffer()), actorUserId: admin.id,
    });
    await db.user.update({ where: { id: student.id }, data: { approvalStatus: 'PENDING', emailVerifiedAt: new Date() } });
    const verification = `/admin/students/${student.id}/verify`;
    const change = { verificationResult: 'VERIFIED', reason: 'Verificación sintética de coordinación' };
    assert.equal((await call(verification, 'PATCH', alumni, change)).status, 403);
    const result = await call(verification, 'PATCH', admin, change);
    assert.equal(result.status, 200);
    const verified = await readUser(student);
    assert.equal(verified.approvalStatus, 'APPROVED');
    assert.ok(verified.verifiedAt);
    assert.equal(await db.activityLog.count({ where: { subjectUserId: student.id } }), 1);
    assert.deepEqual(await profile(student), before);
  });

  await t.test('foto: multipart, autorización, límites, reemplazo, recarga y fallo del SDK', async (photoTest) => {
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAAFElEQVR4nGNkmLmCARtgwio6aCUA/qYBURTP7hwAAAAASUVORK5CYII=', 'base64');
    const replacement = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAAFElEQVR4nGNkt/dmwAaYsIoOWgkAduoAoXCQq1QAAAAASUVORK5CYII=', 'base64');
    const providerCalls = [];
    let rejectUpload = false;
    photoTest.mock.method(cloudinary.uploader, 'upload_stream', (options, callback) => ({
      end(bytes) {
        providerCalls.push({ options, bytes });
        if (rejectUpload) callback(new Error('Fallo simulado del proveedor'));
        else callback(null, { version: providerCalls.length });
      },
    }));

    function upload(user, bytes = png, type = 'image/png', path = `${route}/picture`) {
      const data = new FormData();
      data.set('image', new Blob([bytes], { type }), 'sintetica.png');
      return call(path, 'POST', user, data);
    }

    assert.equal((await upload(null)).status, 401);
    assert.equal((await upload(admin)).status, 403);
    assert.equal((await upload(company)).status, 403);
    assert.equal((await upload(alumni, Buffer.from('sintético'), 'text/plain')).status, 400);
    assert.equal((await upload(alumni, Buffer.from('PNG falso'))).status, 400);
    assert.equal((await upload(alumni, Buffer.alloc(2 * 1024 * 1024 + 1))).status, 400);
    assert.equal(providerCalls.length, 0);
    assert.equal((await readUser(alumni)).profilePictureUrl, null);

    const first = await upload(alumni, png, 'image/jpeg', `${route}/picture?userId=${student.id}`);
    assert.equal(first.status, 200);
    assert.equal((await readUser(alumni)).profilePictureUrl, first.body.data.profilePictureUrl);
    assert.equal((await readUser(student)).profilePictureUrl, null);
    const second = await upload(alumni, replacement);
    assert.equal(second.status, 200);
    const secondUrl = second.body.data.profilePictureUrl;
    assert.notEqual(secondUrl, first.body.data.profilePictureUrl);
    const fresh = await call(route, 'GET', alumni);
    assert.equal(fresh.status, 200);
    assert.equal(fresh.body.data.profilePictureUrl, secondUrl);
    assert.equal((await readUser(alumni)).profilePictureUrl, secondUrl);

    const companyProfile = await db.companyProfile.create({ data: {
      userId: company.id, companyName: 'Empresa sintética', contactName: 'Contacto sintético',
      nif: 'synthetic-photo-test', sector: 'Prueba', phone: '00000000', location: 'Prueba',
      approvalStatus: 'APPROVED',
    } });
    const job = await db.job.create({ data: {
      title: 'Oferta sintética', description: 'Prueba', status: 'OPEN', companyProfileId: companyProfile.id,
    } });
    const photoUrl = secondUrl.slice('/api'.length);
    const transport = fetch;
    const fakeProvider = 'https://cloudinary.example.invalid/private-photo';
    const jpeg = Buffer.from([255, 216, 255, 217]);
    photoTest.mock.method(cloudinary, 'url', (publicId, options) => {
      assert.equal(publicId, `uam_connect_profiles/student_${alumni.id}`);
      assert.equal(options.sign_url, true);
      assert.equal(options.type, 'authenticated');
      return fakeProvider;
    });
    photoTest.mock.method(globalThis, 'fetch', (input, options) => input === fakeProvider
      ? Promise.resolve(new Response(jpeg, { headers: { 'Content-Type': 'image/jpeg' } }))
      : transport(input, options));
    const read = async (url, user) => fetch(base + url, { headers: user ? { Authorization: `Bearer ${await token(user)}` } : {} });
    assert.equal((await read(photoUrl, null)).status, 401);
    assert.equal((await read(photoUrl, admin)).status, 404);
    assert.equal((await read(photoUrl, student)).status, 404);
    assert.equal((await read(photoUrl, company)).status, 404);
    assert.equal((await read(first.body.data.profilePictureUrl.slice('/api'.length), alumni)).status, 404);
    const application = await db.application.create({ data: { userId: alumni.id, jobId: job.id } });
    for (const authorized of [alumni, company]) {
      const result = await read(photoUrl, authorized);
      assert.equal(result.status, 200);
      assert.match(result.headers.get('cache-control'), /no-store/);
      assert.deepEqual(Buffer.from(await result.arrayBuffer()), jpeg);
    }
    await db.application.update({ where: { id: application.id }, data: { status: 'WITHDRAWN', withdrawnAt: new Date() } });
    assert.equal((await read(photoUrl, company)).status, 404);

    rejectUpload = true;
    assert.equal((await upload(alumni)).status, 500);
    assert.equal((await readUser(alumni)).profilePictureUrl, secondUrl);
    assert.deepEqual(providerCalls.map(({ bytes }) => bytes), [png, replacement, png]);
    for (const { options } of providerCalls) {
      assert.equal(options.public_id, `student_${alumni.id}`);
      assert.equal(options.overwrite, true);
      assert.equal(options.invalidate, true);
      assert.equal(options.type, 'authenticated');
      assert.equal(options.backup, false);
    }
  });

  await t.test('un JWT revocado ya no puede escribir el perfil ni la foto', async () => {
    const before = await profile(student);
    await db.user.update({ where: { id: student.id }, data: { authVersion: { increment: 1 } } });
    const denied = await call(route, 'PATCH', student, { availability: 'No debe persistir' });
    assert.equal(denied.status, 401);
    assert.equal(denied.body.code, 'SESSION_REVOKED');
    assert.deepEqual(await profile(student), before);
    assert.equal((await call(`${route}/picture`, 'POST', student)).status, 401);
  });
});
