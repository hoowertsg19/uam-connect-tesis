'use strict';

const assert = require('node:assert/strict');
const { randomBytes } = require('node:crypto');
const { once } = require('node:events');
const { test } = require('node:test');
const ExcelJS = require('exceljs');
const { fixtureAccess } = require('./fixtures/accessSession.cjs');
const { configuration } = require('../src/services/personalProfile');
const { countries, departments } = require('../src/data/personalProfileCatalog');

const secret = () => randomBytes(32).toString('base64');
const identityNumber = '0001-QA-T10-NUM';
const passportNumber = '000-PASSPORT-T10';
const sensitiveContent = /0001-QA-T10-NUM|000-PASSPORT-T10|Etnia QA sintética|Dato QA ficticio/;
const privateKeys = /"personalInformation"|"identityNumber"|"passportNumber"|"ethnicity"|"disability"|"maritalStatus"/;

test('T10 · catálogo oficial completo y configuración segura', () => {
  assert.equal(countries.length, 249);
  assert.equal(new Set(countries.map(row => row.code)).size, countries.length);
  assert.equal(departments.length, 17);
  const locations = departments.flatMap(department => department.municipalities.map(municipality => [department.code, municipality.code]));
  assert.equal(locations.length, 153);
  assert.equal(new Set(locations.map(([, code]) => code)).size, 153);
  assert.ok(locations.every(([department, municipality]) => municipality.startsWith(department)));
  const key = secret();
  assert.equal(configuration({ PRIVATE_PERSONAL_PROFILE_KEY: key }), null);
  assert.equal(configuration({ PRIVATE_PERSONAL_PROFILE_ENABLED: 'true', PRIVATE_PERSONAL_PROFILE_KEY: 'invalid' }), null);
  assert.equal(configuration({ PRIVATE_PERSONAL_PROFILE_ENABLED: 'true', PRIVATE_PERSONAL_PROFILE_KEY: key, JWT_SECRET: key }), null);
  assert.equal(configuration({ PRIVATE_PERSONAL_PROFILE_ENABLED: 'true', PRIVATE_PERSONAL_PROFILE_KEY: key }).key.length, 32);
});

test('T10 · integración HTTP con PostgreSQL 18 y datos sintéticos', {
  skip: process.env.RUN_T10_DATABASE_TESTS !== '1',
}, async (t) => {
  const url = new URL(process.env.T10_TEST_DATABASE_URL);
  assert.equal(url.protocol, 'postgresql:');
  assert.equal(url.hostname, '127.0.0.1');
  assert.equal(url.username, 't10_owner');
  assert.match(url.pathname, /^\/uam_t10_[a-f0-9]{8}$/);
  assert.ok(url.port && url.port !== '5432' && !url.search);
  assert.ok(process.env.T10_TEST_ROSTER_DIR);
  Object.assign(process.env, require('../scripts/test-privacy-env.cjs'), {
    NODE_ENV: 'test', DATABASE_URL: url.href, JWT_SECRET: secret(), OTP_SECRET: secret(), MAIL_MODE: 'disabled',
    INSTITUTIONAL_ROSTER_DIR: process.env.T10_TEST_ROSTER_DIR,
    ACADEMIC_ENROLLMENTS_ENABLED: 'true', ACADEMIC_GRADES_ENABLED: 'false',
    PARTICIPANT_CIF_LOGIN_ENABLED: 'true', INTERNSHIP_LIFECYCLE_ENABLED: 'true',
    INTERNSHIP_EMPLOYMENT_ENABLED: 'true', INSTITUTIONAL_INTERNSHIP_REPORTS_ENABLED: 'true',
    PRIVATE_PERSONAL_PROFILE_ENABLED: 'true', PRIVATE_PERSONAL_PROFILE_KEY: secret(),
    PRIVATE_PERSONAL_PROFILE_ETHNICITY_PURPOSE: '', PRIVATE_PERSONAL_PROFILE_DISABILITY_PURPOSE: '',
    PRIVATE_PERSONAL_PROFILE_ADMIN_READERS: '',
  });
  const db = require('../src/config/prisma');
  t.after(() => db.$disconnect());
  const [target] = await db.$queryRaw`SELECT current_database() AS db, rolsuper, current_setting('server_version_num') AS version FROM pg_roles WHERE rolname = current_user`;
  assert.equal(target.db, url.pathname.slice(1));
  assert.equal(target.rolsuper, false);
  assert.match(target.version, /^18\d{4}$/);
  assert.equal(await db.user.count(), 1, 'Se espera únicamente el perfil sembrado antes de la migración T10.');
  const owner = await db.user.findUniqueOrThrow({ where: { id: 'historical-t10' } });
  const createUser = (name, role, extra = {}) => db.user.create({
    data: { email: `${name}@example.invalid`, role, passwordHash: 'synthetic', ...extra },
  });
  const other = await createUser('t10-second', 'STUDENT', { studentProfile: { create: {
    cif: '00100002', firstName: 'Cuenta', lastName: 'QA', major: 'Programa de prueba',
  } } });
  const adminProfile = { firstName: 'Administración', lastName: 'QA' };
  const admin = await createUser('t10-admin', 'ADMIN', { adminProfile: { create: adminProfile } });
  const denied = await createUser('t10-denied', 'ADMIN', { adminProfile: { create: adminProfile } });
  const inactive = await createUser('t10-inactive', 'ADMIN', { adminProfile: { create: { ...adminProfile, isActive: false } } });
  const company = await createUser('t10-company', 'COMPANY', { companyProfile: { create: {
    companyName: 'Empresa T10 QA', contactName: 'QA', nif: 'NP-T10-QA', sector: 'Pruebas', phone: '00000000',
    location: 'Managua', approvalStatus: 'APPROVED',
  } } });
  process.env.PRIVATE_PERSONAL_PROFILE_ADMIN_READERS = [admin.id, inactive.id].join(',');
  const roster = new ExcelJS.Workbook();
  const people = roster.addWorksheet('Padron');
  people.addRow(['cif', 'academicStatus', 'fullName', 'email', 'major', 'active', 'graduationYear', 'gender', 'faculty']);
  people.addRow(['00100001', 'STUDENT', 'Perfil QA', owner.email, 'Carrera QA', true]);
  people.addRow(['00100003', 'ALUMNI', 'Graduado QA', 'qa-graduado-t10@uamv.edu.ni', 'Programa sintético', true, 2024]);
  const enrollments = roster.addWorksheet('Matriculas');
  enrollments.addRow(['cif', 'programCode', 'programName', 'academicStatus']);
  enrollments.addRow(['00100001', 'SYN-T10-A', 'Programa QA A', 'ACTIVE']);
  enrollments.addRow(['00100001', 'SYN-T10-B', 'Programa QA B', 'ACTIVE']);
  enrollments.addRow(['00100003', 'SYN-T10-B', 'Programa QA B', 'ALUMNI']);
  await require('../src/services/institutionalRosterSource').activateRoster({
    buffer: Buffer.from(await roster.xlsx.writeBuffer()), actorUserId: admin.id,
  });
  const companyProfileId = (await db.companyProfile.findUniqueOrThrow({ where: { userId: company.id } })).id;
  const terms = { title: 'Vacante sintética T10', description: 'QA', location: 'Managua', schedule: 'QA',
    contactDetails: 'QA', benefitsConditions: 'QA', modality: 'ON_SITE', opportunityType: 'VACANCY',
    targetCareers: [], slotsAvailable: 5, applicationLimit: 10 };
  const job = await db.job.create({ data: { ...terms, companyProfileId, status: 'OPEN' } });
  const pinned = await db.jobVersion.create({ data: { ...terms, jobId: job.id, versionNumber: 1 } });
  await db.job.update({ where: { id: job.id }, data: { currentVersionId: pinned.id } });
  const application = await db.application.create({
    data: { userId: owner.id, jobId: job.id, jobVersionId: pinned.id, status: 'REVIEWING' },
  });
  await db.application.create({ data: { userId: other.id, jobId: job.id, jobVersionId: pinned.id, status: 'PENDING' } });
  const server = require('../src/index').listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(async () => { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); });
  const root = `http://127.0.0.1:${server.address().port}/api`;
  const own = '/profile/student/personal-information';
  const workspace = `/admin/workspace/participants/${owner.id}`;
  const origin = workspace + '/personal-information';
  const http = async (path, { actor = owner, method = 'GET', data, options } = {}) =>
    fetch(root + path, { method, body: data && JSON.stringify(data), headers: {
      ...(actor ? { Authorization: 'Bearer ' + await fixtureAccess(db, actor, { options }) } : {}),
      ...(data ? { 'Content-Type': 'application/json' } : {}),
    } });
  const json = async (path, status = 200, args = {}) => {
    const response = await http(path, args);
    const result = await response.json();
    assert.equal(response.status, status, result.message || path);
    assert.match(response.headers.get('cache-control'), /private, no-store/);
    return result;
  };
  let record = null;
  const update = (changes, expected = 200, revision = record.revision, actor = owner) =>
    json(own, expected, { actor, method: 'PATCH', data: { revision, changes } });
  const save = async changes => { record = (await update(changes)).data; return record.values; };

  await t.test('perfil histórico sin fila privada conserva CIF textual y funciona', async () => {
    assert.equal(await db.studentPersonalInformation.count(), 0);
    const legacy = (await json('/profile/student')).data;
    assert.equal(legacy.cif, '00100001');
    assert.equal(legacy.personalInformationEnabled, true);
    assert.doesNotMatch(JSON.stringify(legacy), privateKeys);
    record = (await json(own)).data;
    assert.equal(record.revision, 0);
    assert.ok(Object.values(record.values).every(value => value === null));
  });
  await t.test('registro público nuevo queda sin datos privados y perfil de egresado disponible', async () => {
    const response = await json('/auth/register/student', 201, { actor: null, method: 'POST', data: {
      role: 'ALUMNI', email: 'qa-graduado-t10@uamv.edu.ni', cif: '00100003', firstName: 'Graduado',
      lastName: 'QA', major: 'Programa sintético', password: 'Synthetic-T10-Only!9',
      consentAccepted: true, consentVersion: process.env.PRIVACY_POLICY_VERSION,
      passportNumber, ethnicity: { state: 'DECLARED', value: 'Etnia QA sintética' },
    } });
    assert.doesNotMatch(JSON.stringify(response), sensitiveContent);
    const graduate = await db.user.findUniqueOrThrow({ where: { id: response.data.userId } });
    assert.equal((await json(own, 200, { actor: graduate })).data.revision, 0);
    assert.equal(await db.studentPersonalInformation.count(), 0);
  });
  await t.test('actualización y lectura propia autenticadas', async () => {
    assert.equal((await save({ identityNumber })).identityNumber, identityNumber);
    assert.equal((await json(own)).data.values.identityNumber, identityNumber);
  });
  await t.test('actualización parcial preserva los campos omitidos', async () => {
    const values = await save({ maritalStatus: 'SINGLE' });
    assert.equal(values.identityNumber, identityNumber);
    assert.equal(values.maritalStatus, 'SINGLE');
  });
  await t.test('cédula textual acepta ceros iniciales y rechaza un número', async () => {
    const result = await update({ identityNumber: 1 }, 400);
    assert.equal(result.field, 'identityNumber');
    assert.equal((await json(own)).data.values.identityNumber, identityNumber);
  });
  await t.test('JSON malformado recibe un error sin copiar el documento enviado', async () => {
    const response = await fetch(root + own, { method: 'PATCH', headers: { 'Content-Type': 'application/json' },
      body: `{"changes":{"identityNumber":"${identityNumber}"t}}` });
    assert.equal(response.status, 400);
    assert.doesNotMatch(await response.text(), sensitiveContent);
  });
  await t.test('país extranjero por sí solo conserva nacionalidad y pasaporte sin dato', async () => {
    const values = await save({ originCountry: 'CR' });
    assert.equal(values.originCountry, 'CR');
    assert.equal(values.nationality, null);
    assert.equal(values.passportNumber, null);
  });
  await t.test('pasaporte depende de nacionalidad extranjera y valida ambos estados', async () => {
    assert.equal((await update({ passportNumber }, 400)).field, 'passportNumber');
    assert.equal((await update({ nationality: 'ES' }, 400)).field, 'passportNumber');
    const values = await save({ nationality: 'ES', passportNumber });
    assert.equal(values.passportNumber, passportNumber);
    assert.equal((await update({ nationality: 'NI' }, 400)).field, 'passportNumber');
    assert.equal((await json(own)).data.values.passportNumber, passportNumber);
  });
  await t.test('nacionalidad y país diferentes, con departamento y municipio compatibles', async () => {
    const values = await save({ originCountry: 'NI', departmentCode: '55', municipalityCode: '5522' });
    assert.equal(values.nationality, 'ES');
    assert.equal(values.originCountry, 'NI');
    assert.equal(values.departmentCode, '55');
    assert.equal(values.municipalityCode, '5522');
  });
  await t.test('municipio incompatible y cambio que dejaría procedencia incoherente', async () => {
    assert.equal((await update({ municipalityCode: '2505' }, 400)).field, 'municipalityCode');
    assert.equal((await update({ originCountry: 'CR' }, 400)).field, 'departmentCode');
    assert.equal((await json(own)).data.values.municipalityCode, '5522');
  });
  await t.test('etnicidad sin declarar es distinta de ausencia', async () => {
    assert.equal(record.values.ethnicity, null);
    assert.deepEqual((await save({ ethnicity: { state: 'DECLINED' } })).ethnicity, { state: 'DECLINED' });
    assert.equal((await update({ ethnicity: { state: 'DECLARED', value: 'Etnia QA sintética' } }, 400)).field, 'ethnicity');
  });
  await t.test('discapacidad opcional y rechazo de opción vacía o declaración sin finalidad', async () => {
    assert.equal(record.values.disability, null);
    await update({ disability: { state: 'DECLARED', value: '' } }, 400);
    await update({ disability: { state: 'DECLARED', value: 'Dato QA ficticio' } }, 400);
    assert.deepEqual((await save({ disability: { state: 'DECLINED' } })).disability, { state: 'DECLINED' });
  });
  await t.test('finalidades independientes permiten declarar solo los datos habilitados', async () => {
    process.env.PRIVATE_PERSONAL_PROFILE_ETHNICITY_PURPOSE = 'Finalidad sintética aprobada para este escenario.';
    await save({ ethnicity: { state: 'DECLARED', value: 'Etnia QA sintética' } });
    await update({ disability: { state: 'DECLARED', value: 'Dato QA ficticio' } }, 400);
    process.env.PRIVATE_PERSONAL_PROFILE_DISABILITY_PURPOSE = 'Otra finalidad de prueba independiente.';
    assert.equal((await json(own)).data.purposes.disability, process.env.PRIVATE_PERSONAL_PROFILE_DISABILITY_PURPOSE);
    await save({ disability: { state: 'DECLARED', value: 'Dato QA ficticio' } });
    process.env.PRIVATE_PERSONAL_PROFILE_ETHNICITY_PURPOSE = '';
    assert.equal((await json(own)).data.values.ethnicity.value, 'Etnia QA sintética');
  });
  await t.test('edición y retirada explícita de campos opcionales', async () => {
    const values = await save({ maritalStatus: null, disability: null });
    assert.equal(values.maritalStatus, null);
    assert.equal(values.disability, null);
    assert.equal(values.identityNumber, identityNumber);
  });
  await t.test('otra cuenta solo puede consultar y escribir sus datos; IDs y CIF se rechazan', async () => {
    const result = (await json(own, 200, { actor: other })).data;
    assert.equal(result.values.identityNumber, null);
    await json(own + '?userId=' + owner.id, 400, { actor: other });
    await json(origin, 403, { actor: other });
    await update({ userId: owner.id, identityNumber: 'QA-AJENO' }, 400, 0, other);
    await update({ cif: '99999999' }, 400);
    assert.equal((await json('/profile/student')).data.cif, '00100001');
  });
  await t.test('empresa sin acceso a lectura ni escritura privada', async () => {
    await json(own, 403, { actor: company });
    await json(origin, 403, { actor: company });
    await update({ originCountry: 'NI' }, 403, 0, company);
  });
  await t.test('consulta de administración autorizada devuelve lista positiva de cuatro campos', async () => {
    assert.deepEqual((await json(origin + '/availability', 200, { actor: admin })).data, { enabled: true });
    assert.deepEqual((await json(origin, 200, { actor: admin })).data,
      { originCountry: 'Nicaragua', nationality: 'España', department: 'Managua', municipality: 'Ciudad Sandino',
        disability: null });
    const legacy = (await json(workspace, 200, { actor: admin })).data;
    assert.doesNotMatch(JSON.stringify(legacy), privateKeys);
  });
  await t.test('otros administradores e incluso uno inactivo en lista no tienen acceso', async () => {
    for (const actor of [denied, inactive]) {
      assert.deepEqual((await json(origin + '/availability', 200, { actor })).data, { enabled: false });
      assert.equal((await json(origin, 403, { actor })).code, 'PERSONAL_PROFILE_PERMISSION_REQUIRED');
    }
  });
  await t.test('auditoría de modificación y acceso, incluso con valores declarados, sin copiar datos', async () => {
    const logs = await db.activityLog.findMany({ where: { entityName: 'StudentPersonalInformation' } });
    assert.equal(logs.filter(log => log.actionType === 'READ_PERSONAL_INFORMATION').length, 1);
    assert.equal(logs.find(log => log.actionType === 'READ_PERSONAL_INFORMATION').userId, admin.id);
    assert.equal(logs.filter(log => log.actionType === 'UPDATE').length, record.revision);
    assert.ok(logs.every(log => log.subjectUserId === owner.id && log.details === null));
    assert.doesNotMatch(JSON.stringify(logs), sensitiveContent);
    const encrypted = await db.studentPersonalInformation.findUniqueOrThrow({ where: { userId: owner.id } });
    assert.doesNotMatch(Buffer.from(encrypted.payload).toString('utf8'), sensitiveContent);
  });
  await t.test('candidatos, comparación por lista, historial y descargas empresariales conservan sus proyecciones', async () => {
    const paths = [
      `/company/jobs/${job.id}/applications`,
      `/company/jobs/${job.id}/applications?ethnicity=QA&disability=QA`,
      `/company/applications/${application.id}/history`,
      '/company/profile', '/company/reports', '/notifications',
    ];
    for (const path of paths) {
      const output = JSON.stringify(await json(path, 200, { actor: company }));
      assert.doesNotMatch(output, privateKeys);
      assert.doesNotMatch(output, sensitiveContent);
    }
    for (const tail of ['cv', 'documents/missing']) {
      const output = JSON.stringify(await json(`/company/applications/${application.id}/${tail}`, 404, { actor: company }));
      assert.doesNotMatch(output, sensitiveContent);
    }
  });
  await t.test('reportes y archivos empresariales e institucionales están libres de datos privados', async () => {
    const reports = ['/admin/reports', '/admin/reports?section=internships'];
    for (const endpoint of reports) {
      const serialized = JSON.stringify(await json(endpoint, 200, { actor: admin }));
      assert.doesNotMatch(serialized, sensitiveContent);
      assert.doesNotMatch(serialized, privateKeys);
    }
    for (const [path, actor] of [
      ['/company/reports/export', company],
      ['/admin/reports/export?section=internships&format=xlsx', admin],
    ]) {
      const response = await http(path, { actor });
      assert.equal(response.status, 200);
      const book = new ExcelJS.Workbook();
      await book.xlsx.load(Buffer.from(await response.arrayBuffer()));
      assert.ok(book.worksheets.length);
      for (const sheet of book.worksheets) sheet.eachRow(row => assert.doesNotMatch(JSON.stringify(row.values), sensitiveContent));
    }
    const response = await http('/admin/reports/export?section=internships&format=pdf', { actor: admin });
    assert.equal(response.status, 200);
    const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs');
    const file = getDocument({ data: new Uint8Array(await response.arrayBuffer()), useSystemFonts: false });
    const pdf = await file.promise;
    try {
      for (let i = 1; i <= pdf.numPages; i++) {
        const page = await (await pdf.getPage(i)).getTextContent();
        assert.doesNotMatch(page.items.map(item => item.str).join(' '), sensitiveContent);
      }
    } finally { await file.destroy(); }
  });
  await t.test('sesión ausente, revocada o vencida, y tokens válidos se preservan en un 400', async () => {
    await json(own, 401, { actor: null });
    await json(own, 401, { actor: { ...owner, authVersion: owner.authVersion + 1 } });
    await json(own, 401, { options: { expiresIn: -1 } });
    await json(own);
    assert.equal((await json('/auth/me')).data.id, owner.id);
  });
  await t.test('falta de clave desactiva la capacidad sin cambiar el perfil profesional', async () => {
    const key = process.env.PRIVATE_PERSONAL_PROFILE_KEY;
    delete process.env.PRIVATE_PERSONAL_PROFILE_KEY;
    try {
      assert.deepEqual((await json(own)).data, { enabled: false });
      await update({ ethnicity: null }, 404);
      assert.equal((await json('/profile/student')).data.personalInformationEnabled, undefined);
    } finally { process.env.PRIVATE_PERSONAL_PROFILE_KEY = key; }
  });
  await t.test('una clave incorrecta falla sin exponer el registro', async () => {
    const key = process.env.PRIVATE_PERSONAL_PROFILE_KEY;
    process.env.PRIVATE_PERSONAL_PROFILE_KEY = secret();
    try {
      const issue = await json(own, 500);
      assert.equal(issue.code, 'PERSONAL_PROFILE_UNAVAILABLE');
      assert.doesNotMatch(JSON.stringify(issue), sensitiveContent);
    } finally { process.env.PRIVATE_PERSONAL_PROFILE_KEY = key; }
  });
  await t.test('los sobres cifrados están ligados a su cuenta y revisión', async () => {
    const envelope = await db.studentPersonalInformation.findUniqueOrThrow({ where: { userId: owner.id } });
    await db.studentPersonalInformation.create({ data: { userId: other.id, revision: envelope.revision, payload: envelope.payload } });
    try {
      assert.equal((await json(own, 500, { actor: other })).code, 'PERSONAL_PROFILE_UNAVAILABLE');
    } finally {
      await db.studentPersonalInformation.delete({ where: { userId: other.id } });
    }
  });
  await t.test('escrituras concurrentes con la misma revisión conservan el cambio ganador', async () => {
    const revision = record.revision;
    const responses = await Promise.all([
      http(own, { method: 'PATCH', data: { revision, changes: { maritalStatus: 'MARRIED' } } }),
      http(own, { method: 'PATCH', data: { revision, changes: { ethnicity: null } } }),
    ]);
    assert.deepEqual(responses.map(response => response.status).sort(), [200, 409]);
    const [first, second] = await Promise.all(responses.map(response => response.json()));
    assert.equal((first.success ? second : first).code, 'PERSONAL_PROFILE_CONFLICT');
    record = (await json(own)).data;
    assert.equal(record.revision, revision + 1);
    await save(first.success ? { ethnicity: null } : { maritalStatus: 'MARRIED' });
    assert.equal(record.values.ethnicity, null);
    assert.equal(record.values.maritalStatus, 'MARRIED');
    assert.equal(record.values.identityNumber, identityNumber);
  });
  await t.test('creación concurrente del primer registro usa la revisión cero una vez', async () => {
    const responses = await Promise.all(['CR', 'NI'].map(originCountry => http(own, {
      actor: other, method: 'PATCH', data: { revision: 0, changes: { originCountry } },
    })));
    assert.deepEqual(responses.map(response => response.status).sort(), [200, 409]);
    assert.equal((await json(own, 200, { actor: other })).data.revision, 1);
  });
  await t.test('migración aditiva y relación referencial; se conserva la cadena previa', async () => {
    const [migrations] = await db.$queryRaw`SELECT COUNT(*)::int AS total, COUNT(*) FILTER (WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL)::int AS applied FROM "_prisma_migrations"`;
    assert.equal(migrations.total, migrations.applied);
    assert.ok(migrations.applied >= 31);
    assert.equal((await db.studentProfile.findUniqueOrThrow({ where: { userId: owner.id } })).cif, '00100001');
    assert.equal(await db.academicEnrollment.count(), 3);
    const [foreignKey] = await db.$queryRaw`
      SELECT convalidated, confdeltype::text AS action FROM pg_constraint
      WHERE conname = 'StudentPersonalInformation_userId_fkey' AND confrelid = '"StudentProfile"'::regclass
    `;
    assert.deepEqual(foreignKey, { convalidated: true, action: 'c' });
    await assert.rejects(db.studentPersonalInformation.create({ data: { userId: 'missing-t10', revision: 1, payload: randomBytes(34) } }), { code: 'P2003' });
  });
});
