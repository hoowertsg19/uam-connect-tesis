'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');

test('registro, revisión y perfil privado de contactos empresariales en PostgreSQL', {
  skip: process.env.RUN_DATABASE_TESTS !== '1',
  timeout: 45000,
}, async (t) => {
  const target = new URL(process.env.TEST_DATABASE_URL);
  assert.equal(target.hostname, '127.0.0.1');
  assert.match(target.pathname, /^\/uam_test_[a-z0-9_]+$/);
  assert.notEqual(target.port, '5432');
  Object.assign(process.env, require('../scripts/test-privacy-env.cjs'), {
    DATABASE_URL: target.href, NODE_ENV: 'test', MAIL_MODE: 'disabled',
  });
  const db = require('../src/config/prisma');
  t.after(() => db.$disconnect());
  const app = require('../src/index');
  const server = await new Promise(resolve => {
    const listening = app.listen(0, '127.0.0.1', () => resolve(listening));
  });
  t.after(() => new Promise(resolve => server.close(resolve)));
  const base = 'http://127.0.0.1:' + server.address().port + '/api';
  const { fixtureAccess } = require('./fixtures/accessSession.cjs');
  const actor = (role, fields = {}) => db.user.create({ data: {
    role, email: randomUUID() + '@example.invalid', passwordHash: 'sintético',
    approvalStatus: 'APPROVED', ...fields,
  } });
  async function call(route, status, { method = 'GET', body, token, revision } = {}) {
    const res = await fetch(base + route, {
      method,
      headers: {
        ...(body && { 'Content-Type': 'application/json' }),
        ...(token && { Authorization: 'Bearer ' + token }),
        ...(revision !== undefined && { 'X-Company-Profile-Revision': String(revision) }),
      },
      body: body && JSON.stringify(body),
    });
    const payload = await res.json();
    assert.equal(res.status, status, JSON.stringify(payload));
    return payload.data ?? payload;
  }

  const legacy = process.env.UAM_TEST_LEGACY_COMPANY
    ? await db.user.findUniqueOrThrow({ where: { id: process.env.UAM_TEST_LEGACY_COMPANY } })
    : await actor('COMPANY', { companyProfile: { create: {
        companyName: 'Empresa histórica QA', contactName: 'Reclutador sintético',
        nif: randomUUID(), sector: 'Tecnología y Software', phone: '88887777',
        location: 'Managua', officeAddress: 'Dirección de prueba', approvalStatus: 'APPROVED',
      } } });
  const admin = await actor('ADMIN');
  const student = await actor('STUDENT', {
    verifiedAt: new Date(), emailVerifiedAt: new Date(),
    studentProfile: { create: { cif: '00981234', firstName: 'Persona', lastName: 'Sintética', major: 'Sistemas', registrationReviewedAt: new Date() } },
  });
  const adminToken = await fixtureAccess(db, admin);
  const studentToken = await fixtureAccess(db, student);
  const legacyToken = await fixtureAccess(db, legacy);
  const personal = '+505 88887777';
  const corporate = '+505 22550000';
  const registration = {
    companyName: 'Empresa nueva QA', contactName: 'Reclutador sintético',
    nif: randomUUID(), sector: 'Tecnología y Software', phone: personal,
    location: 'Managua', officeAddress: 'Dirección de prueba',
    recruiterAcademicLevel: 'MASTERS', recruiterJobTitle: '  Gerente   de Recursos Humanos  ', corporatePhone: corporate, phoneExtension: '0042',
    consentAccepted: true, consentVersion: process.env.PRIVACY_POLICY_VERSION,
    email: randomUUID() + '@example.invalid',
  };
  const register = (body, status) => call('/auth/register/company', status, { method: 'POST', body });

  for (const invalid of [
    { recruiterJobTitle: undefined }, { recruiterJobTitle: '' }, { recruiterJobTitle: 'x'.repeat(101) },
    { recruiterJobTitle: 'Cargo\nInválido' }, { recruiterAcademicLevel: undefined }, { corporatePhone: undefined }, { phone: undefined },
    { phone: 'ABC12345' }, { corporatePhone: '2255abc' }, { recruiterAcademicLevel: 'UNKNOWN' },
    { phoneExtension: '00-42' }, { phoneExtension: 42 }, { phoneExtension: '00000000000' },
  ]) await register({ ...registration, ...invalid }, 400);
  assert.equal(await db.user.count({ where: { email: registration.email } }), 0);

  const saved = await register(registration, 201);
  const company = await db.companyProfile.findUniqueOrThrow({ where: { userId: saved.userId } });
  assert.deepEqual(
    [company.phone, company.corporatePhone, company.phoneExtension, company.recruiterAcademicLevel],
    [personal, corporate, '0042', 'MASTERS'],
  );
  assert.equal(company.recruiterJobTitle, 'Gerente de Recursos Humanos');
  const withoutExtension = await register({
    ...registration, email: randomUUID() + '@example.invalid', nif: randomUUID(), phoneExtension: undefined,
  }, 201);
  assert.equal((await db.companyProfile.findUniqueOrThrow({ where: { userId: withoutExtension.userId } })).phoneExtension, null);

  const dossier = '/admin/workspace/companies/' + company.id;
  await call(dossier, 403, { token: studentToken });
  const historic = await call('/company/profile', 200, { token: legacyToken });
  assert.deepEqual([historic.phone, historic.recruiterAcademicLevel, historic.corporatePhone, historic.phoneExtension], ['88887777', null, null, null]);
  assert.equal(historic.recruiterJobTitle, null);
  const pending = await call('/admin/companies/pending', 200, { token: adminToken });
  assert.ok(pending.some(row => row.id === company.id && row.phoneExtension === '0042'));
  const reviewed = await call(dossier, 200, { token: adminToken });
  assert.deepEqual([reviewed.phone, reviewed.corporatePhone, reviewed.phoneExtension, reviewed.recruiterAcademicLevel], [personal, corporate, '0042', 'MASTERS']);
  assert.equal(reviewed.recruiterJobTitle, 'Gerente de Recursos Humanos');
  await call('/admin/companies/' + company.id + '/approve', 200, { method: 'PATCH', token: adminToken, body: {} });
  assert.equal((await call(dossier, 200, { token: adminToken })).approvalStatus, 'APPROVED');

  const revise = (body, revision, status) => call('/company/profile', status, {
    method: 'PATCH', token: legacyToken, revision, body,
  });
  await revise({ phoneExtension: '0042' }, historic.revision, 400);
  await revise({ recruiterJobTitle: '' }, historic.revision, 400);
  const edited = await revise({ recruiterJobTitle: 'Directora  Administrativa', recruiterAcademicLevel: 'SPECIALIZATION', corporatePhone: corporate, phoneExtension: '0007' }, historic.revision, 200);
  assert.deepEqual([edited.phone, edited.recruiterAcademicLevel, edited.corporatePhone, edited.phoneExtension], [historic.phone, 'SPECIALIZATION', corporate, '0007']);
  assert.equal(edited.recruiterJobTitle, 'Directora Administrativa');
  assert.equal((await db.companyProfile.findUniqueOrThrow({ where: { userId: legacy.id } })).recruiterJobTitle, 'Directora Administrativa');
  await revise({ phoneExtension: '07a' }, edited.revision, 400);
  const cleared = await revise({ phoneExtension: null }, edited.revision, 200);
  assert.equal(cleared.phoneExtension, null);
  assert.equal((await db.companyProfile.findUniqueOrThrow({ where: { userId: legacy.id } })).phoneExtension, null);

  const opening = await db.job.create({ data: {
    companyProfileId: company.id, title: 'Vacante sintética privacidad', description: 'Prueba de proyección pública.', status: 'OPEN',
  } });
  const legacyCatalog = await call('/jobs', 200, { token: studentToken });
  const legacyListing = legacyCatalog.find(row => row.id === opening.id);
  assert.equal(legacyListing.companyProfile.companyName, registration.companyName);
  const publicProfile = await call('/participants/companies/' + company.id, 200, { token: studentToken });
  for (const field of ['phone', 'recruiterAcademicLevel', 'recruiterJobTitle', 'corporatePhone', 'phoneExtension']) {
    assert.equal(Object.hasOwn(publicProfile.company, field), false);
    assert.equal(Object.hasOwn(legacyListing.companyProfile, field), false);
  }
});
