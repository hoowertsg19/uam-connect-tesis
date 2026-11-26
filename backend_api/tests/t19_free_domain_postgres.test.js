'use strict';

const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs/promises');
const { once } = require('node:events');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const bcrypt = require('bcryptjs');
const ExcelJS = require('exceljs');
const { fixtureAccess } = require('./fixtures/accessSession.cjs');

const runDatabase = process.env.RUN_T19_DATABASE_TESTS === '1';

if (!runDatabase) {
  test('T19 · Matriz SQL/HTTP requiere PostgreSQL 18 desechable', { skip: true }, () => {});
} else {
  const url = new URL(process.env.T19_TEST_DATABASE_URL || 'invalid:');
  assert.equal(url.hostname, '127.0.0.1');
  assert.equal(url.username, 't19_owner');
  assert.match(url.pathname, /^\/uam_t19_[a-f0-9]{8}$/);
  assert.ok(url.port && url.port !== '5432', 'Prohibido usar la base habitual en 5432.');

  Object.assign(process.env, require('../scripts/test-privacy-env.cjs'), {
    DATABASE_URL: url.href,
    NODE_ENV: 'test',
    MAIL_MODE: 'disabled',
    AI_EXTERNAL_ENABLED: 'false',
    AI_MATCH_ENABLED: 'false',
    AUTH_RATE_LIMIT_MAX: '10000',
    JWT_SECRET: 't19-synthetic-only-jwt-secret-key-2026',
    OTP_SECRET: 't19-synthetic-only-otp-secret-key-2026',
    PARTICIPANT_CIF_LOGIN: 'true',
    ACADEMIC_ENROLLMENTS_ENABLED: 'true',
    ACADEMIC_GRADES_ENABLED: 'true',
    ACADEMIC_GRADE_SCALES: '{"ESC-100":{"min":"0","max":"100"}}',
    INTERNSHIP_LIFECYCLE_ENABLED: 'true',
    CV_STORAGE_DRIVER: 'local',
  });

  test('T19 · Suite integral PostgreSQL 18 desechable (dominios libres, seguridad CIF, historiales y concurrencia)', async (t) => {
    const tmpRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'uam-t19-sql-'));
    const rosterDir = path.join(tmpRoot, 'rosters');
    const cvDir = path.join(tmpRoot, 'cvs');
    await fs.mkdir(rosterDir, { recursive: true });
    await fs.mkdir(cvDir, { recursive: true });
    process.env.INSTITUTIONAL_ROSTER_DIR = rosterDir;
    process.env.CV_LOCAL_DIR = cvDir;

    const db = require('../src/config/prisma');
    const rosterSource = require('../src/services/institutionalRosterSource');
    const security = require('../src/services/securityChallengeService');
    const { createNotificationOutboxService } = require('../src/services/notificationOutboxService');
    const { createMailer } = require('../src/utils/mailer');
    const makePdf = require('./corePdfFixture');
    const app = require('../src/index');
    const server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const baseUrl = `http://127.0.0.1:${server.address().port}/api`;

    t.after(async () => {
      server.closeAllConnections();
      await new Promise((resolve) => server.close(resolve));
      await db.$disconnect();
      await fs.rm(tmpRoot, { recursive: true, force: true });
    });

    // #49 y #50: Integridad de 36 migraciones y base habitual intacta (rol no superusuario y BD aislada)
    const [identity] = await db.$queryRaw`
      SELECT current_database() AS database, current_user AS role, rolsuper AS superuser, inet_server_port() AS port
        FROM pg_roles WHERE rolname = current_user`;
    assert.equal(identity.database, url.pathname.slice(1));
    assert.notEqual(identity.database, 'bolsa_trabajo');
    assert.equal(identity.role, 't19_owner');
    assert.equal(identity.superuser, false);
    assert.notEqual(identity.port, 5432);

    const [migCount] = await db.$queryRaw`
      SELECT count(*)::int AS total FROM "_prisma_migrations" WHERE finished_at IS NOT NULL`;
    assert.equal(migCount.total, 38);

    async function api(endpoint, { method = 'GET', body, token } = {}) {
      const res = await fetch(baseUrl + endpoint, {
        method,
        headers: {
          ...(body ? { 'Content-Type': 'application/json' } : {}),
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
      const contentType = res.headers.get('content-type') || '';
      const payload = contentType.includes('application/json') ? await res.json() : await res.text();
      return { status: res.status, body: payload };
    }

    async function readOtp(email, eventKeyPrefix = 'SECURITY:EMAIL:') {
      const user = await db.user.findUnique({ where: { email: email.trim().toLowerCase() } });
      assert.ok(user, `Usuario no encontrado para OTP: ${email}`);
      const notice = await db.notification.findFirst({
        where: { userId: user.id, channel: 'EMAIL', type: 'SECURITY', eventKey: { startsWith: eventKeyPrefix } },
        orderBy: { createdAt: 'desc' },
      });
      assert.ok(notice?.metadata?.securityPayload, `Sin payload OTP para ${email}`);
      const challenge = eventKeyPrefix === 'SECURITY:EMAIL:'
        ? await db.emailVerificationChallenge.findUnique({ where: { userId: user.id } })
        : null;
      return { user, challenge, code: security.decryptSecurityMail(notice.metadata.securityPayload).code };
    }

    // Sembrar admin, empresa aprobada con vacante + pasantía, y cuenta histórica @uamv.edu.ni previa a T19
    const admin = await db.user.create({
      data: { email: 'admin.t19@uamv.edu.ni', passwordHash: 'unused', role: 'ADMIN', approvalStatus: 'APPROVED', verifiedAt: new Date(), emailVerifiedAt: new Date() },
    });
    const adminToken = await fixtureAccess(db, admin);

    const companyPasswordHash = await bcrypt.hash('EmpresaT19!2026', 12);
    const companyUser = await db.user.create({
      data: {
        email: 'talento@aliada-t19.com',
        passwordHash: companyPasswordHash,
        role: 'COMPANY',
        approvalStatus: 'APPROVED',
        verifiedAt: new Date(),
        emailVerifiedAt: new Date(),
        companyProfile: {
          create: {
            companyName: 'Aliada T19 S.A.',
            contactName: 'Sofía Castro',
            nif: 'J0310000001111',
            sector: 'Tecnología',
            phone: '88881111',
            location: 'Managua',
            officeAddress: 'Km 4.5 Carretera Masaya',
            approvalStatus: 'APPROVED',
            operationStatus: 'ENABLED',
          },
        },
      },
      include: { companyProfile: true },
    });
    const companyToken = await fixtureAccess(db, companyUser);

    async function createOpenOffer(title, opportunityType) {
      const job = await db.job.create({
        data: {
          companyProfileId: companyUser.companyProfile.id,
          title,
          description: `${title} descripción sintética`,
          requirements: 'Conocimientos básicos',
          sector: 'Tecnología',
          location: 'Managua',
          modality: 'HYBRID',
          opportunityType,
          status: 'OPEN',
          slotsAvailable: 2,
          applicationLimit: 20,
        },
      });
      const version = await db.jobVersion.create({
        data: {
          jobId: job.id,
          versionNumber: 1,
          title,
          description: job.description,
          requirements: job.requirements,
          sector: job.sector,
          location: job.location,
          modality: 'HYBRID',
          opportunityType,
          targetCareers: [],
          schedule: 'Lunes a Viernes',
          contactDetails: 'talento@aliada-t19.com',
          benefitsConditions: 'Beneficios de ley',
          slotsAvailable: 2,
          applicationLimit: 20,
        },
      });
      await db.job.update({ where: { id: job.id }, data: { currentVersionId: version.id } });
      return { job, version };
    }

    const vacancyOffer = await createOpenOffer('Desarrollador Junior T19', 'VACANCY');
    const internshipOffer = await createOpenOffer('Pasantía Ingeniería T19', 'INTERNSHIP');

    // Cuenta histórica previa (@uamv.edu.ni) con carrera, CV, postulación, pasantía e historial
    const legacyPasswordHash = await bcrypt.hash('Historica2026!', 12);
    const legacyIdentity = await db.institutionalRecord.create({
      data: {
        cif: '00099988',
        academicStatus: 'STUDENT',
        institutionalEmail: 'historica@uamv.edu.ni',
        fullName: 'Lucía Histórica',
        major: 'Ingeniería en Sistemas de Información',
        active: true,
        sourceBatch: 'LEGACY-2025',
      },
    });
    const legacyUser = await db.user.create({
      data: {
        email: 'historica@uamv.edu.ni',
        passwordHash: legacyPasswordHash,
        role: 'STUDENT',
        approvalStatus: 'APPROVED',
        verifiedAt: new Date('2025-05-01T10:00:00Z'),
        emailVerifiedAt: new Date('2025-05-01T10:00:00Z'),
        privacyConsentAt: new Date('2025-05-01T10:00:00Z'),
        privacyConsentVersion: 'legacy-2025',
        studentProfile: {
          create: {
            cif: '00099988',
            firstName: 'Lucía',
            lastName: 'Histórica',
            major: 'Ingeniería en Sistemas de Información',
            institutionalRecordId: legacyIdentity.id,
            registrationReviewedAt: new Date('2025-05-01T10:05:00Z'),
          },
        },
      },
      include: { studentProfile: true },
    });
    const legacyCvBytes = makePdf();
    await fs.writeFile(path.join(cvDir, 'legacy-cv.pdf'), legacyCvBytes);
    const legacyCv = await db.cvDocument.create({
      data: {
        userId: legacyUser.id,
        storageKey: 'local_cv:legacy-cv.pdf',
        originalName: 'legacy-cv.pdf',
        mimeType: 'application/pdf',
        byteSize: legacyCvBytes.length,
        sha256: crypto.createHash('sha256').update(legacyCvBytes).digest('hex'),
      },
    });
    await db.studentProfile.update({
      where: { userId: legacyUser.id },
      data: { currentCvDocumentId: legacyCv.id, cvUrl: legacyCv.storageKey },
    });
    await db.application.create({
      data: {
        userId: legacyUser.id,
        jobId: vacancyOffer.job.id,
        jobVersionId: vacancyOffer.version.id,
        cvDocumentId: legacyCv.id,
        appliedCvUrl: legacyCv.storageKey,
        status: 'PENDING',
      },
    });

    // Cuenta histórica previa con correo externo (existía antes del rollback; no se modifica ni se bloquea su login/recuperación)
    const legacyExtIdentity = await db.institutionalRecord.create({
      data: {
        cif: '00099989',
        academicStatus: 'ALUMNI',
        institutionalEmail: 'historica.ext@gmail.com',
        fullName: 'Rosa Externa Histórica',
        major: 'Ingeniería Industrial',
        active: true,
        sourceBatch: 'LEGACY-EXT-T19',
      },
    });
    await db.user.create({
      data: {
        email: 'historica.ext@gmail.com',
        passwordHash: legacyPasswordHash,
        role: 'ALUMNI',
        approvalStatus: 'APPROVED',
        verifiedAt: new Date('2026-11-21T08:00:00Z'),
        emailVerifiedAt: new Date('2026-11-21T08:00:00Z'),
        privacyConsentAt: new Date('2026-11-21T08:00:00Z'),
        privacyConsentVersion: 'pilot-2026-10-24',
        studentProfile: {
          create: {
            cif: '00099989',
            firstName: 'Rosa',
            lastName: 'Histórica',
            major: 'Ingeniería Industrial',
            institutionalRecordId: legacyExtIdentity.id,
            registrationReviewedAt: new Date('2026-11-21T08:05:00Z'),
          },
        },
      },
    });

    // Activar padrón oficial con cuentas @uamv.edu.ni + registros con dominios externos/parecidos para probar rechazo en alta nueva
    const rosterBook = new ExcelJS.Workbook();
    rosterBook.addWorksheet('Padron').addRows([
      ['cif', 'academicStatus', 'firstName', 'lastName', 'email', 'major', 'active', 'graduationYear', 'gender', 'faculty'],
      ['00123456', 'STUDENT', 'Ana', 'UAM', 'ana.t19@uamv.edu.ni', 'Ingeniería en Sistemas de Información', true, 2027, 'Femenino', 'Ingeniería'],
      ['00123457', 'ALUMNI', 'Luis', 'Egresado', 'luis.t19@uamv.edu.ni', 'Ingeniería Industrial', true, 2023, 'Masculino', 'Ingeniería'],
      ['00123458', 'STUDENT', 'María', 'UAM', 'maria.t19@uamv.edu.ni', 'Arquitectura', true, 2027, 'Femenino', 'Ingeniería'],
      ['00123459', 'STUDENT', 'Carlos', 'BloqueadoGmail', 'carlos.t19@gmail.com', 'Administración de Empresas', true, 2026, 'Masculino', 'Ciencias Económicas'],
      ['00123460', 'ALUMNI', 'Sofía', 'BloqueadoOutlook', 'sofia.t19@outlook.com', 'Derecho', true, 2024, 'Femenino', 'Ciencias Jurídicas'],
      ['00123461', 'STUDENT', 'Elena', 'Alias', 'elena.t19+uam@uamv.edu.ni', 'Ingeniería Civil', true, 2027, 'Femenino', 'Ingeniería'],
      ['00123462', 'STUDENT', 'Diego', 'ConcurrenciaCIF', 'diego.t19@uamv.edu.ni', 'Contabilidad', true, 2027, 'Masculino', 'Ciencias Económicas'],
      ['00123463', 'STUDENT', 'Nadia', 'ConcurrenciaMail', 'nadia.t19@uamv.edu.ni', 'Marketing', true, 2027, 'Femenino', 'Marketing'],
      ['00123464', 'STUDENT', 'Pedro', 'Protegido', 'pedro.oficial@uamv.edu.ni', 'Medicina', true, 2027, 'Masculino', 'Medicina'],
      ['00099988', 'STUDENT', 'Lucía', 'Histórica', 'historica@uamv.edu.ni', 'Ingeniería en Sistemas de Información', true, 2026, 'Femenino', 'Ingeniería'],
      ['00099989', 'ALUMNI', 'Rosa', 'Histórica', 'historica.ext@gmail.com', 'Ingeniería Industrial', true, 2023, 'Femenino', 'Ingeniería'],
    ]);
    rosterBook.addWorksheet('Matriculas').addRows([
      ['cif', 'programCode', 'programName', 'academicStatus', 'gradeValue', 'gradeScaleCode', 'gradeAcademicPeriod'],
      ['00123456', 'SIS-01', 'Ingeniería en Sistemas de Información', 'ACTIVE', '92.5', 'ESC-100', '2026-S1'],
      ['00123456', 'IND-02', 'Ingeniería Industrial', 'GRADUATED', '88.0', 'ESC-100', '2025-S2'],
      ['00123457', 'IND-02', 'Ingeniería Industrial', 'ALUMNI', '85.0', 'ESC-100', '2023-S2'],
      ['00099988', 'SIS-01', 'Ingeniería en Sistemas de Información', 'ACTIVE', '90.0', 'ESC-100', '2026-S1'],
    ]);
    await rosterSource.activateRoster({
      buffer: Buffer.from(await rosterBook.xlsx.writeBuffer()),
      actorUserId: admin.id,
    });

    const baseReg = {
      password: 'ClaveT19!2026',
      consentAccepted: true,
      consentVersion: 'pilot-2026-10-24',
      prefillFromRoster: true,
    };

    // #1, #2, #7, #8, #9: Registro STUDENT y ALUMNI con @uamv.edu.ni, mayúsculas, espacios y alias +
    const cases = [
      { cif: '00123456', email: '  ANA.T19@UAMV.EDU.NI  ', expectedEmail: 'ana.t19@uamv.edu.ni', role: 'STUDENT' },
      { cif: '00123457', email: 'luis.t19@uamv.edu.ni', expectedEmail: 'luis.t19@uamv.edu.ni', role: 'ALUMNI' },
      { cif: '00123458', email: 'MARIA.T19@uamv.edu.ni', expectedEmail: 'maria.t19@uamv.edu.ni', role: 'STUDENT' },
      { cif: '00123461', email: '  Elena.T19+uam@UAMV.EDU.NI  ', expectedEmail: 'elena.t19+uam@uamv.edu.ni', role: 'STUDENT' },
    ];
    for (const item of cases) {
      const reg = await api('/auth/register/student', {
        method: 'POST',
        body: { ...baseReg, cif: item.cif, email: item.email, role: item.role },
      });
      assert.equal(reg.status, 201, `Registro falló para ${item.email}: ${JSON.stringify(reg.body)}`);
      assert.equal(reg.body.data.emailVerified, false, 'No debe auto-verificar correo.');
      assert.equal(reg.body.data.verified, false);
      assert.equal(reg.body.data.canApply, false);
      const saved = await db.user.findUnique({ where: { email: item.expectedEmail }, include: { studentProfile: true } });
      assert.ok(saved, `Debe existir ${item.expectedEmail}`);
      assert.equal(saved.studentProfile.cif, item.cif);
      assert.equal(saved.studentProfile.cif.length, 8);
      assert.ok(saved.studentProfile.cif.startsWith('00'));
    }

    // #3, #4, #5, #6: Rechazo obligatorio de Gmail, Outlook, Yahoo, personalizados, subdominios y dominios parecidos tanto en STUDENT como ALUMNI
    const rejectedDomainCases = [
      { cif: '00123459', role: 'STUDENT', email: 'carlos.t19@gmail.com' },
      { cif: '00123460', role: 'ALUMNI', email: 'sofia.t19@outlook.com' },
      { cif: '00123464', role: 'STUDENT', email: 'pedro@yahoo.com' },
      { cif: '00123464', role: 'STUDENT', email: 'pedro@empresa.com' },
      { cif: '00123464', role: 'STUDENT', email: 'pedro@uamv.edu.ni.ejemplo.com' },
      { cif: '00123464', role: 'STUDENT', email: 'pedro@sub.uamv.edu.ni' },
      { cif: '00887767', role: 'ALUMNI', email: 'egresado@gmail.com' },
      { cif: '00887767', role: 'ALUMNI', email: 'egresado@sub.uamv.edu.ni' },
      { cif: '00123464', role: 'STUDENT', email: '' },
      { cif: '00123464', role: 'STUDENT', email: '   ' },
      { cif: '00123464', role: 'STUDENT', email: 'invalido' },
      { cif: '00123464', role: 'STUDENT', email: 'a..b@uamv.edu.ni' },
    ];
    for (const rejected of rejectedDomainCases) {
      const bad = await api('/auth/register/student', {
        method: 'POST',
        body: { ...baseReg, cif: rejected.cif, email: rejected.email, role: rejected.role },
      });
      assert.equal(bad.status, 400, `Debió rechazar ${rejected.role} con ${rejected.email}`);
      assert.equal(await db.studentProfile.count({ where: { cif: rejected.cif } }), 0);
    }

    const shortCif = await api('/auth/register/student', {
      method: 'POST',
      body: { ...baseReg, cif: '1234567', email: 'corto@uamv.edu.ni', role: 'STUDENT' },
    });
    assert.equal(shortCif.status, 400);

    // #14: Empresa (COMPANY) sí puede registrarse con correo no institucional
    const companyReg = await api('/auth/register/company', {
      method: 'POST',
      body: {
        email: '  Reclutamiento@EmpresaExterna.com  ',
        consentAccepted: true,
        consentVersion: 'pilot-2026-10-24',
        companyName: 'Empresa Externa S.A.',
        contactName: 'Laura Méndez',
        nif: 'J0310000009999',
        sector: 'Tecnología',
        phone: '88882222',
      recruiterAcademicLevel: 'OTHER', recruiterJobTitle: 'Responsable de talento QA', corporatePhone: '22550000',
        location: 'Managua',
        officeAddress: 'Rotonda El Güegüense 2c al sur',
      },
    });
    assert.equal(companyReg.status, 201, JSON.stringify(companyReg.body));
    assert.equal(companyReg.body.data.email, 'reclutamiento@empresaexterna.com');

    // Duplicado de correo (incl. variante mayúsculas) y duplicado de CIF
    const dupMail = await api('/auth/register/student', {
      method: 'POST',
      body: { ...baseReg, cif: '00123464', email: 'ANA.T19@UAMV.EDU.NI', role: 'STUDENT' },
    });
    assert.equal(dupMail.status, 400);
    const dupCif = await api('/auth/register/student', {
      method: 'POST',
      body: { ...baseReg, cif: '00123456', email: 'otro.correo@uamv.edu.ni', role: 'STUDENT' },
    });
    assert.equal(dupCif.status, 400);

    // #9 y #10: CIF desconocido -> STUDENT rechazado 400; ALUMNI excepción con @uamv.edu.ni queda PENDING sin privilegios académicos
    const unknownStudent = await api('/auth/register/student', {
      method: 'POST',
      body: { ...baseReg, cif: '00887766', email: 'desconocido.stu@uamv.edu.ni', role: 'STUDENT' },
    });
    assert.equal(unknownStudent.status, 400);
    assert.equal(unknownStudent.body.code, 'INSTITUTIONAL_RECORD_NOT_FOUND');

    const unknownAlumni = await api('/auth/register/student', {
      method: 'POST',
      body: {
        password: 'ClaveT19!2026',
        consentAccepted: true,
        consentVersion: 'pilot-2026-10-24',
        cif: '00887767',
        email: 'egresado.exc@uamv.edu.ni',
        role: 'ALUMNI',
        firstName: 'Marta',
        lastName: 'Excepción',
        major: 'Ingeniería Industrial',
      },
    });
    assert.equal(unknownAlumni.status, 201);
    const excOtp = await readOtp('egresado.exc@uamv.edu.ni');
    const excConfirm = await api('/auth/email-verification/confirm', {
      method: 'POST',
      body: { requestId: excOtp.challenge.id, code: excOtp.code },
    });
    assert.equal(excConfirm.status, 200);
    assert.equal(excConfirm.body.data.verified, false);
    assert.equal(excConfirm.body.data.approvalStatus, 'PENDING');
    assert.equal(excConfirm.body.data.canApply, false);

    // #10: Intento de apropiarse de un CIF presente en Padron (00123464 -> pedro.oficial@uamv.edu.ni) con otro correo institucional
    const hijack = await api('/auth/register/student', {
      method: 'POST',
      body: { ...baseReg, cif: '00123464', email: 'atacante@uamv.edu.ni', role: 'STUDENT' },
    });
    assert.equal(hijack.status, 400);
    assert.equal(hijack.body.code, 'INSTITUTIONAL_EMAIL_MISMATCH');
    assert.equal(await db.studentProfile.count({ where: { cif: '00123464' } }), 0);
    assert.equal(await db.user.count({ where: { email: 'atacante@uamv.edu.ni' } }), 0);

    // El titular legítimo (pedro.oficial@uamv.edu.ni) sí puede registrarse después del intento rechazado
    const legit = await api('/auth/register/student', {
      method: 'POST',
      body: { ...baseReg, cif: '00123464', email: 'pedro.oficial@uamv.edu.ni', role: 'STUDENT' },
    });
    assert.equal(legit.status, 201);

    // #11: Verificación OTP, código expirado, reenvío, límite de intentos y código reutilizado
    const elenaOtp = await readOtp('elena.t19+uam@uamv.edu.ni');
    // Código expirado -> 400
    await db.emailVerificationChallenge.update({
      where: { id: elenaOtp.challenge.id },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    assert.equal((await api('/auth/email-verification/confirm', {
      method: 'POST',
      body: { requestId: elenaOtp.challenge.id, code: elenaOtp.code },
    })).status, 400);

    // Reenvío en cooldown -> 429; tras 61s -> 200 e invalida código anterior
    assert.equal((await api('/auth/email-verification/request', {
      method: 'POST',
      body: { requestId: elenaOtp.challenge.id },
    })).status, 429);
    await db.emailVerificationChallenge.update({
      where: { id: elenaOtp.challenge.id },
      data: { sentAt: new Date(Date.now() - 61_000) },
    });
    assert.equal((await api('/auth/email-verification/request', {
      method: 'POST',
      body: { requestId: elenaOtp.challenge.id },
    })).status, 200);
    const elenaOtp2 = await readOtp('elena.t19+uam@uamv.edu.ni');
    assert.equal((await api('/auth/email-verification/confirm', {
      method: 'POST',
      body: { requestId: elenaOtp2.challenge.id, code: elenaOtp.code === elenaOtp2.code ? '000000' : elenaOtp.code },
    })).status, 400);

    // Límite de 5 intentos agotado en Pedro
    const pedroOtp = await readOtp('pedro.oficial@uamv.edu.ni');
    const wrongCode = pedroOtp.code === '999999' ? '999998' : '999999';
    for (let i = 0; i < 5; i += 1) {
      const attempt = await api('/auth/email-verification/confirm', {
        method: 'POST',
        body: { requestId: pedroOtp.challenge.id, code: wrongCode },
      });
      assert.equal(attempt.status, i === 4 ? 429 : 400);
    }
    assert.equal((await api('/auth/email-verification/confirm', {
      method: 'POST',
      body: { requestId: pedroOtp.challenge.id, code: pedroOtp.code },
    })).status, 429);

    // Confirmar Ana (STUDENT), Luis (ALUMNI) y María (STUDENT) con correos @uamv.edu.ni
    for (const email of ['ana.t19@uamv.edu.ni', 'luis.t19@uamv.edu.ni', 'maria.t19@uamv.edu.ni']) {
      const otp = await readOtp(email);
      const res = await api('/auth/email-verification/confirm', {
        method: 'POST',
        body: { requestId: otp.challenge.id, code: otp.code, reviewRegistration: true },
      });
      assert.equal(res.status, 200);
      assert.ok(res.body.data.reviewToken);
      const reviewProfile = await api('/auth/registration-review', { token: res.body.data.reviewToken });
      assert.equal(reviewProfile.status, 200);
      const complete = await api('/auth/registration-review', {
        method: 'PUT',
        token: res.body.data.reviewToken,
        body: {
          firstName: reviewProfile.body.data.firstName,
          lastName: reviewProfile.body.data.lastName,
          major: reviewProfile.body.data.major,
          gender: reviewProfile.body.data.gender,
          graduationYear: reviewProfile.body.data.graduationYear,
        },
      });
      assert.equal(complete.status, 200);
      // Código reutilizado rechazado con 409
      assert.equal((await api('/auth/email-verification/confirm', {
        method: 'POST',
        body: { requestId: otp.challenge.id, code: otp.code },
      })).status, 409);
    }

    // #12, #18: Login por CIF (T04) y por correo para cuentas @uamv.edu.ni y cuenta histórica externa previa
    const anaCifLogin = await api('/auth/login', {
      method: 'POST',
      body: { cif: '00123456', password: baseReg.password },
    });
    assert.equal(anaCifLogin.status, 200);
    assert.equal(anaCifLogin.body.data.user.email, 'ana.t19@uamv.edu.ni');
    assert.equal(anaCifLogin.body.data.user.canApply, true);

    const anaMailLogin = await api('/auth/login', {
      method: 'POST',
      body: { email: '  ANA.T19@uamv.edu.ni ', password: baseReg.password },
    });
    assert.equal(anaMailLogin.status, 200);
    const anaToken = anaMailLogin.body.data.token;

    const legacyMailLogin = await api('/auth/login', {
      method: 'POST',
      body: { email: 'historica@uamv.edu.ni', password: 'Historica2026!' },
    });
    assert.equal(legacyMailLogin.status, 200);
    assert.equal(legacyMailLogin.body.data.user.email, 'historica@uamv.edu.ni');

    const legacyCifLogin = await api('/auth/login', {
      method: 'POST',
      body: { cif: '00099988', password: 'Historica2026!' },
    });
    assert.equal(legacyCifLogin.status, 200);
    const legacyToken = legacyCifLogin.body.data.token;

    // Cuenta histórica previa con correo externo sigue pudiendo iniciar sesión y recuperar contraseña sin bloqueo accidental
    const legacyExtLogin = await api('/auth/login', {
      method: 'POST',
      body: { email: 'historica.ext@gmail.com', password: 'Historica2026!' },
    });
    assert.equal(legacyExtLogin.status, 200);
    const legacyExtToken = legacyExtLogin.body.data.token;
    assert.equal((await api('/auth/forgot-password', { method: 'POST', body: { email: 'HISTORICA.EXT@GMAIL.COM' } })).status, 200);
    const legacyExtReset = await readOtp('historica.ext@gmail.com', 'SECURITY:RESET:');
    assert.equal((await api('/auth/reset-password', {
      method: 'POST',
      body: { email: 'historica.ext@gmail.com', token: legacyExtReset.code, newPassword: 'ExtHistorica!2026' },
    })).status, 200);
    assert.equal((await api('/auth/me', { token: legacyExtToken })).status, 401);
    assert.equal((await api('/auth/login', {
      method: 'POST',
      body: { email: 'historica.ext@gmail.com', password: 'ExtHistorica!2026' },
    })).status, 200);

    // #13: Recuperación y revocación de sesión + protección enumeración
    const enumUnknown = await api('/auth/forgot-password', { method: 'POST', body: { email: 'noexiste@uamv.edu.ni' } });
    const enumKnown = await api('/auth/forgot-password', { method: 'POST', body: { email: 'ANA.T19@UAMV.EDU.NI' } });
    assert.equal(enumUnknown.status, 200);
    assert.deepEqual(enumUnknown, enumKnown);
    assert.equal((await api('/auth/forgot-password', { method: 'POST', body: { cif: '00123456' } })).status, 400);

    const anaResetOtp = await readOtp('ana.t19@uamv.edu.ni', 'SECURITY:RESET:');
    assert.equal((await api('/auth/verify-otp', {
      method: 'POST',
      body: { email: 'ana.t19@uamv.edu.ni', otp: anaResetOtp.code },
    })).status, 200);
    assert.equal((await api('/auth/reset-password', {
      method: 'POST',
      body: { email: 'ana.t19@uamv.edu.ni', token: anaResetOtp.code, newPassword: 'NuevaClaveT19!2026' },
    })).status, 200);
    const revokedRes = await api('/auth/me', { token: anaToken });
    assert.equal(revokedRes.status, 401);
    assert.equal(revokedRes.body.code, 'SESSION_REVOKED');
    const anaFreshToken = (await api('/auth/login', {
      method: 'POST',
      body: { cif: '00123456', password: 'NuevaClaveT19!2026' },
    })).body.data.token;

    // Recuperación en cuenta histórica @uamv.edu.ni
    assert.equal((await api('/auth/forgot-password', { method: 'POST', body: { email: 'historica@uamv.edu.ni' } })).status, 200);
    const legacyReset = await readOtp('historica@uamv.edu.ni', 'SECURITY:RESET:');
    assert.equal((await api('/auth/reset-password', {
      method: 'POST',
      body: { email: 'historica@uamv.edu.ni', token: legacyReset.code, newPassword: 'HistoricaNueva!2026' },
    })).status, 200);
    assert.equal((await api('/auth/me', { token: legacyToken })).status, 401);
    const legacyFreshToken = (await api('/auth/login', {
      method: 'POST',
      body: { email: 'historica@uamv.edu.ni', password: 'HistoricaNueva!2026' },
    })).body.data.token;

    // Aislamiento de cuentas entre Ana y María
    const mariaToken = (await api('/auth/login', {
      method: 'POST',
      body: { email: 'maria.t19@uamv.edu.ni', password: baseReg.password },
    })).body.data.token;
    assert.equal((await api('/auth/me', { token: anaFreshToken })).body.data.email, 'ana.t19@uamv.edu.ni');
    assert.equal((await api('/auth/me', { token: mariaToken })).body.data.email, 'maria.t19@uamv.edu.ni');

    // #29–#36: Preservación de carrera, multicarrera (T05), calificaciones (T06), consentimientos, CV, postulaciones, pasantías (T07) e historial de egreso
    const anaEnrollments = await api('/profile/student/academic-enrollments', { token: anaFreshToken });
    assert.equal(anaEnrollments.status, 200);
    assert.equal(anaEnrollments.body.data.status, 'VERIFIED');
    assert.equal(anaEnrollments.body.data.enrollments.length, 2);
    const activeEnrollment = anaEnrollments.body.data.enrollments.find((e) => e.programCode === 'SIS-01');
    assert.ok(activeEnrollment);

    // Subir CV para Ana y postular a pasantía y vacante
    const anaCvBytes = makePdf();
    const cvForm = new FormData();
    cvForm.set('cv', new Blob([anaCvBytes], { type: 'application/pdf' }), 'ana-t19.pdf');
    const cvUpload = await fetch(`${baseUrl}/profile/student/cv`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${anaFreshToken}` },
      body: cvForm,
    });
    assert.equal(cvUpload.status, 200);
    const anaProfile = await api('/profile/student', { token: anaFreshToken });
    assert.equal(anaProfile.body.data.cif, '00123456');
    assert.ok(anaProfile.body.data.currentCvDocumentId);

    const classifyInternship = await api(`/admin/internship-classifications/${internshipOffer.version.id}`, {
      method: 'PUT',
      token: adminToken,
      body: { kind: 'CURRICULAR', reason: 'Plan sintético T19' },
    });
    assert.equal(classifyInternship.status, 200, JSON.stringify(classifyInternship.body));

    const applyInternship = await api(`/participants/jobs/${internshipOffer.job.id}/apply`, {
      method: 'POST',
      token: anaFreshToken,
      body: {
        idempotencyId: crypto.randomUUID(),
        jobVersionId: internshipOffer.version.id,
        cvDocumentId: anaProfile.body.data.currentCvDocumentId,
        internshipEnrollmentId: activeEnrollment.id,
      },
    });
    assert.equal(applyInternship.status, 201, JSON.stringify(applyInternship.body));
    const appId = applyInternship.body.data.applicationId;
    assert.ok(appId, 'applyInternship debe devolver applicationId');

    // Consentimiento de calificación (#32 y #31)
    const grantConsent = await api(
      `/profile/student/academic-enrollments/${activeEnrollment.id}/grade-consents/${appId}`,
      { method: 'PUT', token: anaFreshToken, body: { granted: true } },
    );
    assert.equal(grantConsent.status, 200, JSON.stringify(grantConsent.body));
    const gradeQuery = await api(`/company/jobs/${internshipOffer.job.id}/academic-grades/query`, {
      method: 'POST',
      token: companyToken,
      body: { applicationIds: [appId] },
    });
    assert.equal(gradeQuery.status, 200, JSON.stringify(gradeQuery.body));
    assert.equal(gradeQuery.body.data.rows.length, 1);
    assert.equal(gradeQuery.body.data.rows[0].value, '92.5');

    // Aceptar pasantía (PENDING -> REVIEWING -> ACCEPTED) -> crea InternshipPlacement (#35)
    const reviewApp = await api(`/company/applications/${appId}/status`, {
      method: 'PATCH',
      token: companyToken,
      body: { status: 'REVIEWING' },
    });
    assert.equal(reviewApp.status, 200, JSON.stringify(reviewApp.body));
    const acceptApp = await api(`/company/applications/${appId}/status`, {
      method: 'PATCH',
      token: companyToken,
      body: { status: 'ACCEPTED' },
    });
    assert.equal(acceptApp.status, 200, JSON.stringify(acceptApp.body));
    const placement = await db.internshipPlacement.findUnique({ where: { applicationId: appId } });
    assert.ok(placement);

    // Verificar cuenta histórica conserva CIF, CV y postulación (#33, #34, #44)
    const legacyApps = await api('/participants/applications', { token: legacyFreshToken });
    assert.equal(legacyApps.status, 200);
    assert.equal(legacyApps.body.data.length, 1);
    const legacyEnrollments = await api('/profile/student/academic-enrollments', { token: legacyFreshToken });
    assert.equal(legacyEnrollments.body.data.status, 'VERIFIED');

    // Egresado Luis (@uamv.edu.ni) preserva estado PENDING hasta decisión administrativa EV_ID_02
    const luisUser = await db.user.findUnique({ where: { email: 'luis.t19@uamv.edu.ni' } });
    assert.equal(luisUser.approvalStatus, 'PENDING');
    const approveLuis = await api(`/admin/alumni/${luisUser.id}/decision`, {
      method: 'PATCH',
      token: adminToken,
      body: { status: 'APPROVED', reason: 'Aprobado tras coincidencia en padrón institucional' },
    });
    assert.equal(approveLuis.status, 200);
    const luisEnrollments = await api('/profile/student/academic-enrollments', {
      token: (await api('/auth/login', {
        method: 'POST',
        body: { email: 'luis.t19@uamv.edu.ni', password: baseReg.password },
      })).body.data.token,
    });
    assert.equal(luisEnrollments.body.data.status, 'VERIFIED');
    assert.equal(luisEnrollments.body.data.enrollments[0].academicStatus, 'ALUMNI');

    // #15: Web Admin consulta participantes por correo y CIF e identifica correctamente sin falsos positivos
    const adminByMail = await api('/admin/participants?search=ana.t19@uamv.edu.ni', { token: adminToken });
    assert.equal(adminByMail.status, 200);
    assert.equal(adminByMail.body.data.length, 1);
    assert.equal(adminByMail.body.data[0].studentProfile.cif, '00123456');
    assert.equal(adminByMail.body.data[0].institutionalMatch, true);

    const adminByCif = await api('/admin/participants?search=00887767', { token: adminToken });
    assert.equal(adminByCif.status, 200);
    assert.equal(adminByCif.body.data[0].institutionalMatch, false);

    const adminRoster = await api('/admin/institutional-records?search=00123456&includeAcademic=true', { token: adminToken });
    assert.equal(adminRoster.status, 200);
    assert.equal(adminRoster.body.data.records[0].institutionalEmail, 'ana.t19@uamv.edu.ni');
    assert.equal(adminRoster.body.data.records[0].enrollments.length, 2);

    // Concurrencia real en registro del mismo CIF y del mismo correo (variante mayúsculas)
    const [cifRaceA, cifRaceB] = await Promise.all([
      api('/auth/register/student', { method: 'POST', body: { ...baseReg, cif: '00123462', email: 'diego.t19@uamv.edu.ni', role: 'STUDENT' } }),
      api('/auth/register/student', { method: 'POST', body: { ...baseReg, cif: '00123462', email: 'diego.t19@uamv.edu.ni', role: 'STUDENT' } }),
    ]);
    const cifStatuses = [cifRaceA.status, cifRaceB.status].sort((a, b) => a - b);
    assert.equal(cifStatuses[0], 201);
    assert.ok([400, 409].includes(cifStatuses[1]), `Estado inesperado en concurrencia CIF: ${cifStatuses[1]}`);
    assert.equal(await db.studentProfile.count({ where: { cif: '00123462' } }), 1);

    const [mailRaceA, mailRaceB] = await Promise.all([
      api('/auth/register/student', { method: 'POST', body: { ...baseReg, cif: '00123463', email: 'nadia.t19@uamv.edu.ni', role: 'STUDENT' } }),
      api('/auth/register/student', { method: 'POST', body: { ...baseReg, cif: '00123463', email: 'NADIA.T19@UAMV.EDU.NI', role: 'STUDENT' } }),
    ]);
    const mailStatuses = [mailRaceA.status, mailRaceB.status].sort((a, b) => a - b);
    assert.equal(mailStatuses[0], 201);
    assert.ok([400, 409].includes(mailStatuses[1]), `Estado inesperado en concurrencia: ${mailStatuses[1]}`);
    assert.equal(await db.user.count({ where: { email: 'nadia.t19@uamv.edu.ni' } }), 1);

    // Notificaciones y correos en transporte simulado (0 envíos reales a SMTP externo)
    const sentMessages = [];
    const simMailer = createMailer({
      env: { MAIL_MODE: 'local', MAIL_FROM: 'uam-sim@example.invalid' },
      createTransport: () => ({
        sendMail: async (message) => {
          sentMessages.push(message);
          return { messageId: `sim-${sentMessages.length}` };
        },
      }),
    });
    const outbox = createNotificationOutboxService({ db, mailer: simMailer });
    const anaUser = await db.user.findUnique({ where: { email: 'ana.t19@uamv.edu.ni' } });
    await outbox.enqueueNotification(db, {
      eventKey: `T19_APP_STATUS:${appId}`,
      userId: anaUser.id,
      type: 'APPLICATION_STATUS',
      sendEmail: true,
      emailSubject: 'Actualización de tu postulación | UAM Connect',
      message: 'Tu postulación fue aceptada.',
    });
    const flushResults = await outbox.flushPendingEmails(25);
    assert.ok(flushResults.some((item) => item.status === 'SENT'));
    assert.ok(sentMessages.some((m) => m.to === 'ana.t19@uamv.edu.ni'));
    assert.ok(!sentMessages.some((m) => (m.attachments || []).some((a) => /\.pdf$/i.test(a.filename || ''))));
  });
}
