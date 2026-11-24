'use strict';

const assert = require('node:assert/strict');
const { randomBytes, randomUUID, randomInt } = require('node:crypto');
const { once } = require('node:events');
const { setTimeout: delay } = require('node:timers/promises');
const test = require('node:test');
const { fixtureAccess } = require('./fixtures/accessSession.cjs');
const { transition } = require('../src/services/companyOperations');

const key = () => randomBytes(16).toString('hex');
const command = (target, revision, reason = 'Motivo sintético de la decisión') => ({ target, revision, reason, requestKey: key() });

test('T17 normaliza motivos y valida revisión, acción e idempotencia', () => {
  assert.equal(transition.parse(command('SUSPENDED', 0, '  Revisión sintética  ')).reason, 'Revisión sintética');
  for (const body of [command('APPROVED', 0), command('ENABLED', -1), command('SUSPENDED', 1, '    '),
    command('SUSPENDED', 1, '<b>Motivo</b>'), { ...command('ENABLED', 1), requestKey: 'bad' },
    { ...command('ENABLED', 1), approvalStatus: 'APPROVED' }]) {
    assert.equal(transition.safeParse(body).success, false);
  }
});

test('T17 HTTP y PostgreSQL 18 desechable', { skip: !process.env.T17_DATABASE_URL, timeout: 60000 }, async (t) => {
  const target = new URL(process.env.T17_DATABASE_URL);
  assert.equal(target.protocol, 'postgresql:');
  assert.equal(target.hostname, '127.0.0.1');
  assert.equal(target.username, 't17_owner');
  assert.ok(target.port && target.port !== '5432');
  assert.match(target.pathname, /^\/uam_t17_[a-f0-9]{8}$/);
  const fs = require('node:fs');
  const roster = fs.mkdtempSync(require('node:path').join(require('node:os').tmpdir(), 't17-roster-'));
  t.after(() => fs.rmSync(roster, { force: true, recursive: true }));
  Object.assign(process.env, require('../scripts/test-privacy-env.cjs'), {
    INSTITUTIONAL_ROSTER_DIR: roster,
    NODE_ENV: 'test', DATABASE_URL: target.href,
    DOTENV_CONFIG_PATH: require('node:path').join(__dirname, 'no-real-env'),
    JWT_SECRET: 't17-fixture-signing-key-only', MAIL_MODE: 'disabled', PUSH_ENABLED: 'false',
    AI_EXTERNAL_ENABLED: 'false', INTERNSHIP_LIFECYCLE_ENABLED: 'true', INTERNSHIP_EMPLOYMENT_ENABLED: 'true',
    INSTITUTIONAL_INTERNSHIP_REPORTS_ENABLED: 'true',
  });
  const db = require('../src/config/prisma');
  t.after(() => db.$disconnect());
  const [check] = await db.$queryRaw`SELECT current_database() AS db, inet_server_port() AS port,
    current_setting('server_version_num')::int AS version,
    (SELECT count(*)::int FROM "_prisma_migrations" WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL) AS migrations,
    (SELECT rolsuper FROM pg_roles WHERE rolname = current_user) AS superuser`;
  assert.deepEqual([check.db, check.port, Math.floor(check.version / 10000), check.superuser],
    [target.pathname.slice(1), Number(target.port), 18, false]);
  assert.ok(check.migrations >= 35);

  const account = (role, other = {}) => db.user.create({ data: {
    email: 't17-' + randomUUID() + '@example.invalid', passwordHash: 'fixture', approvalStatus: 'APPROVED', role, ...other,
  }, include: { companyProfile: true, studentProfile: true } });
  const company = (name, approvalStatus = 'APPROVED') => account('COMPANY', {
    companyProfile: { create: { companyName: name, contactName: 'Contacto QA', nif: 'J' + randomInt(1000000000000, 9999999999999),
      phone: '88887777', sector: 'Enseñanza', location: 'Managua', officeAddress: 'Oficina sintética', approvalStatus } },
  });
  const staff = (isActive) => account('ADMIN', { adminProfile: { create: { firstName: 'Personal', lastName: 'QA', isActive } } });
  const participant = () => account('STUDENT', {
    verifiedAt: new Date(), emailVerifiedAt: new Date(), studentProfile: { create: {
      firstName: 'Participante', lastName: 'QA', major: 'Ingeniería', cif: String(randomInt(10000000, 99999999)),
      registrationReviewedAt: new Date(),
    } },
  });
  const owner = await company('T17 Empresa ' + randomUUID());
  const other = await company('T17 Empresa ajena');
  const pending = await company('T17 Pendiente', 'PENDING');
  const rejected = await company('T17 Rechazada', 'REJECTED');
  const admin = await staff(true);
  const reviewer = await staff(true);
  const inactive = await staff(false);
  const student = await participant();
  const workbook = new (require('exceljs').Workbook)();
  workbook.addWorksheet('Padron').addRows([
    ['cif', 'academicStatus', 'fullName', 'email', 'major', 'active', 'graduationYear', 'gender', 'faculty'],
    [student.studentProfile.cif, 'STUDENT', 'Participante QA', student.email, 'Ingeniería', true],
  ]);
  await require('../src/services/institutionalRosterSource').activateRoster({
    buffer: Buffer.from(await workbook.xlsx.writeBuffer()), actorUserId: admin.id,
  });

  const companyId = owner.companyProfile.id;
  const createJob = async (status, title) => {
    const copy = { title, description: 'Oportunidad sintética para pruebas de aprobación institucional.',
      requirements: 'Requisitos sintéticos', opportunityType: 'INTERNSHIP', sector: 'Enseñanza', targetCareers: ['Ingeniería'],
      slotsAvailable: 20, applicationLimit: 40, schedule: 'Lunes por la mañana',
      contactDetails: 'qa@example.invalid', benefitsConditions: 'Aprendizaje supervisado', modality: 'REMOTE' };
    const job = await db.job.create({ data: { ...copy, status, companyProfileId: companyId, publishedAt: new Date() } });
    const version = await db.jobVersion.create({ data: { ...copy, jobId: job.id, versionNumber: 1, approvedByUserId: admin.id } });
    return { row: await db.job.update({ where: { id: job.id }, data: { currentVersionId: version.id } }), version };
  };
  const { row: job, version } = await createJob('OPEN', 'Pasantía T17 ' + randomUUID());
  const { row: paused } = await createJob('PAUSED', 'Pasantía en pausa');
  const app = await db.application.create({ data: { userId: student.id, jobId: job.id, jobVersionId: version.id, status: 'REVIEWING' } });
  const program = await db.academicProgram.create({ data: { code: 'QA-T17-' + randomUUID() } });
  const placements = [];
  for (const status of ['ACCEPTED_PENDING_START', 'ACTIVE', 'COMPLETED', 'CANCELLED']) {
    const intern = await participant();
    const application = await db.application.create({ data: { userId: intern.id, jobId: job.id, jobVersionId: version.id, status: 'ACCEPTED' } });
    const identity = await db.institutionalRecord.create({ data: { cif: intern.studentProfile?.cif || String(randomInt(10000000, 99999999)), academicStatus: 'STUDENT', sourceBatch: 'QA-T17' } });
    await db.academicEnrollment.create({ data: { institutionalRecordId: identity.id, programCode: program.code } });
    const placement = await db.internshipPlacement.create({ data: {
      applicationId: application.id, userId: intern.id, kind: 'CURRICULAR', status,
      institutionalRecordId: identity.id, programCode: program.code, reservedAt: new Date('2026-01-01Z'),
      ...(status !== 'ACCEPTED_PENDING_START' && status !== 'CANCELLED' && { startedAt: new Date('2026-01-02Z') }),
      ...(['COMPLETED', 'CANCELLED'].includes(status) && { endedAt: new Date('2026-01-03Z') }),
    } });
    placements.push(placement);
  }
  const completed = placements.find((item) => item.status === 'COMPLETED');
  const employment = await db.internshipEmploymentRevision.create({ data: {
    applicationId: completed.applicationId, revision: 1, companyProfileId: companyId,
    actorUserId: owner.id, actorRole: 'COMPANY', status: 'NOT_HIRED',
  } });
  await db.savedJob.create({ data: { userId: student.id, jobId: job.id } });

  const server = require('../src/index').listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => { server.closeAllConnections(); return new Promise((resolve) => server.close(resolve)); });
  const base = 'http://127.0.0.1:' + server.address().port + '/api';
  const token = (user) => fixtureAccess(db, user);
  const existingToken = await token(owner);

  async function http(path, user, method = 'GET', body, expected = 200, headers = {}) {
    const response = await fetch(base + path, { method, headers: {
      ...(user && { Authorization: 'Bearer ' + (typeof user === 'string' ? user : await token(user)) }),
      ...(body && { 'Content-Type': 'application/json' }), ...headers,
    }, body: body ? JSON.stringify(body) : undefined });
    const data = await response.json();
    if (expected) assert.equal(response.status, expected, path + ' ' + JSON.stringify(data));
    return { ...data, status: response.status, headers: response.headers };
  }
  const adminPath = (id = companyId) => '/admin/workspace/companies/' + id + '/operation-status';
  const change = (actor, body, expected, id) => http(adminPath(id), actor, 'PATCH', body, expected);
  const accept = (path = '/company/applications/', expected = 403) => http(path + app.id + '/status', existingToken, 'PATCH', { status: 'ACCEPTED' }, expected);
  const report = async () => (await http('/admin/reports?section=internships&companyProfileId=' + companyId, admin)).data.totals;
  async function waiting(fragment) {
    for (let tries = 0; tries < 60; tries++) {
      const [row] = await db.$queryRaw`SELECT count(*)::int AS n FROM pg_stat_activity
        WHERE datname = current_database() AND pid <> pg_backend_pid() AND wait_event_type = 'Lock' AND query LIKE ${fragment}`;
      if (row.n) return;
      await delay(25);
    }
    assert.fail('No se observó la operación en espera');
  }
  const initialReport = await report();
  const identity = (await http('/company/profile/identity-changes', owner, 'POST', {
    requestKey: key(), revision: 0, proposed: { contactName: 'Contacto propuesto QA' }, reason: 'Expediente sintético',
  }, 201)).data;

  await t.test('permisos, estados institucionales y validación', async () => {
    await change(admin, command('SUSPENDED', 0, ' '), 400);
    await change(admin, command('SUSPENDED', 0), 404, randomUUID());
    await change(admin, command('SUSPENDED', 0), 409, pending.companyProfile.id);
    await change(admin, command('ENABLED', 0), 409, rejected.companyProfile.id);
    await change(inactive, command('SUSPENDED', 0), 403);
    await change(owner, command('SUSPENDED', 0), 403);
    const massAssignment = await http('/company/profile', owner, 'PATCH', { operationStatus: 'SUSPENDED' }, 403, { 'X-Company-Profile-Revision': '0' });
    assert.equal(massAssignment.code, 'COMPANY_PROFILE_PROTECTED_FIELDS');
    await change(null, command('SUSPENDED', 0), 401);
    const revoked = await token(reviewer);
    await db.user.update({ where: { id: reviewer.id }, data: { authVersion: { increment: 1 } } });
    assert.equal((await change(revoked, command('SUSPENDED', 0), 401)).code, 'SESSION_REVOKED');
    assert.equal((await http(adminPath(), admin)).data.impact.activeInternships, 1);
    assert.equal((await http('/participants/jobs/' + job.id, student)).data.capacity.isAcceptingApplications, true);
  });

  await t.test('suspensión concurrente, idempotencia y bloqueo de sesión vigente', async (scope) => {
    const smtp = scope.mock.method(require('../src/utils/mailer'), 'getMailer', () => { throw new Error('SMTP fixture unavailable'); });
    const body = command('SUSPENDED', 0, 'Motivo confidencial QA');
    const alternative = command('SUSPENDED', 0);
    const outcomes = await Promise.all([change(admin, body, null), change(admin, alternative, null)]);
    assert.deepEqual(outcomes.map((item) => item.status).sort(), [200, 409]);
    const winner = outcomes.find((item) => item.status === 200);
    const replay = await change(admin, winner === outcomes[0] ? body : alternative, 200);
    assert.equal(replay.data.replayed, true);
    assert.equal(replay.data.eventId, winner.data.eventId);
    assert.equal(smtp.mock.callCount(), 0);
    assert.equal((await http('/company/operation-status', existingToken)).data.canOperate, false);
    assert.equal((await http('/company/profile', existingToken)).data.approvalStatus, 'APPROVED');
    const failures = [
      ['/company/profile', 'PATCH', { website: 'https://example.invalid' }],
      ['/company/profile/identity-changes', 'POST', { proposed: { contactName: 'Otro' } }],
      ['/company/jobs', 'POST', {}], ['/company/jobs/drafts', 'POST', {}],
      ['/company/jobs/' + job.id + '/revise', 'POST', {}],
      ['/company/jobs/' + job.id + '/status', 'PATCH', { status: 'OPEN' }],
      ['/vacancies', 'POST', {}], ['/jobs/' + job.id + '/status', 'PUT', { status: 'OPEN' }],
      ['/company/internships/' + completed.applicationId + '/employment', 'PUT', { status: 'NOT_HIRED' }],
      ['/company/applications/' + placements[0].applicationId + '/internship/cancellation-request', 'POST', { reason: 'QA' }],
    ];
    for (const [path, method, payload] of failures) assert.equal((await http(path, existingToken, method, payload, 403)).code, 'COMPANY_SUSPENDED');
    assert.equal((await accept()).code, 'COMPANY_SUSPENDED');
    assert.equal((await accept('/applications/')).code, 'COMPANY_SUSPENDED');
    await http('/company/jobs', other);
    await http('/auth/me', existingToken);
    const inbox = (await http('/notifications', existingToken)).data;
    assert.match(JSON.stringify(inbox), /suspendida administrativamente/);
    assert.doesNotMatch(JSON.stringify(inbox), /Motivo confidencial QA|Motivo sintético de la decisión/);
  });

  await t.test('catálogo, enlace directo, historial y pasantías permanecen coherentes', async () => {
    for (const path of ['/participants/jobs', '/participants/jobs/recommended', '/participants/jobs/catalog', '/vacancies']) {
      const response = await http(path, student);
      const opportunities = response.data?.jobs ?? response.data ?? response;
      assert.doesNotMatch(JSON.stringify(opportunities), new RegExp(job.id));
    }
    await http('/participants/jobs/' + job.id, student, 'GET', undefined, 404);
    await http('/participants/companies/' + companyId, student, 'GET', undefined, 404);
    const saved = (await http('/participants/jobs/catalog?view=saved', student)).data.jobs.find((candidate) => candidate.id === job.id);
    assert.equal(saved.capacity.isAcceptingApplications, false);
    assert.equal(saved.unavailable, true);
    const savedLegacy = (await http('/participants/jobs/saved', student)).data.find((bookmark) => bookmark.jobId === job.id);
    assert.equal(savedLegacy.listingAvailable, false);
    const rejectedApply = await http('/participants/jobs/' + job.id + '/apply', student, 'POST',
      { idempotencyId: randomUUID(), jobVersionId: version.id, cvDocumentId: randomUUID() }, 409);
    assert.equal(rejectedApply.code, 'JOB_NOT_OPEN');
    assert.deepEqual(await db.application.findUnique({ where: { id: app.id } }), app);
    for (const record of placements) {
      assert.deepEqual(await db.internshipPlacement.findUnique({ where: { applicationId: record.applicationId } }), record);
    }
    assert.deepEqual(await db.internshipEmploymentRevision.findUnique({ where: { applicationId_revision: { applicationId: completed.applicationId, revision: 1 } } }), employment);
    assert.deepEqual(await report(), initialReport);
    assert.deepEqual(await db.jobVersion.findUnique({ where: { id: version.id } }), version);
    assert.deepEqual(await db.job.findUnique({ where: { id: job.id } }), { ...job, reactivationReviewRequired: true });
    const history = (await http('/participants/applications', student)).data;
    assert.match(JSON.stringify(history), new RegExp(app.id));
    assert.equal((await http('/company/profile/identity-changes/' + identity.id, owner)).data.status, 'PENDING');
    const active = placements.find((placement) => placement.status === 'ACTIVE');
    const queue = (await http('/admin/internships', admin)).data.rows;
    assert.equal(queue.find((item) => item.id === active.applicationId)?.administrativeFollowUp, true);
    await http('/admin/internships/' + active.applicationId, admin);
  });

  await t.test('reactivación concurrente con reapertura mantiene la revisión requerida y no resuelve T16', async () => {
    const body = command('ENABLED', 1);
    let release;
    const barrier = new Promise((resolve) => { release = resolve; });
    let locked;
    const acquired = new Promise((resolve) => { locked = resolve; });
    const locker = db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "CompanyProfile" WHERE id = ${companyId} FOR UPDATE`;
      locked();
      await barrier;
    });
    await acquired;
    const reactivation = change(admin, body, null);
    const reopen = (expected) => http('/company/jobs/' + paused.id + '/status', existingToken, 'PATCH', { status: 'OPEN' }, expected);
    try {
      await waiting('%"CompanyProfile"%FOR UPDATE%');
      assert.equal((await reopen(403)).code, 'COMPANY_SUSPENDED');
    } finally {
      release();
      await locker;
    }
    const result = await reactivation;
    assert.equal(result.status, 200);
    assert.equal(result.data.canOperate, true);
    assert.equal((await reopen(409)).code, 'REQUIRES_ADMIN_APPROVAL');
    const retained = await db.job.findUniqueOrThrow({ where: { id: paused.id } });
    assert.equal(retained.status, 'PAUSED');
    assert.equal(retained.currentVersionId, paused.currentVersionId);
    assert.equal(retained.reactivationReviewRequired, true);
    assert.equal((await change(admin, body, 200)).data.replayed, true);
    assert.equal((await change(admin, command('SUSPENDED', 1), 409)).code, 'COMPANY_OPERATION_CONFLICT');
    const dossier = await http(adminPath(), admin);
    assert.deepEqual(dossier.data.history.map((item) => item.toStatus), ['ENABLED', 'SUSPENDED']);
    assert.equal(dossier.data.impact.vacanciesRequiringReview, 2);
    assert.equal(dossier.headers.get('cache-control'), 'private, no-store');
    assert.equal((await http('/company/profile/identity-changes/' + identity.id, owner)).data.status, 'PENDING');
    await http('/participants/jobs/' + job.id, student, 'GET', undefined, 404);
    const ordinary = await http('/company/profile', owner, 'PATCH', { website: 'https://t17.example.invalid' }, 200, { 'X-Company-Profile-Revision': '0' });
    assert.equal(ordinary.data.website, 'https://t17.example.invalid');
    assert.equal(ordinary.data.sector, owner.companyProfile.sector);

    await http('/company/jobs/' + job.id + '/status', owner, 'PATCH', { status: 'PAUSED' });
    await http('/company/jobs/' + job.id + '/submit', owner, 'POST', {}, 200);
    const event = await db.jobEvent.findFirst({ where: { jobId: job.id, eventType: 'EV_JOB_02' }, orderBy: { createdAt: 'desc' } });
    await http('/admin/jobs/' + job.id + '/status', admin, 'PATCH', { status: 'OPEN', reviewRequestEventId: event.id });
    const visible = (await http('/participants/jobs/' + job.id, student)).data;
    assert.notEqual(visible.currentVersionId, version.id);
    assert.equal(visible.capacity.isAcceptingApplications, true);
    assert.deepEqual(await db.jobVersion.findUnique({ where: { id: version.id } }), version);
    for (const actionType of ['Empresa suspendida', 'Empresa reactivada']) {
      assert.equal(await db.activityLog.count({ where: { userId: admin.id, actionType } }), 1);
    }
    const records = await db.notification.findMany({ where: { userId: owner.id, type: 'COMPANY_OPERATION_STATUS' } });
    assert.deepEqual(records.map((item) => item.channel), ['IN_APP', 'IN_APP']);
  });

  await t.test('una aceptación iniciada con sesión vigente queda detrás de una suspensión en curso', async () => {
    let unblock;
    const barrier = new Promise((resolve) => { unblock = resolve; });
    let ready;
    const acquired = new Promise((resolve) => { ready = resolve; });
    const locker = db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "CompanyProfile" WHERE id = ${companyId} FOR UPDATE`;
      ready();
      await barrier;
    });
    await acquired;
    const suspension = change(admin, command('SUSPENDED', 2), null);

    let acceptance;
    try {
      await waiting('%"CompanyProfile"%FOR UPDATE%');
      acceptance = accept('/company/applications/', null);
      await waiting('%"CompanyProfile"%FOR SHARE%');
    } finally {
      unblock();
      await locker;
    }
    assert.equal((await suspension).status, 200);
    const result = await acceptance;
    assert.equal(result.status, 403);
    assert.equal(result.code, 'COMPANY_SUSPENDED');
    assert.equal(await db.internshipPlacement.count({ where: { applicationId: app.id } }), 0);
    assert.equal((await db.application.findUnique({ where: { id: app.id } })).status, 'REVIEWING');
  });

  await t.test('identidad y habilitación se resuelven por separado incluso con decisiones opuestas concurrentes', async () => {
    const identityPath = '/admin/workspace/companies/identity-changes/' + identity.id + '/decision';
    await http(identityPath, admin, 'POST', { decision: 'APPROVED', reason: 'Revisión de identidad QA' });
    assert.equal((await http('/company/operation-status', owner)).data.canOperate, false);
    assert.equal((await http('/company/profile', owner)).data.contactName, 'Contacto propuesto QA');
    const outcomes = await Promise.all([change(admin, command('ENABLED', 3), null), change(admin, command('SUSPENDED', 3), null)]);
    assert.deepEqual(outcomes.map((item) => item.status), [200, 409]);
    assert.equal((await http('/company/operation-status', owner)).data.operationRevision, 4);
    await http('/participants/jobs/' + job.id, student, 'GET', undefined, 404);
  });
});
