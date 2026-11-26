'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), crypto = require('node:crypto');
if (process.env.RUN_DATABASE_TESTS !== '1') test('consentimiento HTTP persistido', { skip: 'Requiere base aislada' }, () => {});
else {
  const target = new URL(process.env.TEST_DATABASE_URL || 'invalid:');
  if (!['localhost', '127.0.0.1', '[::1]'].includes(target.hostname) || !/^\/uam_test_[a-z0-9_]+$/.test(target.pathname)) throw Error('Base desechable requerida');
  process.env.DATABASE_URL = target.href;
  const db = require('../src/config/prisma');
  test('API publica el mismo aviso, bloquea faltantes/versiones obsoletas y conserva el histórico', async () => {
    const fs = require('node:fs/promises'), path = require('node:path'), os = require('node:os');
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'uam-privacy-test-'));
    const previousRoster = process.env.INSTITUTIONAL_ROSTER_DIR;
    process.env.INSTITUTIONAL_ROSTER_DIR = path.join(dir, 'rosters');
    const fixture = require('../scripts/test-privacy-env.cjs');
    const saved = Object.fromEntries(Object.keys(fixture).map(key => [key, process.env[key]]));
    const server = await new Promise(resolve => { const s = require('../src/index').listen(0, '127.0.0.1', () => resolve(s)); });
    const call = async (path, data) => {
      const res = await fetch(`http://127.0.0.1:${server.address().port}/api/auth/${path}`, data ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) } : {});
      return { code: res.status, body: await res.json(), cache: res.headers.get('cache-control') };
    };
    const suffix = crypto.randomUUID();
    const student = { email: `${suffix}@uamv.edu.ni`, password: 'Testing123!', cif: '99887766', firstName: 'Prueba', lastName: 'Sintética', major: 'Sistemas', role: 'ALUMNI', consentAccepted: true, consentVersion: 'privacy-test-v3' };
    const company = { email: `co-${suffix}@example.invalid`, companyName: 'Empresa ficticia', contactName: 'Equipo', nif: suffix, sector: 'Prueba', phone: '00000000', recruiterAcademicLevel: 'OTHER', recruiterJobTitle: 'Responsable de talento QA', corporatePhone: '22550000', location: 'Managua', officeAddress: 'Ficticia', consentAccepted: true, consentVersion: 'privacy-test-v3' };
    try {
      const historical = await db.user.create({ data: { email: `history-${suffix}@example.invalid`, passwordHash: 'fixture', role: 'STUDENT', privacyConsentVersion: 'historical-v1', privacyConsentAt: new Date('2026-01-01') } });
      const admin = await db.user.create({ data: { email: `admin-${suffix}@example.invalid`, passwordHash: 'fixture', role: 'ADMIN' } });
      const workbook = new (require('exceljs').Workbook)();
      const sheet = workbook.addWorksheet('Padron');
      sheet.addRow(['cif','academicStatus','firstName','lastName','email','major','active','graduationYear','gender','faculty']);
      sheet.addRow(['12344321','STUDENT','Persona','Ficticia','fixture@uamv.edu.ni','Sistemas',true,2027,'Femenino','Ingeniería']);
      await require('../src/services/institutionalRosterSource').activateRoster({ buffer: Buffer.from(await workbook.xlsx.writeBuffer()), actorUserId: admin.id, filename: 'privacidad-ficticia.xlsx' });
      Object.assign(process.env, fixture, { PRIVACY_POLICY_VERSION: 'privacy-test-v3', PRIVACY_POLICY_APPROVED: 'false' });
      const pending = await call('privacy-policy');
      assert.equal(pending.body.data.registrationAvailable, false);
      assert.equal(pending.body.data.version, null);
      for (const [role, payload] of [['student', student], ['company', company]]) {
        const blocked = await call(`register/${role}`, payload);
        assert.equal(blocked.code, 503); assert.equal(blocked.body.code, 'PRIVACY_NOT_READY');
        assert.equal(await db.user.count({ where: { email: payload.email } }), 0);
      }
      process.env.PRIVACY_POLICY_APPROVED = 'true';
      const published = await call('privacy-policy');
      assert.equal(published.cache, 'no-store');
      assert.equal(published.body.data.version, 'privacy-test-v3');
      assert.equal(published.body.data.content, fixture.PRIVACY_NOTICE_TEXT);
      for (const [role, payload] of [['student', student], ['company', company]]) {
        assert.equal((await call(`register/${role}`, { ...payload, consentAccepted: false })).code, 400);
        const stale = await call(`register/${role}`, { ...payload, consentVersion: 'historical-v1' });
        assert.equal(stale.code, 409); assert.equal(stale.body.code, 'CONSENT_OUTDATED');
        assert.equal((await call(`register/${role}`, payload)).code, 201);
        const stored = await db.user.findUnique({ where: { email: payload.email } });
        assert.equal(stored.privacyConsentVersion, 'privacy-test-v3'); assert.ok(stored.privacyConsentAt);
      }
      const unchanged = await db.user.findUnique({ where: { id: historical.id } });
      assert.equal(unchanged.privacyConsentVersion, 'historical-v1');
      assert.equal(unchanged.privacyConsentAt.toISOString(), '2026-01-01T00:00:00.000Z');
    } finally {
      for (const [key, value] of Object.entries(saved)) { if (value === undefined) delete process.env[key]; else process.env[key] = value; }
      await new Promise(resolve => server.close(resolve)); await db.$disconnect();
      if (previousRoster === undefined) delete process.env.INSTITUTIONAL_ROSTER_DIR; else process.env.INSTITUTIONAL_ROSTER_DIR = previousRoster;
      if (path.dirname(dir) !== path.resolve(os.tmpdir()) || !path.basename(dir).startsWith('uam-privacy-test-')) throw Error('Ruta temporal inesperada');
      await fs.rm(dir, { recursive: true, force: true });
    }
  });
}
