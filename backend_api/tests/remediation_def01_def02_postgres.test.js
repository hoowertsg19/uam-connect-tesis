'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');

if (process.env.RUN_DATABASE_TESTS !== '1') {
  test('DEF-01 y DEF-02 requieren PostgreSQL desechable', { skip: true }, () => {});
} else {
  const database = new URL(process.env.TEST_DATABASE_URL);
  assert.ok(['127.0.0.1', 'localhost'].includes(database.hostname));
  assert.match(database.pathname, /^\/uam_test_[a-z0-9_]+$/);
  process.env.DATABASE_URL = database.href;
  const fs = require('node:fs/promises');
  const path = require('node:path');
  const os = require('node:os');
  const crypto = require('node:crypto');
  const { fixtureAccess } = require('./fixtures/accessSession.cjs');
  const ExcelJS = require('exceljs');
  const db = require('../src/config/prisma');
  const { createSecurityChallengeService, decryptSecurityMail } = require('../src/services/securityChallengeService');
  const makePdf = require('./corePdfFixture');

  test('DEF-01 y DEF-02 con HTTP y PostgreSQL sintético', async (t) => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), 'uam-def0102-'));
    process.env.INSTITUTIONAL_ROSTER_DIR = path.join(root, 'roster');
    process.env.CV_LOCAL_DIR = path.join(root, 'cv');
    process.env.CV_STORAGE_DRIVER = 'local';
    await fs.mkdir(process.env.CV_LOCAL_DIR);
    const server = require('../src/index').listen(0, '127.0.0.1');
    t.after(async () => {
      server.closeAllConnections();
      await new Promise((resolve) => server.close(resolve));
      await db.$disconnect();
      if (path.dirname(root) === os.tmpdir() && path.basename(root).startsWith('uam-def0102-')) {
        await fs.rm(root, { recursive: true, force: true });
      }
    });
    await require('node:events').once(server, 'listening');
    const base = `http://127.0.0.1:${server.address().port}/api`;
    const token = (user) => fixtureAccess(db, user);
    async function http(route, { user, method = 'GET', payload } = {}) {
      return fetch(base + route, { method, headers: {
        ...(user ? { Authorization: 'Bearer ' + await token(user) } : {}),
        ...(payload && !(payload instanceof FormData) ? { 'Content-Type': 'application/json' } : {}),
      }, body: payload instanceof FormData ? payload : JSON.stringify(payload) });
    }
    async function user(role, name, cif) {
      return db.user.create({ data: {
        role, email: name + '@uamv.edu.ni', passwordHash: 'synthetic-unused',
        approvalStatus: cif ? 'PENDING' : 'APPROVED',
        ...(cif ? { studentProfile: { create: { cif, firstName: name, lastName: 'Prueba', major: 'Sistemas' } } } : {}),
        ...(role === 'COMPANY' ? { companyProfile: { create: {
          companyName: 'QA', contactName: 'QA', nif: 'QA-NIF', sector: 'QA',
          phone: '12345678', location: 'QA', approvalStatus: 'APPROVED',
        } } } : {}),
      }, include: { studentProfile: true, companyProfile: true } });
    }
    const admin = await user('ADMIN', 'admin');
    const student = await user('STUDENT', 'estudiante', '00123456');
    const alumni = await user('ALUMNI', 'egresado', '00123457');
    const missing = await user('STUDENT', 'sin-fila', '00123458');
    const different = await user('STUDENT', 'otro-registrado', '00123459');
    const outsider = await user('STUDENT', 'sin-coincidencia', '00123460');

    await t.test('la evidencia une CIF, correo, rol, versión y clave foránea en la misma transacción', async () => {
      const book = new ExcelJS.Workbook();
      const sheet = book.addWorksheet('Padron');
      sheet.addRow(['cif','academicStatus','fullName','email','career','active','graduationYear','gender','faculty']);
      for (const u of [student, alumni, missing, different]) {
        sheet.addRow([u.studentProfile.cif, u.role, 'Persona Prueba', u.email, 'Sistemas', true, 2025, 'No especificado', 'Ingeniería']);
      }
      const roster = require('../src/services/institutionalRosterSource');
      const source = await roster.activateRoster({ buffer: Buffer.from(await book.xlsx.writeBuffer()), actorUserId: admin.id });
      const legacy = new Map();
      for (const u of [student, alumni, different]) {
        legacy.set(u.id, await db.institutionalRecord.create({ data: {
          cif: u.studentProfile.cif, academicStatus: u.role, sourceBatch: 'fixture',
          institutionalEmail: u === different ? outsider.email : u.email,
        } }));
      }
      await assert.rejects(db.institutionalRecord.create({ data: {
        cif: student.studentProfile.cif, academicStatus: student.role, sourceBatch: 'duplicado',
      } }), { code: 'P2002' });
      const issue = createSecurityChallengeService();
      async function otp(u) {
        const { requestId } = await issue.issueEmail(u, { sourceVersionId: source.sourceVersionId });
        const notice = await db.notification.findFirstOrThrow({ where: { userId: u.id, type: 'SECURITY' } });
        return { requestId, code: decryptSecurityMail(notice.metadata.securityPayload).code };
      }
      const studentOtp = await otp(student);
      const failure = createSecurityChallengeService({ db: db.$extends({ query: {
        activityLog: { create() { throw new Error('Fallo sintético de auditoría'); } },
      } }) });
      await assert.rejects(failure.confirmEmail(studentOtp.requestId, studentOtp.code), /Fallo sintético/);
      assert.equal((await db.user.findUniqueOrThrow({ where: { id: student.id } })).emailVerifiedAt, null);
      assert.equal((await db.emailVerificationChallenge.findUniqueOrThrow({ where: { id: studentOtp.requestId } })).consumedAt, null);
      const confirm = (payload) => http('/auth/email-verification/confirm', { method: 'POST', payload });
      const sameOtp = await Promise.all([confirm(studentOtp), confirm(studentOtp)]);
      assert.deepEqual(sameOtp.map((r) => r.status).sort(), [200,409]);
      for (const u of [alumni, missing, different]) assert.equal((await confirm(await otp(u))).status, 200);
      assert.equal((await confirm(await otp(outsider))).status, 409);

      const verified = await db.activityLog.findFirstOrThrow({ where: { eventType: 'EV_ID_01', subjectUserId: student.id }, include: { institutionalRecord: true } });
      assert.equal(verified.institutionalRecord.id, legacy.get(student.id).id);
      assert.equal(JSON.parse(verified.details).sourceVersionId, source.sourceVersionId);
      assert.equal(await db.activityLog.count({ where: { eventType: 'EV_ID_01', subjectUserId: student.id } }), 1);
      for (const [u, code] of [[missing,'INSTITUTIONAL_RECORD_MISSING'], [different,'INSTITUTIONAL_RECORD_INCONSISTENT']]) {
        const event = await db.activityLog.findFirstOrThrow({ where: { eventType: 'EV_ID_01', subjectUserId: u.id } });
        assert.equal(event.institutionalRecordId, null);
        assert.equal(JSON.parse(event.details).institutionalRecordLink, code);
      }
      const manual = '/admin/students/' + student.id + '/verify';
      const verify = () => http(manual, { user: admin, method: 'PATCH', payload: { reason: 'Cotejo de coordinación' } });
      assert.deepEqual((await Promise.all([verify(),verify()])).map((r) => r.status), [200,200]);
      assert.equal(await db.activityLog.count({ where: { eventType: 'EV_ID_01', subjectUserId: student.id } }), 2);
      const decision = () => http('/admin/alumni/' + alumni.id + '/decision', {
        user: admin, method: 'PATCH', payload: { status: 'APPROVED' },
      });
      assert.deepEqual((await Promise.all([decision(),decision()])).map((r) => r.status).sort(), [200,409]);
      const event = await db.activityLog.findFirstOrThrow({ where: { eventType: 'EV_ID_02', subjectUserId: alumni.id } });
      assert.equal(event.institutionalRecordId, legacy.get(alumni.id).id);
      assert.equal(JSON.parse(event.details).sourceVersionId, source.sourceVersionId);
      await assert.rejects(db.activityLog.create({ data: {
        userId: admin.id, entityName: 'Prueba', actionType: 'Prueba', institutionalRecordId: crypto.randomUUID(),
      } }), { code: 'P2003' });
    });

    await t.test('los dos contratos CV son privados, transaccionales e idempotentes como reintento inmediato', async () => {
      const company = await user('COMPANY', 'empresa');
      const job = await db.job.create({ data: { companyProfileId: company.companyProfile.id, title: 'QA', description: 'QA', status: 'OPEN' } });
      const bytes = makePdf();
      async function document(userId, name, mimeType = 'application/pdf') {
        await fs.writeFile(path.join(process.env.CV_LOCAL_DIR, name), bytes);
        return db.cvDocument.create({ data: {
          userId, originalName: name, mimeType, storageKey: 'local_cv:' + name,
          sha256: crypto.createHash('sha256').update(bytes).digest('hex'), byteSize: bytes.length,
        } });
      }
      const [original, profile, foreign, invalid] = await Promise.all([
        document(student.id, 'antes.pdf'), document(student.id, 'perfil.pdf'),
        document(alumni.id, 'privado.pdf'), document(student.id, 'no-pdf.txt', 'text/plain'),
      ]);
      const app = await db.application.create({ data: {
        userId: student.id, jobId: job.id, cvDocumentId: original.id, appliedCvUrl: original.storageKey,
      } });
      const route = '/participants/applications/' + app.id + '/cv';
      const replace = (payload, u = student) => http(route, { user: u, method: 'PATCH', payload });
      const eventCount = () => db.applicationEvent.count({ where: { applicationId: app.id, eventType: 'EV_APP_04' } });
      for (const [id, status] of [[crypto.randomUUID(),404],[foreign.id,404],[invalid.id,400],[null,400]]) {
        assert.equal((await replace({ cvDocumentId: id })).status, status);
      }
      assert.equal((await replace({ cvDocumentId: profile.id }, alumni)).status, 404);
      const before = await db.cvDocument.count();
      const link = () => replace({ cvDocumentId: profile.id });
      assert.deepEqual((await Promise.all([link(),link()])).map((r) => r.status), [200,200]);
      assert.equal(await eventCount(), 1);
      assert.equal(await db.cvDocument.count(), before);
      const current = await db.application.findUniqueOrThrow({ where: { id: app.id } });
      assert.equal(current.cvDocumentId, profile.id);
      assert.equal(current.appliedCvUrl, profile.storageKey);
      assert.deepEqual(Buffer.from(await (await http(route, { user: student })).arrayBuffer()), bytes);
      assert.equal((await http(route, { user: alumni })).status, 404);
      const upload = () => {
        const form = new FormData();
        form.set('cv', new Blob([bytes], { type: 'application/pdf' }), 'nuevo.pdf');
        return replace(form);
      };
      assert.deepEqual((await Promise.all([upload(),upload()])).map((r) => r.status), [200,200]);
      assert.equal(await eventCount(), 2);
      assert.equal(await db.cvDocument.count(), before + 1);
      const mixed = new FormData();
      mixed.set('cv', new Blob([bytes], { type: 'application/pdf' }), 'mixto.pdf');
      mixed.set('cvDocumentId', profile.id);
      assert.equal((await replace(mixed)).status, 400);
      await db.application.update({ where: { id: app.id }, data: { status: 'REVIEWING' } });
      assert.equal((await link()).status, 409);
      await db.application.update({ where: { id: app.id }, data: { status: 'WITHDRAWN', withdrawnAt: new Date() } });
      assert.equal((await link()).status, 409);
      await db.user.update({ where: { id: student.id }, data: { authVersion: { increment: 1 } } });
      assert.equal((await link()).status, 401);
      assert.equal(await eventCount(), 2);
    });
  });
}
