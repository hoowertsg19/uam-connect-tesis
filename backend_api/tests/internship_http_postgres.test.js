'use strict';

const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { once } = require('node:events');
const { setTimeout: sleep } = require('node:timers/promises');
const test = require('node:test');
const ExcelJS = require('exceljs');
const { fixtureAccess } = require('./fixtures/accessSession.cjs');
const { Client } = require('pg');

test('T07 serializa la aceptación real entre empresas y conserva el historial', { skip: process.env.RUN_T07_DATABASE_TESTS !== '1' }, async (t) => {
  const url = new URL(process.env.T07_TEST_DATABASE_URL);
  assert.equal(url.hostname, '127.0.0.1');
  assert.equal(url.username, 't07_owner');
  assert.match(url.pathname, /^\/uam_t07_[a-f0-9]{8}$/);
  assert.ok(url.port && url.port !== '5432');
  assert.ok(process.env.T07_TEST_ROSTER_DIR);
  Object.assign(process.env, require('../scripts/test-privacy-env.cjs'), {
    DATABASE_URL: url.href, NODE_ENV: 'test', JWT_SECRET: 't07-synthetic-signing-key-only',
    INSTITUTIONAL_ROSTER_DIR: process.env.T07_TEST_ROSTER_DIR, MAIL_MODE: 'disabled',
    INTERNSHIP_LIFECYCLE_ENABLED: 'false', ACADEMIC_GRADES_ENABLED: 'false',
  });
  const prisma = require('../src/config/prisma');
  t.after(() => prisma.$disconnect());
  const [target] = await prisma.$queryRaw`SELECT current_database() AS database, rolsuper FROM pg_roles WHERE rolname = current_user`;
  assert.deepEqual(target, { database: url.pathname.slice(1), rolsuper: false });
  const [history] = await prisma.$queryRaw`SELECT count(*)::int AS total FROM "_prisma_migrations" WHERE finished_at IS NOT NULL`;
  assert.ok(history.total >= 29);
  const one = await prisma.user.create({ data: { email: 'one@example.invalid', passwordHash: 'fixture', role: 'STUDENT',
    verifiedAt: new Date(), emailVerifiedAt: new Date(),
    studentProfile: { create: { cif: '00112233', firstName: 'Estudiante', lastName: 'Sintético', major: 'Legada', registrationReviewedAt: new Date() } },
  } });
  const admin = await prisma.user.create({ data: { email: 'admin@example.invalid', passwordHash: 'fixture', role: 'ADMIN' } });
  async function company(label) {
    return prisma.user.create({ data: { email: `${label}@example.invalid`, passwordHash: 'fixture', role: 'COMPANY',
      companyProfile: { create: { companyName: label, contactName: 'Prueba', nif: label, sector: 'Prueba',
        phone: '00000000', location: 'Prueba', approvalStatus: 'APPROVED' } },
    }, include: { companyProfile: true } });
  }
  const first = await company('first');
  const second = await company('second');
  const workbook = new ExcelJS.Workbook();
  workbook.addWorksheet('Padron').addRows([
    ['cif', 'academicStatus', 'fullName', 'email', 'major', 'active', 'graduationYear', 'gender', 'faculty'],
    ['00112233', 'STUDENT', 'Estudiante Sintético', 'one@example.invalid', 'Legada', true],
  ]);
  workbook.addWorksheet('Matriculas').addRows([
    ['cif', 'programCode', 'programName', 'academicStatus'],
    ['00112233', 'TEST-A', 'Carrera A', 'ACTIVE'],
    ['00112233', 'TEST-B', 'Carrera B', 'ACTIVE'],
  ]);
  await require('../src/services/institutionalRosterSource').activateRoster({
    buffer: Buffer.from(await workbook.xlsx.writeBuffer()), actorUserId: admin.id,
  });
  const cv = await prisma.cvDocument.create({ data: {
    userId: one.id, storageKey: 'cvs/synthetic-t07.pdf', originalName: 'synthetic.pdf', byteSize: 12, sha256: '0'.repeat(64),
  } });
  async function makeJob(owner, name, opportunityType = 'INTERNSHIP') {
    const job = await prisma.job.create({ data: { companyProfileId: owner.companyProfile.id,
      title: name, description: 'Descripción sintética', opportunityType, status: 'OPEN',
    } });
    const version = await prisma.jobVersion.create({ data: { jobId: job.id, versionNumber: 1, title: name,
      description: job.description, opportunityType, targetCareers: [], modality: 'ON_SITE', slotsAvailable: 1, applicationLimit: 25,
      schedule: 'Horario sintético', contactDetails: 'Prueba', benefitsConditions: 'Prueba', location: 'Managua',
    } });
    await prisma.job.update({ where: { id: job.id }, data: { currentVersionId: version.id } });
    return { id: job.id, version: version.id };
  }
  const a = await makeJob(first, 'Pasantía A');
  const b = await makeJob(second, 'Pasantía B');
  const again = await makeJob(second, 'Pasantía alternativa');
  const job = await makeJob(first, 'Empleo', 'VACANCY');
  const historical = await makeJob(second, 'Pasantía anterior');
  const historicalConfirmed = await makeJob(first, 'Pasantía anterior confirmada');
  const nonCurricular = await makeJob(first, 'Pasantía no curricular');
  const server = require('../src/index').listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(async () => { server.closeAllConnections(); await new Promise((resolve) => server.close(resolve)); });
  const root = `http://127.0.0.1:${server.address().port}/api`;

  async function request(path, user, { method = 'GET', body, status } = {}) {
    const auth = await fixtureAccess(prisma, user);
    const response = await fetch(root + path, { method, headers: { Authorization: 'Bearer ' + auth,
      ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body && JSON.stringify(body) });
    const payload = await response.json();
    if (status) assert.equal(response.status, status, JSON.stringify(payload));
    return { ...payload, http: response.status };
  }
  const details = (offer) => request(`/participants/jobs/${offer.id}`, one, { status: 200 });
  const submit = (offer, enrollmentId, status, intent = randomUUID()) => request(`/participants/jobs/${offer.id}/apply`, one, {
    method: 'POST', status, body: { idempotencyId: intent, jobVersionId: offer.version, cvDocumentId: cv.id,
      ...(enrollmentId ? { internshipEnrollmentId: enrollmentId } : {}) },
  });
  const decision = (app, owner, state, status) => request(`/company/applications/${app}/status`, owner,
    { method: 'PATCH', status, body: { status: state } });
  const manage = (app, action, status = 200, extra = {}) => request(`/admin/internships/${app}/decision`, admin,
    { method: 'POST', status, body: { action, reason: 'Motivo de prueba', ...extra } });

  assert.equal('internship' in (await details(a)).data, false);
  await request('/admin/internships', admin, { status: 404 });
  const old = await submit(historical, null, 201);
  const oldConfirmed = await submit(historicalConfirmed, null, 201);
  await decision(old.data.applicationId, second, 'REVIEWING', 200);
  await decision(old.data.applicationId, second, 'ACCEPTED', 200);
  await decision(oldConfirmed.data.applicationId, first, 'REVIEWING', 200);
  await decision(oldConfirmed.data.applicationId, first, 'ACCEPTED', 200);
  assert.equal(await prisma.internshipPlacement.count(), 0);

  process.env.INTERNSHIP_LIFECYCLE_ENABLED = 'true';
  const queue = await request('/admin/internships?mode=historical', admin, { status: 200 });
  assert.deepEqual(new Set(queue.data.rows.map((row) => row.id)), new Set([old.data.applicationId, oldConfirmed.data.applicationId]));
  assert.equal((await submit(a, null, 409)).code, 'INTERNSHIP_HISTORY_REVIEW_REQUIRED');
  await manage(old.data.applicationId, 'RECONCILE_DISMISS');
  const historicalCase = await request(`/admin/internships/${oldConfirmed.data.applicationId}`, admin, { status: 200 });
  const confirmed = { kind: 'NON_CURRICULAR', internshipEnrollmentId: historicalCase.data.enrollments[0].id };
  assert.equal((await manage(oldConfirmed.data.applicationId, 'RECONCILE_RESERVE', 200, confirmed)).data.status, 'ACCEPTED_PENDING_START');
  await manage(oldConfirmed.data.applicationId, 'RECONCILE_RESERVE', 200, confirmed);
  assert.equal(await prisma.activityLog.count({ where: { entityName: 'InternshipPlacement', actionType: 'RECONCILE_RESERVE' } }), 1);
  await manage(oldConfirmed.data.applicationId, 'CANCEL');
  assert.equal((await submit(a, null, 409)).code, 'INTERNSHIP_CLASSIFICATION_REQUIRED');
  for (const offer of [a, b, again]) {
    await request(`/admin/internship-classifications/${offer.version}`, admin, {
      method: 'PUT', status: 200, body: { kind: 'CURRICULAR', reason: 'Plan sintético' },
    });
  }
  const options = (await details(a)).data.internship;
  assert.equal(options.eligible, true);
  const [ea, eb] = options.enrollments.map(({ id }) => id);
  assert.equal((await submit(a, null, 409)).code, 'INTERNSHIP_ENROLLMENT_REQUIRED');
  const intent = randomUUID();
  const pa = (await submit(a, ea, 201, intent)).data.applicationId;
  assert.equal((await submit(a, ea, 200, intent)).data.applicationId, pa);
  assert.equal((await submit(a, eb, 409, intent)).code, 'IDEMPOTENCY_CONFLICT');
  const pb = (await submit(b, eb, 201)).data.applicationId;
  await decision(pa, first, 'REVIEWING', 200);
  await decision(pb, second, 'REVIEWING', 200);
  const recruiterApplications = await request(`/company/jobs/${a.id}/applications`, first, { status: 200 });
  assert.equal(recruiterApplications.data.applications.find((row) => row.id === pa).internshipEnabled, true);
  const participantApplications = await request('/participants/applications', one, { status: 200 });
  assert.equal(participantApplications.data.find((row) => row.id === pa).internshipEnabled, true);
  assert.equal((await request(`/company/applications/${pa}/internship`, first, { status: 200 })).data.eligible, true);
  await decision(pa, second, 'ACCEPTED', 404);

  // Una conexión adicional fuerza que las dos transacciones HTTP independientes
  // lleguen a competir por la misma fila antes de liberarla.
  const blocker = new Client({ connectionString: url.href });
  await blocker.connect();
  let attempts;
  try {
    await blocker.query('BEGIN');
    await blocker.query('SELECT id FROM "User" WHERE id = $1 FOR NO KEY UPDATE', [one.id]);
    attempts = Promise.all([decision(pa, first, 'ACCEPTED'), decision(pb, second, 'ACCEPTED')]);
    const monitor = new Client({ connectionString: url.href });
    await monitor.connect();
    let waiting = 0;
    try {
      for (let i = 0; i < 35 && waiting < 2; i++) {
        const { rows } = await monitor.query("SELECT count(*)::int AS n FROM pg_stat_activity WHERE datname=current_database() AND wait_event_type='Lock' AND query LIKE '%FOR NO KEY UPDATE%'");
        waiting = rows[0].n;
        if (waiting < 2) await sleep(60);
      }
      assert.equal(waiting, 2);
    } finally { await monitor.end(); }
  } finally { await blocker.query('ROLLBACK'); await blocker.end(); }
  const results = await attempts;
  assert.deepEqual(results.map((r) => r.http).sort(), [200, 409]);
  assert.equal(results.find((r) => r.http === 409).code, 'INTERNSHIP_ALREADY_COMMITTED');
  const wonFirst = results[0].http === 200;
  const [accepted, acceptedCompany, waiting, waitingCompany, completedEnrollment] =
    wonFirst ? [pa, first, pb, second, ea] : [pb, second, pa, first, eb];
  assert.equal(await prisma.application.count({ where: { status: 'REVIEWING', id: { in: [pa, pb] } } }), 1);
  assert.equal(await prisma.applicationEvent.count({ where: { applicationId: { in: [pa, pb] }, toStatus: 'ACCEPTED' } }), 1);
  const winningJob = wonFirst ? a : b;
  const losingJob = wonFirst ? b : a;
  assert.equal((await prisma.job.findUnique({ where: { id: winningJob.id } })).status, 'CLOSED');
  assert.equal((await prisma.job.findUnique({ where: { id: losingJob.id } })).status, 'OPEN');
  await decision(accepted, acceptedCompany, 'ACCEPTED', 200);
  assert.equal(await prisma.applicationEvent.count({ where: { applicationId: accepted, toStatus: 'ACCEPTED' } }), 1);
  const pending = (await details(again)).data.internship;
  assert.equal(pending.applicationId, accepted);
  assert.equal(pending.commitment.status, 'ACCEPTED_PENDING_START');
  const losingCompanyView = await request(`/company/applications/${waiting}/internship`, waitingCompany, { status: 200 });
  assert.equal(losingCompanyView.data.eligible, false);
  assert.equal(losingCompanyView.data.commitment.status, null);
  assert.equal('applicationId' in losingCompanyView.data, false);
  assert.equal((await submit(again, completedEnrollment, 409)).code, 'INTERNSHIP_ALREADY_COMMITTED');
  await assert.rejects(prisma.internshipPlacement.update({ where: { applicationId: waiting },
    data: { status: 'ACCEPTED_PENDING_START', reservedAt: new Date() },
  }), { code: 'P2002' });
  await manage(accepted, 'COMPLETE', 409);
  await manage(accepted, 'START');
  await submit(job, null, 201);
  await manage(accepted, 'COMPLETE');
  const finished = await prisma.internshipPlacement.findUnique({ where: { applicationId: accepted } });
  await assert.rejects(prisma.internshipPlacement.update({ where: { applicationId: waiting },
    data: { programCode: finished.programCode, status: 'COMPLETED',
      reservedAt: new Date(), startedAt: new Date(), endedAt: new Date() },
  }), { code: 'P2002' });
  assert.equal((await submit(again, completedEnrollment, 409)).code, 'CURRICULAR_INTERNSHIP_COMPLETED');
  await decision(waiting, waitingCompany, 'ACCEPTED', 200);

  const cancellationPath = `/company/applications/${waiting}/internship/cancellation-request`;
  await request(cancellationPath, acceptedCompany, { method: 'POST', body: { reason: 'No autorizada' }, status: 404 });
  const cancellation = await request(cancellationPath, waitingCompany, { method: 'POST', body: { reason: 'Motivo sintético' }, status: 200 });
  assert.equal(cancellation.data.status, 'ACCEPTED_PENDING_START');
  assert.equal(cancellation.data.cancelRequested, true);
  const adminCase = await request(`/admin/internships/${waiting}`, admin, { status: 200 });
  assert.equal(adminCase.data.cancellationReason, 'Motivo sintético');
  assert.equal((await submit(again, null, 409)).code, 'INTERNSHIP_ALREADY_COMMITTED');
  assert.equal((await manage(waiting, 'START', 409)).code, 'INTERNSHIP_CANCELLATION_PENDING');
  const retained = await manage(waiting, 'DENY_CANCEL');
  assert.equal(retained.data.status, 'ACCEPTED_PENDING_START');
  assert.equal(retained.data.cancelRequested, false);
  await request(cancellationPath, waitingCompany, { method: 'POST', body: { reason: 'Nueva solicitud sintética' }, status: 200 });
  await request(`/admin/internships/${waiting}/decision`, waitingCompany, { method: 'POST', body: { action: 'CANCEL', reason: 'No autorizada' }, status: 403 });
  await manage(waiting, 'CANCEL');
  await manage(waiting, 'CANCEL');
  assert.equal(await prisma.activityLog.count({ where: { entityName: 'InternshipPlacement', actionType: 'CANCEL' } }), 2);
  assert.equal((await prisma.application.findUnique({ where: { id: waiting } })).status, 'ACCEPTED');
  await request(`/company/applications/${waiting}/internship`, { ...waitingCompany, authVersion: 999 }, { status: 401 });
  assert.equal((await details(again)).data.internship.eligible, true);
  await request(`/admin/internship-classifications/${nonCurricular.version}`, admin, {
    method: 'PUT', status: 200, body: { kind: 'NON_CURRICULAR', reason: 'Plan sintético' },
  });
  const practice = (await submit(nonCurricular, completedEnrollment, 201)).data.applicationId;
  await decision(practice, first, 'REVIEWING', 200);
  assert.equal((await decision(practice, first, 'ACCEPTED', 200)).data.internship.kind, 'NON_CURRICULAR');
});
