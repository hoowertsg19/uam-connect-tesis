'use strict';

const assert = require('node:assert/strict');
const { once } = require('node:events');
const { setTimeout: delay } = require('node:timers/promises');
const test = require('node:test');
const ExcelJS = require('exceljs');
const { fixtureAccess } = require('./fixtures/accessSession.cjs');
const { Client } = require('pg');

test('T08 gestiona compromisos propios y serializa resultados y correcciones en PostgreSQL', {
  skip: process.env.RUN_T08_DATABASE_TESTS !== '1',
}, async (t) => {
  const url = new URL(process.env.T08_TEST_DATABASE_URL);
  assert.equal(url.hostname, '127.0.0.1');
  assert.equal(url.username, 't08_owner');
  assert.match(url.pathname, /^\/uam_t08_[a-f0-9]{8}$/);
  assert.ok(url.port && url.port !== '5432' && process.env.T08_TEST_ROSTER_DIR);
  Object.assign(process.env, require('../scripts/test-privacy-env.cjs'), {
    DATABASE_URL: url.href, NODE_ENV: 'test', JWT_SECRET: 't08-synthetic-only-signing-key',
    INSTITUTIONAL_ROSTER_DIR: process.env.T08_TEST_ROSTER_DIR, MAIL_MODE: 'disabled',
    ACADEMIC_GRADES_ENABLED: 'false', INTERNSHIP_LIFECYCLE_ENABLED: 'true', INTERNSHIP_EMPLOYMENT_ENABLED: 'false',
  });
  const db = require('../src/config/prisma');
  t.after(() => db.$disconnect());
  const [identity] = await db.$queryRaw`SELECT current_database() AS database, rolsuper, current_setting('server_version_num') AS version FROM pg_roles WHERE rolname = current_user`;
  assert.equal(identity.database, url.pathname.slice(1));
  assert.equal(identity.rolsuper, false);
  assert.match(identity.version, /^18\d{4}$/);
  const [migrations] = await db.$queryRaw`SELECT count(*)::int AS total FROM "_prisma_migrations" WHERE finished_at IS NOT NULL`;
  assert.ok(migrations.total >= 30);

  const admin = await db.user.create({ data: { email: 'admin@example.invalid', passwordHash: 'fixture', role: 'ADMIN' } });
  async function company(name) {
    return db.user.create({ data: {
      email: name + '@example.invalid', role: 'COMPANY', passwordHash: 'fixture',
      companyProfile: { create: { companyName: name, contactName: 'QA', nif: name, sector: 'Prueba',
        phone: '00000000', location: 'Managua', approvalStatus: 'APPROVED' } },
    }, include: { companyProfile: true } });
  }
  const first = await company('company-first');
  const other = await company('company-other');
  const workbook = new ExcelJS.Workbook();
  const registry = workbook.addWorksheet('Padron');
  registry.addRow(['cif', 'academicStatus', 'fullName', 'email', 'major', 'active', 'graduationYear', 'gender', 'faculty']);
  const studies = workbook.addWorksheet('Matriculas');
  studies.addRow(['cif', 'programCode', 'programName', 'academicStatus']);
  const students = [];
  for (let i = 0; i < 8; i++) {
    const cif = String(i + 1).padStart(8, '0');
    const email = 'participant' + i + '@example.invalid';
    const student = await db.user.create({ data: {
      email, role: 'STUDENT', passwordHash: 'fixture', verifiedAt: new Date(), emailVerifiedAt: new Date(),
      studentProfile: { create: { cif, firstName: 'QA', lastName: String(i), major: 'Carrera anterior' } },
    } });
    students.push({ ...student, cif });
    registry.addRow([cif, 'STUDENT', 'QA ' + i, email, 'Carrera anterior', true]);
    studies.addRow([cif, 'TEST-T08', 'Carrera vinculada QA', 'ACTIVE']);
  }
  await require('../src/services/institutionalRosterSource').activateRoster({
    buffer: Buffer.from(await workbook.xlsx.writeBuffer()), actorUserId: admin.id,
  });
  const people = new Map((await db.institutionalRecord.findMany()).map(row => [row.cif, row.id]));

  async function vacancy(owner) {
    const terms = { title: 'Pasantía sintética', description: 'Fixture', location: 'Managua',
      schedule: 'Horario QA', contactDetails: 'QA', benefitsConditions: 'QA',
      opportunityType: 'INTERNSHIP', modality: 'ON_SITE', targetCareers: [], slotsAvailable: 12, applicationLimit: 25 };
    const job = await db.job.create({ data: { ...terms, companyProfileId: owner.companyProfile.id, status: 'OPEN' } });
    const version = await db.jobVersion.create({ data: { ...terms, jobId: job.id, versionNumber: 1 } });
    await db.job.update({ where: { id: job.id }, data: { currentVersionId: version.id } });
    await db.internshipClassification.create({ data: { jobVersionId: version.id, kind: 'CURRICULAR' } });
    return { id: job.id, versionId: version.id };
  }
  const ownJob = await vacancy(first);
  const alienJob = await vacancy(other);
  const now = new Date();
  const reservedAt = new Date(now.getTime() - 3 * 86400000);
  const startedAt = new Date(now.getTime() - 2 * 86400000);
  const endedAt = new Date(now.getTime() - 86400000);
  async function fixture(job, user, status, appStatus = 'ACCEPTED') {
    const app = await db.application.create({ data: { jobId: job.id, jobVersionId: job.versionId, userId: user.id, status: appStatus } });
    if (status) await db.internshipPlacement.create({ data: { applicationId: app.id, userId: user.id,
      institutionalRecordId: people.get(user.cif), programCode: 'TEST-T08', kind: 'CURRICULAR', status, reservedAt,
      ...(status === 'ACTIVE' || status === 'COMPLETED' ? { startedAt } : {}),
      ...(status === 'COMPLETED' || status === 'CANCELLED' ? { endedAt } : {}),
    } });
    return app;
  }
  const hiredApp = await fixture(ownJob, students[0], 'COMPLETED');
  const noHireApp = await fixture(ownJob, students[1], 'COMPLETED');
  const raceApp = await fixture(ownJob, students[2], 'COMPLETED');
  const pending = await fixture(ownJob, students[3], 'ACCEPTED_PENDING_START');
  const active = await fixture(ownJob, students[4], 'ACTIVE');
  const cancelled = await fixture(ownJob, students[5], 'CANCELLED');
  const historical = await fixture(ownJob, students[6], null);
  const alien = await fixture(alienJob, students[7], 'COMPLETED');
  const alternative = await fixture(alienJob, students[4], null, 'REVIEWING');

  const server = require('../src/index').listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(async () => { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); });
  const root = `http://127.0.0.1:${server.address().port}/api`;
  async function http(path, actor, { method = 'GET', status, body } = {}) {
    const token = await fixtureAccess(db, actor);
    const response = await fetch(root + path, { method, headers: { Authorization: 'Bearer ' + token,
      ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body && JSON.stringify(body) });
    const payload = await response.json();
    if (status) assert.equal(response.status, status, payload.code + ' ' + payload.message + ' ' + path);
    return { ...payload, http: response.status };
  }
  const path = '/company/internships';
  const read = (app, actor = first, status = 200) => http(path + '/' + app.id, actor, { status });
  const write = (app, body, status, actor = first) => http(path + '/' + app.id + '/employment', actor, { status, method: 'PUT', body });
  const adminPath = '/admin/internships/' + hiredApp.id + '/employment';
  const edit = (body, status) => http(adminPath, admin, { status, method: 'PUT', body });

  await http(path, first, { status: 404 });
  assert.equal('employmentEnabled' in (await http('/company/dashboard', first, { status: 200 })).data, false);
  process.env.INTERNSHIP_EMPLOYMENT_ENABLED = 'true';
  assert.equal((await http('/company/dashboard', first, { status: 200 })).data.employmentEnabled, true);
  const items = (await http(path, first, { status: 200 })).data.rows;
  assert.equal(items.length, 7);
  assert.equal(items.some(row => row.applicationId === alien.id), false);
  for (const [state, expected] of [['COMPLETED', 3], ['ACTIVE', 1], ['CANCELLED', 1], ['ACCEPTED_PENDING_START', 1], ['HISTORICAL', 1]]) {
    const response = await http(path + '?status=' + state, first, { status: 200 });
    assert.equal(response.data.rows.length, expected);
  }
  assert.equal((await read(historical)).data.historical, true);
  const snapshot = (await read(hiredApp)).data;
  assert.equal(snapshot.outcome, null);
  assert.equal(snapshot.enrollment.name, 'Carrera vinculada QA');
  assert.deepEqual(snapshot.history, []);
  assert.equal('userId' in snapshot, false);
  await read(alien, first, 404);
  await http(path, students[0], { status: 403 });
  await http(path, { ...first, authVersion: 999 }, { status: 401 });
  await http(adminPath, first, { status: 403 });

  const declined = { status: 'NOT_HIRED' };
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Managua', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(now).map(({ type, value }) => [type, value]));
  const hired = { status: 'HIRED', hiredOn: `${parts.year}-${parts.month}-${parts.day}`, position: 'Analista QA' };
  for (const app of [pending, active, cancelled, historical]) await write(app, declined, 409);
  await write(alien, declined, 404);
  await write(hiredApp, { status: 'HIRED' }, 400);
  await write(hiredApp, { ...hired, hiredOn: '2000-01-01' }, 400);
  const accepted = (await write(hiredApp, hired, 200)).data.outcome;
  assert.equal(accepted.hiredOn, hired.hiredOn);
  assert.equal(accepted.position, hired.position);
  assert.equal((await write(hiredApp, hired, 200)).data.replayed, true);
  await write(hiredApp, declined, 409);
  const notHired = (await write(noHireApp, declined, 200)).data.outcome;
  assert.equal(notHired.hiredOn, null);
  assert.equal(notHired.position, null);
  assert.ok(notHired.decidedAt);

  const direct = (applicationId) => db.internshipEmploymentRevision.create({ data: {
    applicationId, companyProfileId: first.companyProfile.id, actorRole: 'COMPANY',
    actorUserId: first.id, revision: 1, status: 'HIRED',
  } });
  await assert.rejects(direct(raceApp.id), /23514|InternshipEmploymentRevision_shape_check/);
  await assert.rejects(db.internshipEmploymentRevision.create({ data: {
    applicationId: active.id, companyProfileId: first.companyProfile.id, actorRole: 'COMPANY',
    actorUserId: first.id, revision: 1, status: 'NOT_HIRED',
  } }), { code: 'P2003' });

  async function concurrent(updates) {
    const blocker = new Client({ connectionString: url.href });
    const monitor = new Client({ connectionString: url.href });
    await blocker.connect();
    await monitor.connect();
    let started;
    try {
      await blocker.query('BEGIN');
      await blocker.query('SELECT id FROM "Job" WHERE id = $1 FOR UPDATE', [ownJob.id]);
      started = Promise.all(updates.map(update => update()));
      let blocked = 0;
      for (let i = 0; i < 40 && blocked < 2; i++) {
        const { rows } = await monitor.query("SELECT count(*)::int AS n FROM pg_stat_activity WHERE datname=current_database() AND wait_event_type='Lock' AND query LIKE '%FROM \"Job\"%FOR UPDATE%'");
        blocked = rows[0].n;
        if (blocked < 2) await delay(50);
      }
      assert.equal(blocked, 2);
    } finally {
      await blocker.query('ROLLBACK');
      await blocker.end();
      await monitor.end();
    }
    const results = await started;
    assert.deepEqual(results.map(result => result.http).sort(), [200, 409]);
    return results;
  }
  const initialRace = await concurrent([() => write(raceApp, hired), () => write(raceApp, declined)]);
  assert.equal(initialRace.find(row => row.http === 409).code, 'EMPLOYMENT_ALREADY_RECORDED');
  assert.equal(await db.internshipEmploymentRevision.count({ where: { applicationId: raceApp.id } }), 1);

  const corrections = [
    { expectedRevision: 1, reason: 'Confirmación corregida de la empresa', result: declined },
    { expectedRevision: 1, reason: 'Cargo verificado en expediente', result: { ...hired, position: 'Cargo QA corregido' } },
  ];
  const correctionRace = await concurrent(corrections.map(body => () => edit(body)));
  assert.equal(correctionRace.find(row => row.http === 409).code, 'EMPLOYMENT_REVISION_CONFLICT');
  await edit({ ...corrections[0], reason: '' }, 400);
  const winner = corrections[correctionRace.findIndex(row => row.http === 200)];
  assert.equal((await edit(winner, 200)).data.replayed, true);
  const after = (await read(hiredApp)).data;
  assert.equal(after.outcome.revision, 2);
  assert.deepEqual((await write(hiredApp, hired, 200)).data, { outcome: after.outcome, replayed: true });
  assert.equal(after.history[1].previous.status, 'HIRED');
  assert.equal(after.history[1].reason, winner.reason);
  assert.equal('actorUserId' in after.history[1], false);
  assert.equal((await http(adminPath, admin, { status: 200 })).data.history[1].actorUserId, admin.id);
  assert.equal(await db.activityLog.count({ where: { entityName: 'InternshipEmploymentRevision' } }), 4);
  assert.deepEqual(await db.application.findUnique({ where: { id: hiredApp.id } }), hiredApp);
  assert.equal(await db.applicationEvent.count(), 0);
  assert.equal((await db.internshipPlacement.findUnique({ where: { applicationId: hiredApp.id } })).status, 'COMPLETED');
  assert.equal((await http('/company/applications/' + alternative.id + '/status', other, {
    method: 'PATCH', status: 409, body: { status: 'ACCEPTED' },
  })).code, 'INTERNSHIP_ALREADY_COMMITTED');

  await db.companyProfile.update({ where: { id: first.companyProfile.id }, data: { approvalStatus: 'REJECTED' } });
  await http(path, first, { status: 403 });
  const adminQueue = (await http('/admin/internships', admin, { status: 200 })).data;
  assert.equal(adminQueue.rows.find(row => row.id === active.id).administrativeFollowUp, true);
  process.env.INTERNSHIP_LIFECYCLE_ENABLED = 'false';
  await http(path, other, { status: 404 });
});
