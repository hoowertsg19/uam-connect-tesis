'use strict';

const assert = require('node:assert/strict');
const { once } = require('node:events');
const { test } = require('node:test');
const ExcelJS = require('exceljs');
const { fixtureAccess } = require('./fixtures/accessSession.cjs');

async function seed(db) {
  const makeUser = (alias, role, profile = {}) => db.user.create({
    data: { email: `${alias}@example.invalid`, passwordHash: 'synthetic', role, ...profile },
    include: { companyProfile: true },
  });
  const admin = await makeUser('t09-admin', 'ADMIN');
  const company = (suffix) => makeUser(`t09-empresa-${suffix}`, 'COMPANY', {
    companyProfile: { create: { companyName: `Empresa QA ${suffix}`, contactName: 'QA', nif: `QA-${suffix}`,
      sector: 'Pruebas', phone: '00000000', location: 'Managua', approvalStatus: 'APPROVED' } },
  });
  const first = await company('Norte');
  const other = await company('Norte II');
  const roster = new ExcelJS.Workbook();
  const identity = roster.addWorksheet('Padron');
  identity.addRow(['cif', 'academicStatus', 'fullName', 'email', 'major', 'active', 'graduationYear', 'gender', 'faculty']);
  const enrollments = roster.addWorksheet('Matriculas');
  enrollments.addRow(['cif', 'programCode', 'programName', 'academicStatus']);
  const codes = ['SYN-T09-A', 'Sintético QA/B'];
  const students = [];
  for (let i = 0; i < 8; i++) {
    const cif = `0090000${i}`;
    const student = await makeUser(`t09-estudiante-${i}`, 'STUDENT', {
      verifiedAt: new Date(), emailVerifiedAt: new Date(),
      studentProfile: { create: { cif, firstName: 'Persona', lastName: `Ficticia ${i}`, major: 'Carrera anterior' } },
    });
    students.push({ ...student, cif });
    identity.addRow([cif, 'STUDENT', `Persona Ficticia ${i}`, student.email, 'Carrera anterior', true]);
    if (i !== 4) enrollments.addRow([cif, codes[0], 'Programa de prueba A', 'ACTIVE']);
    if (i === 0 || i === 4) enrollments.addRow([cif, codes[1], 'Programa de prueba B', 'ACTIVE']);
  }
  await require('../src/services/institutionalRosterSource').activateRoster({
    buffer: Buffer.from(await roster.xlsx.writeBuffer()), actorUserId: admin.id,
  });
  const people = new Map((await db.institutionalRecord.findMany({ select: { cif: true, id: true } })).map(({ cif, id }) => [cif, id]));
  async function vacancy(owner, jobType = 'INTERNSHIP', pinnedType = jobType) {
    const terms = { title: 'Oportunidad sintética', description: 'QA', location: 'Managua', schedule: 'QA',
      contactDetails: 'QA', benefitsConditions: 'QA', modality: 'ON_SITE', targetCareers: [], slotsAvailable: 20, applicationLimit: 40 };
    const job = await db.job.create({ data: { ...terms, opportunityType: jobType, companyProfileId: owner.companyProfile.id, status: 'OPEN' } });
    const version = await db.jobVersion.create({ data: { ...terms, opportunityType: pinnedType, jobId: job.id, versionNumber: 1 } });
    await db.job.update({ where: { id: job.id }, data: { currentVersionId: version.id } });
    if (pinnedType === 'INTERNSHIP') await db.internshipClassification.create({ data: { jobVersionId: version.id, kind: 'CURRICULAR' } });
    return { jobId: job.id, jobVersionId: version.id };
  }
  const firstJob = await vacancy(first);
  const otherJob = await vacancy(other);
  const pinnedInternship = await vacancy(first, 'VACANCY', 'INTERNSHIP');
  const pinnedJob = await vacancy(other, 'INTERNSHIP', 'VACANCY');
  const ts = (localFixtureUtc) => new Date(`2025-${localFixtureUtc}Z`);
  const application = (job, student, versioned = true) => db.application.create({
    data: { ...job, ...(versioned ? {} : { jobVersionId: null }), userId: student.id, status: 'ACCEPTED' },
  });
  async function place(job, i, career, status, dates, kind = 'CURRICULAR') {
    const student = students[i];
    const app = await application(job, student);
    const [reservedAt, startedAt, endedAt] = dates.map(ts);
    await db.internshipPlacement.create({ data: { applicationId: app.id, userId: student.id,
      institutionalRecordId: people.get(student.cif), programCode: codes[career], status, kind,
      reservedAt, startedAt, endedAt } });
    return app;
  }
  const corrected = await place(firstJob, 0, 0, 'COMPLETED', ['01-10T12:00:00', '01-11T12:00:00', '01-15T12:00:00']);
  const hired = await place(otherJob, 0, 1, 'COMPLETED', ['02-05T12:00:00', '02-09T12:00:00', '02-15T12:00:00']);
  await place(firstJob, 1, 0, 'ACCEPTED_PENDING_START', ['02-01T05:30:00']);
  await place(firstJob, 2, 0, 'ACTIVE', ['02-01T06:00:00', '02-02T10:00:00']);
  await place(firstJob, 3, 0, 'CANCELLED', ['02-02T12:00:00', '02-03T12:00:00', '02-04T12:00:00'], 'NON_CURRICULAR');
  await place(otherJob, 4, 1, 'COMPLETED', ['02-02T12:00:00', '02-03T12:00:00', '02-04T12:00:00']);
  await application(pinnedInternship, students[5]);
  const dismissed = await application(otherJob, students[6], false);
  await db.internshipPlacement.create({ data: { applicationId: dismissed.id, userId: students[6].id, reconciledAt: ts('03-01T12:00:00') } });
  await application(pinnedJob, students[7]);
  const revision = (app, owner, decidedAt, hiringDate, actor = owner) => db.internshipEmploymentRevision.create({
    data: { applicationId: app.id, companyProfileId: owner.companyProfile.id, actorUserId: actor.id, actorRole: actor.role,
      revision: actor.role === 'ADMIN' ? 2 : 1, decidedAt: ts(decidedAt),
      ...(hiringDate ? { status: 'HIRED', hiredOn: ts(`${hiringDate}T00:00:00`), position: 'Cargo privado QA' } : { status: 'NOT_HIRED' }),
      ...(actor.role === 'ADMIN' ? { reason: 'Detalle privado de corrección QA' } : {}),
    },
  });
  await revision(corrected, first, '01-20T12:00:00', '01-16');
  await revision(corrected, first, '02-01T05:59:00', null, admin);
  await revision(hired, other, '02-20T12:00:00', '02-18');
  return { admin, first, other, students, codes, corrected, hired };
}

async function extractPdf(buffer) {
  const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const loading = getDocument({ data: new Uint8Array(buffer), useSystemFonts: false });
  const pdf = await loading.promise;
  const figures = [];
  let text = '';
  let group = '';
  try {
    for (let n = 1; n <= pdf.numPages; n++) {
      const { items } = await (await pdf.getPage(n)).getTextContent();
      text += items.map((item) => item.str).join(' ') + '\n';
      for (const item of items) {
        const [, , , size, x, y] = item.transform;
        if (x === 42 && Math.abs(size - 11) < .01) group = item.str.replace(/ · Continuación$/, '');
        if (x !== 337 || !/^\d+$/.test(item.str.trim())) continue;
        const metric = items.filter((v) => v.transform[4] >= 52 && v.transform[4] < 337 && Math.abs(v.transform[5] - y) < 1)
          .map((v) => v.str).join('').trim();
        figures.push([group, metric, Number(item.str)]);
      }
    }
    return { figures, text, pages: pdf.numPages };
  } finally {
    await loading.destroy();
  }
}

test('T09 · Reportes institucionales con HTTP y PostgreSQL 18', {
  skip: process.env.RUN_T09_DATABASE_TESTS !== '1',
}, async (t) => {
  const url = new URL(process.env.T09_TEST_DATABASE_URL);
  assert.equal(url.protocol, 'postgresql:');
  assert.equal(url.hostname, '127.0.0.1');
  assert.equal(url.username, 't09_owner');
  assert.match(url.pathname, /^\/uam_t09_[a-f0-9]{8}$/);
  assert.ok(url.port && url.port !== '5432' && !url.search);
  assert.ok(process.env.T09_TEST_ROSTER_DIR);
  Object.assign(process.env, require('../scripts/test-privacy-env.cjs'), {
    NODE_ENV: 'test', DATABASE_URL: url.href, JWT_SECRET: 't09-synthetic-only-signing-key',
    INSTITUTIONAL_ROSTER_DIR: process.env.T09_TEST_ROSTER_DIR, MAIL_MODE: 'disabled',
    INTERNSHIP_LIFECYCLE_ENABLED: 'true', INTERNSHIP_EMPLOYMENT_ENABLED: 'true',
    INSTITUTIONAL_INTERNSHIP_REPORTS_ENABLED: 'true', ACADEMIC_GRADES_ENABLED: 'false',
  });
  const db = require('../src/config/prisma');
  t.after(() => db.$disconnect());
  const [target] = await db.$queryRaw`SELECT current_database() AS db, rolsuper, current_setting('server_version_num') AS version FROM pg_roles WHERE rolname = current_user`;
  assert.equal(target.db, url.pathname.slice(1));
  assert.equal(target.rolsuper, false);
  assert.match(target.version, /^18\d{4}$/);
  assert.equal(await db.user.count(), 0, 'La base desechable debe estar vacía.');
  const { admin, first, other, students, codes, corrected, hired } = await seed(db);
  const server = require('../src/index').listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(async () => { server.closeAllConnections(); await new Promise((resolve) => server.close(resolve)); });
  const root = `http://127.0.0.1:${server.address().port}/api`;
  const http = async (path, actor = admin, options = {}) => fetch(root + path, {
    headers: actor ? { Authorization: 'Bearer ' + await fixtureAccess(db, actor, { options }) } : {},
  });
  const json = async (path, status = 200, actor, options) => {
    const response = await http(path, actor, options);
    const body = await response.json();
    assert.equal(response.status, status, body.message);
    assert.match(response.headers.get('cache-control'), /private, no-store/);
    return body.data;
  };
  const params = (filters) => new URLSearchParams({ section: 'internships', ...filters });
  const report = (filters, actor) => json('/admin/reports?' + params(filters), 200, actor);
  async function exportFile(format, filters) {
    const response = await http('/admin/reports/export?' + params({ format, ...filters }));
    assert.equal(response.status, 200);
    assert.match(response.headers.get('content-disposition'), /reporte_pasantias_uam/);
    assert.match(response.headers.get('cache-control'), /private, no-store/);
    return Buffer.from(await response.arrayBuffer());
  }
  const all = await report();
  const january = { startDate: '2025-01-01', endDate: '2025-01-31' };
  const winter = { companyProfileId: first.companyProfile.id, startDate: '2025-01-01', endDate: '2025-02-28' };
  const sameExports = await report(winter);

  await t.test('aceptada sin inicio', () => assert.equal(all.totals.current.pendingStart, 1));
  await t.test('pasantía activa', () => assert.equal(all.totals.current.active, 1));
  await t.test('inicios y finalizaciones son eventos diferentes', () => {
    assert.equal(all.totals.period.started, 5);
    assert.equal(all.totals.period.completed, 3);
  });
  await t.test('cancelación con inicio cuenta en ambos eventos, sin sumar finalización', async () => {
    const { totals: { period } } = await report({ status: 'CANCELLED' });
    assert.deepEqual([period.started, period.completed, period.cancelled], [1, 0, 1]);
  });
  await t.test('contratado por fecha civil de contratación', async () => {
    const { totals } = await report({ startDate: '2025-02-18', endDate: '2025-02-18' });
    assert.equal(totals.period.hired, 1);
    assert.equal(totals.current.hired, 1);
  });
  await t.test('no contratado por fecha de decisión', async () => {
    const { totals } = await report({ startDate: '2025-01-31', endDate: '2025-01-31' });
    assert.equal(totals.period.notHired, 1);
    assert.equal(totals.current.notHired, 1);
  });
  await t.test('finalizada sin resultado', async () => {
    const { totals } = await report({ outcome: 'PENDING' });
    assert.equal(totals.period.completed, 1);
    assert.equal(totals.current.pendingOutcome, 1);
  });
  await t.test('doble carrera cuenta dos matrículas y una persona', async () => {
    const { totals, breakdown } = await report({ status: 'COMPLETED' });
    assert.deepEqual([totals.period.commitments, totals.period.people, totals.period.enrollments], [3, 2, 3]);
    assert.equal(breakdown.byCareer.reduce((sum, row) => sum + row.period.people, 0), 3);
  });
  await t.test('una persona con pasantías en períodos diferentes', () => {
    assert.deepEqual(all.breakdown.byMonth.map(({ key, period }) => [key, period.commitments]), [['2025-01', 2], ['2025-02', 4]]);
    assert.equal(all.totals.period.commitments, 6);
    assert.equal(all.totals.period.people, 5);
    assert.equal(all.totals.period.enrollments, 6);
  });
  await t.test('razones sociales similares conservan identificadores distintos', () => {
    assert.deepEqual(new Set(all.breakdown.byCompany.map((row) => row.key)), new Set([first.companyProfile.id, other.companyProfile.id]));
    assert.equal(all.totals.period.companies, 2);
  });
  await t.test('filtro por empresa estable', () => {
    assert.equal(sameExports.totals.period.commitments, 4);
    assert.equal(sameExports.breakdown.byCompany[0].key, first.companyProfile.id);
  });
  await t.test('filtro por código exacto incluido el formato admitido por T03', async () => {
    const { totals, breakdown } = await report({ programCode: codes[1] });
    assert.equal(totals.period.commitments, 2);
    assert.equal(breakdown.byCareer[0].key, codes[1]);
  });
  await t.test('rango inclusivo y frontera UTC/Managua', async () => {
    const historic = await report(january);
    assert.equal(historic.totals.period.accepted, 2);
    assert.equal(historic.totals.period.hired, 0);
    assert.deepEqual(historic.totals.current, all.totals.current);
    const single = await report({ startDate: '2025-02-01', endDate: '2025-02-01' });
    assert.equal(single.totals.period.accepted, 1);
    assert.equal(single.totals.period.notHired, 0);
  });
  await t.test('filtros combinados por empresa, carrera, período, estado, resultado y tipo', async () => {
    const { totals } = await report({ ...winter, programCode: codes[0], status: 'COMPLETED', kind: 'CURRICULAR', outcome: 'NOT_HIRED' });
    assert.equal(totals.period.commitments, 1);
    assert.equal(totals.period.notHired, 1);
    assert.equal(totals.current.notHired, 1);
    assert.equal((await report({ kind: 'NON_CURRICULAR' })).totals.period.cancelled, 1);
  });
  await t.test('última revisión excluye contratación sustituida', () => {
    assert.equal(all.totals.period.hired, 1);
    assert.equal(all.totals.period.notHired, 1);
    assert.equal(sameExports.totals.period.hired, 0);
  });
  await t.test('históricas sin conciliar respetan versión fijada y exclusión T07', async () => {
    const { totals, breakdown } = await report({ status: 'HISTORICAL' });
    assert.equal(totals.current.historical, 1);
    assert.equal(totals.current.enrollments, 0);
    assert.equal(totals.current.people, 0);
    assert.equal(totals.period.accepted, 0);
    assert.deepEqual(breakdown.byCareer.map(({ key, label }) => [key, label]), [[null, 'Sin conciliación académica']]);
  });
  await t.test('cero para identificador válido sin coincidencias', async () => {
    const { totals, breakdown } = await report({ companyProfileId: 'sintetica-desconocida' });
    assert.ok(Object.values(totals.period).every((value) => value === 0));
    assert.ok(Object.values(totals.current).every((value) => value === 0));
    assert.deepEqual(breakdown, { byCareer: [], byCompany: [], byMonth: [] });
  });
  await t.test('período vacío con estado presente preservado', async () => {
    const { totals, breakdown } = await report({ startDate: '2030-01-01' });
    assert.deepEqual(breakdown.byMonth, []);
    assert.equal(totals.period.commitments, 0);
    assert.equal(totals.current.commitments, 6);
  });
  await t.test('rango invertido, fechas inválidas, repetición y filtros sensibles se rechazan', async () => {
    for (const query of ['startDate=2025-02-01&endDate=2025-01-01', 'endDate=2025-02-29', 'status=INVALID', 'startDate=0000-01-01', 'startDate=2025-01-01&startDate=2025-01-02', 'cif=fixture']) {
      await json('/admin/reports?section=internships&' + query, 400);
      await json('/admin/reports/export?section=internships&format=xlsx&' + query, 400);
    }
  });
  await t.test('autorización de JSON, disponibilidad y exportaciones', async () => {
    for (const path of ['/admin/reports?' + params(), '/admin/reports/internships/availability', '/admin/reports/export?' + params({ format: 'pdf' })]) {
      await json(path, 403, first);
      await json(path, 403, students[0]);
      await json(path, 401, null);
    }
  });
  await t.test('sesión revocada y token vencido', async () => {
    await json('/admin/reports?' + params(), 401, { ...admin, authVersion: admin.authVersion + 1 });
    await json('/admin/reports/export?' + params({ format: 'xlsx' }), 401, admin, { expiresIn: -1 });
  });

  function expectedCounts(report) {
    const figures = [];
    const append = (group, object, scope) => {
      for (const { key, label } of report.metrics[scope]) figures.push([group, label, object[key]]);
    };
    append('Eventos del período', report.totals.period, 'period');
    append('Estado actual', report.totals.current, 'current');
    for (const [list, name] of [['byCareer', 'Carrera'], ['byCompany', 'Empresa'], ['byMonth', 'Mes']]) {
      report.breakdown[list].forEach((entry, i) => {
        const group = `${name} ${list === 'byMonth' ? entry.key : i + 1}`;
        append(group + ' · Período', entry.period, 'period');
        if (entry.current) append(group + ' · Actual', entry.current, 'current');
      });
    }
    return figures;
  }
  const privateValues = /0090000\d|example\.invalid|Cargo privado QA|Detalle privado de corrección QA|Persona Ficticia/;
  await t.test('XLSX conserva todos los valores de JSON y solo contiene datos agregados', async () => {
    const book = new ExcelJS.Workbook();
    await book.xlsx.load(await exportFile('xlsx', winter));
    const sheet = book.getWorksheet('Pasantías y contratación');
    const rows = [];
    sheet.eachRow((row, index) => { if (index > 7) rows.push(row.values.slice(1)); });
    assert.deepEqual(rows.filter((row) => typeof row[2] === 'number'), expectedCounts(sameExports));
    assert.ok(rows.some((row) => row[0] === 'Filtros' && row[2] === winter.startDate));
    assert.ok(rows.some((row) => row[2] === sameExports.notes.people));
    assert.ok(rows.some((row) => row[0] === 'Contexto' && row[1] === 'Generado en'));
    assert.doesNotMatch(JSON.stringify(rows), privateValues);
  });
  await t.test('PDF paginado conserva todos los valores de JSON y solo contiene datos agregados', async () => {
    const { pages, figures, text } = await extractPdf(await exportFile('pdf', winter));
    assert.ok(pages > 1);
    assert.match(text, /Pasantías y contratación/);
    assert.match(text, /2025-01-01/);
    assert.match(text, /America\/Managua/);
    assert.match(text, /Definiciones/);
    assert.doesNotMatch(text, privateValues);
    assert.deepEqual(figures, expectedCounts(sameExports));
    assert.doesNotMatch(JSON.stringify(all), privateValues);
  });
  await t.test('seis grupos operativos anteriores, formatos y disponibilidad independiente', async () => {
    process.env.INSTITUTIONAL_INTERNSHIP_REPORTS_ENABLED = 'false';
    assert.equal((await json('/admin/reports/internships/availability')).enabled, false);
    await json('/admin/reports?' + params(), 404);
    await json('/admin/reports/export?' + params(), 404);
    const legacy = await json('/admin/reports');
    for (const field of ['publishedOpportunities', 'applications', 'opportunitiesByCareer', 'companyActivity', 'selectedParticipants', 'responseTimes']) assert.ok(field in legacy);
    assert.equal('section' in legacy, false);
    assert.ok((await http('/admin/reports/jobs')).ok);
    process.env.INSTITUTIONAL_INTERNSHIP_REPORTS_ENABLED = 'true';
    process.env.INTERNSHIP_EMPLOYMENT_ENABLED = 'false';
    assert.equal((await json('/admin/reports/internships/availability')).enabled, false);
    process.env.INTERNSHIP_EMPLOYMENT_ENABLED = 'true';
    assert.equal((await json('/admin/reports/internships/availability')).enabled, true);
  });
  await t.test('contratos T07 y T08 conservan revisión y aislamiento empresarial', async () => {
    const own = await json('/company/internships/' + corrected.id, 200, first);
    assert.equal(own.outcome.revision, 2);
    assert.equal(own.outcome.status, 'NOT_HIRED');
    assert.equal(own.history.length, 2);
    await json('/company/internships/' + hired.id, 404, first);
    const row = await json('/admin/internships/' + corrected.id);
    assert.equal(row.commitment.status, 'COMPLETED');
    const ownParticipant = await json('/participants/applications/' + corrected.id + '/internship', 200, students[0]);
    assert.equal(ownParticipant.commitment.status, 'COMPLETED');
    await json('/participants/applications/' + corrected.id + '/internship', 404, students[1]);
    assert.equal(await db.internshipEmploymentRevision.count(), 3);
  });
  await t.test('cadena previa íntegra de 30 migraciones', async () => {
    const [count] = await db.$queryRaw`SELECT COUNT(*)::int AS total,
      COUNT(*) FILTER (WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL)::int AS applied
      FROM "_prisma_migrations"`;
    assert.equal(count.total, count.applied);
    assert.ok(count.applied >= 30);
  });
});
