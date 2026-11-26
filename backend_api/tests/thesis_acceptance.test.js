'use strict';

/**
 * tests/thesis_acceptance.test.js
 * Suite automatizada de pruebas de aceptación e invariantes de la tesis UAM Connect:
 * Cubre CP-01 a CP-16, CP-23 y los 15 eventos cerrados de auditoría (Tabla C4).
 */

const gated = process.env.RUN_DATABASE_TESTS === '1';
if (!gated) { require('node:test')('Aceptación SQL requiere runner aislado', {skip:true},()=>{}); }
else {
const target = new URL(process.env.TEST_DATABASE_URL || 'invalid:');
if (!['127.0.0.1','localhost'].includes(target.hostname) || !target.pathname.startsWith('/uam_test_')) throw new Error('Se requiere BD local desechable uam_test_.');
process.env.DATABASE_URL=process.env.TEST_DATABASE_URL;
process.env.NODE_ENV='test';process.env.MAIL_MODE='disabled';
process.env.JWT_SECRET='uam_test_jwt_secret_key_2026_secure';process.env.OTP_SECRET=require('node:crypto').randomBytes(32).toString('hex');
process.env.AUTH_RATE_LIMIT_MAX='10000';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { fixtureAccess } = require('./fixtures/accessSession.cjs');
const crypto=require('node:crypto');

const tempCvDir = fs.mkdtempSync(path.join(os.tmpdir(), 'uam_cv_test_'));
const tempRosterDir = fs.mkdtempSync(path.join(os.tmpdir(), 'uam_roster_test_'));
process.env.INSTITUTIONAL_ROSTER_DIR=tempRosterDir;
process.env.CV_LOCAL_DIR = tempCvDir;

const prisma = require('../src/config/prisma');
const app = require('../src/index');

// Desactivar envío SMTP real durante pruebas automatizadas para ejecución determinista y rápida
process.env.SMTP_USER = '';
process.env.SMTP_PASS = '';

let server;
let baseUrl;
let adminToken;
let adminUser;
let companyToken;
let companyProfile;
let studentToken;
let studentUser;
let alumniToken;
let alumniUser;
let publishedJobId;
let version1Id;
let version2Id;
let studentAppId;

const makeValidPdfBuffer = require('./corePdfFixture');
const ExcelJS = require('exceljs');
const {decryptSecurityMail}=require('../src/services/securityChallengeService');
const rosterRows=new Map();
async function verifyMailbox(email){
 const user=await prisma.user.findUnique({where:{email}});
 const c=await prisma.emailVerificationChallenge.findUnique({where:{userId:user.id}});
 const n=await prisma.notification.findFirst({where:{userId:user.id,channel:'EMAIL',type:'SECURITY'},orderBy:{createdAt:'desc'}});
 const code=decryptSecurityMail(n.metadata.securityPayload).code;
 const r=await apiFetch('/auth/email-verification/confirm',{method:'POST',body:{requestId:c.id,code,reviewRegistration:true}});
 assert.equal(r.status,200,JSON.stringify(r.data));
 const reviewToken=r.data.data.reviewToken;
 assert.ok(reviewToken);
 const pendingLogin=await apiFetch('/auth/login',{method:'POST',body:{email,password:'Password123!'}});
 assert.equal(pendingLogin.data.data.requiresRegistrationReview,true);
 assert.equal(pendingLogin.data.data.user.canApply,false);
 const profile=await apiFetch('/auth/registration-review',{token:reviewToken});
 assert.equal(profile.status,200,JSON.stringify(profile.data));
 const p=profile.data.data;
 const completion=await apiFetch('/auth/registration-review',{method:'PUT',token:reviewToken,body:{firstName:p.firstName,lastName:p.lastName,major:p.major,gender:p.gender,graduationYear:p.graduationYear}});
 assert.equal(completion.status,200,JSON.stringify(completion.data));
}

const apiFetch = async (endpoint, { method = 'GET', token = null, body = null, headers = {} } = {}) => {
  if(endpoint.startsWith('/auth/register/'))body={...body,consentAccepted:true,consentVersion:'pilot-2026-10-24'};
  if(endpoint==='/admin/institutional-records/import' && body?.records){
    for(const row of body.records)rosterRows.set(row.cif,row);
    const workbook=new ExcelJS.Workbook();const sheet=workbook.addWorksheet('Padron');
    const headers=['cif','academicStatus','fullName','email','career','active','graduationYear','gender','faculty'];sheet.addRow(headers);
    for(const r of rosterRows.values())sheet.addRow([r.cif,r.academicStatus,r.fullName,r.email,r.career,r.isActive??true,2026,'No especificado','Ingeniería']);
    body=new FormData();body.append('file',new Blob([await workbook.xlsx.writeBuffer()]),'padron.xlsx');
  }
  if(/^\/admin\/jobs\/[^/]+\/status$/.test(endpoint)&&body?.status!=='ARCHIVED'){
    const event=await prisma.jobEvent.findFirst({where:{jobId:endpoint.split('/')[3],eventType:'EV_JOB_02'},orderBy:{createdAt:'desc'}});
    body={...body,reviewRequestEventId:body?.reviewRequestEventId||event?.id};
  }
  if(endpoint.endsWith('/apply')){
    const user=jwt.decode(token);const profile=await prisma.studentProfile.findUnique({where:{userId:user.userId}});
    if(body instanceof FormData){body.set('idempotencyId',crypto.randomUUID());}
    else body={...body,idempotencyId:body?.idempotencyId||crypto.randomUUID(),cvDocumentId:profile?.currentCvDocumentId};
  }
  const reqHeaders = { ...headers };
  if (token) reqHeaders.Authorization = `Bearer ${token}`;

  let payload = body;
  if (body && !(body instanceof FormData) && typeof body === 'object' && !Buffer.isBuffer(body)) {
    reqHeaders['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }

  const res = await fetch(`${baseUrl}${endpoint}`, {
    method,
    headers: reqHeaders,
    body: payload,
  });

  const contentType = res.headers.get('content-type') || '';
  const data = contentType.includes('application/json')
    ? await res.json()
    : Buffer.from(await res.arrayBuffer());

  return { status: res.status, data, headers: res.headers };
};

const resetDatabase = async () => {
  await prisma.$executeRawUnsafe(`
    TRUNCATE TABLE
      "EmailVerificationChallenge", "FileUploadIntent", "ApplicationAttempt", "InstitutionalRosterVersion",
      "ApplicationEvent",
      "JobEvent",
      "ApprovalDecision",
      "ActivityLog",
      "Notification",
      "SavedJob",
      "Application",
      "JobVersion",
      "Job",
      "StudentExperienceProject",
      "StudentProfile",
      "CvDocument",
      "InstitutionalRecord",
      "CompanyProfile",
      "AdminProfile",
      "PasswordResetToken",
      "SystemSetting",
      "User"
    RESTART IDENTITY CASCADE;
  `);
};

test.before(async () => {
  await resetDatabase();

  // Crear usuario ADMIN semilla para las pruebas
  const passwordHash = await bcrypt.hash('AdminUam2026!', 10);
  adminUser = await prisma.user.create({
    data: {
      email: 'coordinacion@uamv.edu.ni',
      passwordHash,
      role: 'ADMIN',
      approvalStatus: 'APPROVED',
      verifiedAt: new Date(),
      adminProfile: {
        create: {
          firstName: 'Coordinación',
          lastName: 'UAM',
        },
      },
    },
  });

  adminToken = await fixtureAccess(prisma, adminUser);

  await new Promise((resolve) => {
    server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      baseUrl = `http://127.0.0.1:${addr.port}/api`;
      resolve();
    });
  });
});

test.after(async () => {
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  await prisma.$disconnect();
  fs.rmSync(tempCvDir, { recursive: true, force: true });
  fs.rmSync(tempRosterDir, { recursive: true, force: true });
});

test('CP-01 y CP-02: Importación de padrón institucional y validación de CIF / condición académica (EV_ID_01)', async () => {
  // 1. Importar padrón institucional con 1 estudiante activo y 1 egresado
  const importRes = await apiFetch('/admin/institutional-records/import', {
    method: 'POST',
    token: adminToken,
    body: {
      records: [
        {
          cif: '21010551',
          fullName: 'Ana Sofía Morales',
          email: 'asmorales@uamv.edu.ni',
          academicStatus: 'STUDENT',
          faculty: 'Ingeniería y Arquitectura',
          career: 'Ingeniería en Sistemas de Información',
          isActive: true,
          graduationYear: 2026,
        },
        {
          cif: '18020999',
          fullName: 'Carlos Eduardo Rivas',
          email: 'cerivas@uamv.edu.ni',
          academicStatus: 'ALUMNI',
          faculty: 'Ingeniería y Arquitectura',
          career: 'Ingeniería Industrial',
          isActive: true,
          graduationYear: 2023,
        },
      ],
    },
  });
  assert.equal(importRes.status, 200,JSON.stringify(importRes.data));
  assert.equal(importRes.data.data.recordCount, 2);
  assert.equal(await prisma.institutionalRecord.count(),0);

  // CP-01: CIF inexistente en padrón es rechazado
  const missingCifRes = await apiFetch('/auth/register/student', {
    method: 'POST',
    body: {
      email: 'noexiste@uamv.edu.ni',
      password: 'Password123!',
      cif: '99999999',
      firstName: 'Pedro',
      lastName: 'Pérez',
      major: 'Ingeniería en Sistemas de Información',
      role: 'STUDENT',
    },
  });
  assert.equal(missingCifRes.status, 400);
  assert.equal(missingCifRes.data.code, 'INSTITUTIONAL_RECORD_NOT_FOUND');

  // CP-02: CIF registrado como ALUMNI intentando registrarse como STUDENT es rechazado por discrepancia
  const mismatchRes = await apiFetch('/auth/register/student', {
    method: 'POST',
    body: {
      email: 'cerivas@uamv.edu.ni',
      password: 'Password123!',
      cif: '18020999',
      firstName: 'Carlos',
      lastName: 'Rivas',
      major: 'Ingeniería Industrial',
      role: 'STUDENT',
    },
  });
  assert.equal(mismatchRes.status, 400);
  assert.equal(mismatchRes.data.code, 'INSTITUTIONAL_RECORD_MISMATCH');

  // Registro válido de estudiante activo (sin gender ni graduationYear obligatorios -> RF-01)
  const validStudentRes = await apiFetch('/auth/register/student', {
    method: 'POST',
    body: {
      email: 'asmorales@uamv.edu.ni',
      password: 'Password123!',
      cif: '21010551',
      firstName: 'Ana Sofía',
      lastName: 'Morales',
      major: 'Ingeniería en Sistemas de Información',
      role: 'STUDENT',
    },
  });
  assert.equal(validStudentRes.status, 201);
  assert.equal(validStudentRes.data.data.approvalStatus, 'PENDING');
  assert.equal(validStudentRes.data.data.verified, false);
  await verifyMailbox('asmorales@uamv.edu.ni');

  const loginRes = await apiFetch('/auth/login', {
    method: 'POST',
    body: { email: 'asmorales@uamv.edu.ni', password: 'Password123!' },
  });
  assert.equal(loginRes.status, 200);
  assert.equal(loginRes.data.data.user.canApply, true);
  studentToken = loginRes.data.data.token;
  studentUser = loginRes.data.data.user;

  // Subir CV válido para la estudiante
  const form = new FormData();
  form.append(
    'cv',
    new Blob([makeValidPdfBuffer('CV Inicial Perfil Ana')], { type: 'application/pdf' }),
    'cv_ana_perfil.pdf',
  );
  const cvRes = await apiFetch('/profile/student/cv', {
    method: 'PATCH',
    token: studentToken,
    body: form,
  });
  assert.equal(cvRes.status, 200);
});

test('CP-03: Egresado (ALUMNI) nace en PENDING y no puede postular hasta aprobación EV_ID_02', async () => {
  const regAlumniRes = await apiFetch('/auth/register/student', {
    method: 'POST',
    body: {
      email: 'cerivas@uamv.edu.ni',
      password: 'Password123!',
      cif: '18020999',
      firstName: 'Carlos Eduardo',
      lastName: 'Rivas',
      major: 'Ingeniería Industrial',
      role: 'ALUMNI',
    },
  });
  assert.equal(regAlumniRes.status, 201);
  assert.equal(regAlumniRes.data.data.approvalStatus, 'PENDING');

  await verifyMailbox('cerivas@uamv.edu.ni');
  const loginAlumni = await apiFetch('/auth/login', {
    method: 'POST',
    body: { email: 'cerivas@uamv.edu.ni', password: 'Password123!' },
  });
  assert.equal(loginAlumni.status, 200);
  assert.equal(loginAlumni.data.data.user.canApply, false);
  alumniToken = loginAlumni.data.data.token;
  alumniUser = loginAlumni.data.data.user;

  // Subir CV de egresado
  const form = new FormData();
  form.append(
    'cv',
    new Blob([makeValidPdfBuffer('CV Egresado Carlos')], { type: 'application/pdf' }),
    'cv_carlos.pdf',
  );
  const cvRes = await apiFetch('/profile/student/cv', {
    method: 'PATCH',
    token: alumniToken,
    body: form,
  });
  assert.equal(cvRes.status, 200);
});

test('CP-04, CP-05, CP-06 y EV_CO_01: Validación de empresa, campos obligatorios P2, bloqueo en revisión y publicación v1', async () => {
  // Registrar dos empresas: una para rechazar sin/con motivo y otra para aprobar
  const compRejectReg = await apiFetch('/auth/register/company', {
    method: 'POST',
    body: {
      email: 'rechazo@empresa.com',
      companyName: 'Empresa Incompleta S.A.',
      contactName: 'Roberto Gómez',
      nif: 'J0310000999999',
      sector: 'Comercio',
      phone: '2222-3333',
      recruiterAcademicLevel: 'OTHER', recruiterJobTitle: 'Responsable de talento QA', corporatePhone: '22550000',
      location: 'Managua',
      officeAddress: 'Km 5 Carretera a Masaya',
    },
  });
  assert.equal(compRejectReg.status, 201);

  const compApproveReg = await apiFetch('/auth/register/company', {
    method: 'POST',
    body: {
      email: 'talento@lafise.com',
      companyName: 'Grupo Financiero LAFISE',
      contactName: 'María Fernanda Solís',
      nif: 'J0310000111111',
      sector: 'Banca y Tecnología',
      phone: '2255-8888',
      recruiterAcademicLevel: 'OTHER', recruiterJobTitle: 'Responsable de talento QA', corporatePhone: '22550000',
      location: 'Managua',
      officeAddress: 'Centro Financiero LAFISE, Carretera a Masaya',
    },
  });
  assert.equal(compApproveReg.status, 201);

  const pendingCompaniesRes = await apiFetch('/admin/companies/pending', {
    token: adminToken,
  });
  assert.equal(pendingCompaniesRes.status, 200);
  const toReject = pendingCompaniesRes.data.data.find((c) => c.companyName.includes('Incompleta'));
  const toApprove = pendingCompaniesRes.data.data.find((c) => c.companyName.includes('LAFISE'));

  // CP-04: Rechazar empresa sin motivo falla con 400
  const badRejectRes = await apiFetch(`/admin/companies/${toReject.id}/reject`, {
    method: 'PATCH',
    token: adminToken,
    body: { reason: '' },
  });
  assert.equal(badRejectRes.status, 400);

  // Rechazar empresa con motivo válido genera EV_CO_01
  const okRejectRes = await apiFetch(`/admin/companies/${toReject.id}/reject`, {
    method: 'PATCH',
    token: adminToken,
    body: { reason: 'RUC/NIF no verificable en registro mercantil.' },
  });
  assert.equal(okRejectRes.status, 200);

  // Aprobar empresa LAFISE genera EV_CO_01
  const approveCompRes = await apiFetch(`/admin/companies/${toApprove.id}/approve`, {
    method: 'PATCH',
    token: adminToken,
    body: {},
  });
  assert.equal(approveCompRes.status, 200);
  companyProfile = toApprove;

  const credentials=await prisma.notification.findFirst({where:{userId:toApprove.user.id,channel:'EMAIL',type:'COMPANY_APPROVAL',eventKey:{startsWith:'EV_CO_01:'}}});
  const tempPassword=decryptSecurityMail(credentials.metadata.securityPayload).text.match(/Contraseña temporal: (.+?)\. Debes/)[1];
  const initialLogin=await apiFetch('/auth/login',{method:'POST',body:{email:toApprove.user.email,password:tempPassword}});
  assert.equal(initialLogin.status,200);
  const blocked=await apiFetch('/company/jobs',{token:initialLogin.data.data.token});assert.equal(blocked.status,403);
  const changed=await apiFetch('/auth/change-password',{method:'PATCH',token:initialLogin.data.data.token,body:{newPassword:'EmpresaNueva2026!'}});assert.equal(changed.status,200);
  assert.equal((await apiFetch('/auth/me',{token:initialLogin.data.data.token})).status,401);
  const freshLogin=await apiFetch('/auth/login',{method:'POST',body:{email:toApprove.user.email,password:'EmpresaNueva2026!'}});
  companyToken=freshLogin.data.data.token;

  // CP-04: Intentar enviar una vacante sin schedule ni benefitsConditions falla con 400 (RN-10)
  const incompleteJobRes = await apiFetch('/company/jobs', {
    method: 'POST',
    token: companyToken,
    body: {
      title: 'Desarrollador Backend Jr',
      description: 'Desarrollo de APIs en Node.js y PostgreSQL.',
      requirements: 'Node.js, SQL, Git',
      opportunityType: 'VACANCY',
      modality: 'HYBRID',
      location: 'Managua',
      targetCareers: ['Ingeniería en Sistemas de Información'],
    },
  });
  assert.equal(incompleteJobRes.status, 400);

  // Crear borrador primero (EV_JOB_01) y luego enviarlo a revisión con los 6 grupos P2 (EV_JOB_02)
  const draftRes = await apiFetch('/company/jobs/drafts', {
    method: 'POST',
    token: companyToken,
    body: {
      title: 'Ingeniero de Software Fullstack Jr (v1)',
      description: 'Participación en proyectos de banca digital con Node.js, React y PostgreSQL.',
      requirements: 'Node.js, TypeScript, PostgreSQL, Git, Inglés intermedio',
      sector: 'Tecnología Financiera',
      opportunityType: 'VACANCY',
      modality: 'HYBRID',
      location: 'Managua',
      targetCareers: ['Ingeniería en Sistemas de Información'],
      schedule: 'Lunes a Viernes, 8:00 a.m. - 5:00 p.m.',
      contactDetails: 'talento@lafise.com',
      benefitsConditions: 'Seguro médico privado, estipendio competitivo y plan de carrera.',
      applicationDeadline: new Date(Date.now() + 15 * 24 * 60 * 60 * 1000).toISOString(),
      slotsAvailable: 2,
      applicationLimit: 10,
    },
  });
  assert.equal(draftRes.status, 200);
  publishedJobId = draftRes.data.data.jobId;

  // Enviar borrador a revisión (EV_JOB_02)
  const submitRes = await apiFetch(`/company/jobs/${publishedJobId}/submit`, {
    method: 'POST',
    token: companyToken,
    body: {},
  });
  assert.equal(submitRes.status, 200);
  assert.equal(submitRes.data.data.status, 'PENDING_APPROVAL');

  // CP-05: Intentar editar la oferta mientras está en PENDING_APPROVAL falla con 409 (CA-04)
  const editLockedRes = await apiFetch('/company/jobs/drafts', {
    method: 'POST',
    token: companyToken,
    body: {
      jobId: publishedJobId,
      title: 'Intento de edición prohibido en revisión',
    },
  });
  assert.equal(editLockedRes.status, 409);
  assert.equal(editLockedRes.data.code, 'JOB_LOCKED_IN_REVIEW');

  const stale=await apiFetch(`/admin/jobs/${publishedJobId}/status`,{method:'PATCH',token:adminToken,body:{status:'OPEN',reviewRequestEventId:crypto.randomUUID()}});assert.equal(stale.status,409);assert.equal(await prisma.jobVersion.count({where:{jobId:publishedJobId}}),0);
  // CP-06: Admin aprueba la oferta -> crea ApprovalDecision (EV_JOB_03) y JobVersion v1 (EV_JOB_04)
  const approveJobRes = await apiFetch(`/admin/jobs/${publishedJobId}/status`, {
    method: 'PATCH',
    token: adminToken,
    body: { status: 'OPEN' },
  });
  assert.equal(approveJobRes.status, 200);
  assert.equal(approveJobRes.data.data.versionNumber, 1);
  version1Id = approveJobRes.data.data.currentVersionId;
  assert.ok(version1Id);
  const repeated=await apiFetch(`/admin/jobs/${publishedJobId}/status`,{method:'PATCH',token:adminToken,body:{status:'OPEN'}});assert.equal(repeated.status,409);assert.equal(await prisma.approvalDecision.count({where:{jobId:publishedJobId}}),1);
});

test('CP-08 y CP-16: filtros combinados y autenticación en listado real',async()=>{
 const filter='?page=1&limit=1&modality=HYBRID&opportunityType=VACANCY&career='+encodeURIComponent('Ingeniería en Sistemas de Información')+'&search='+encodeURIComponent('Software');
 const result=await apiFetch('/participants/jobs'+filter,{token:studentToken});assert.equal(result.status,200);assert.equal(result.data.data.jobs.length,1);assert.equal(result.data.data.jobs[0].id,publishedJobId);assert.equal(result.data.data.jobs[0].jobVersionId,version1Id);
 const none=await apiFetch('/participants/jobs?modality=HYBRID&opportunityType=INTERNSHIP',{token:studentToken});assert.equal(none.status,200);assert.equal(none.data.data.jobs.length,0);
 assert.equal((await apiFetch('/participants/jobs')).status,401);
});

test('CP-03 (continuación), CP-14 y CP-23: Bloqueo de egresado pendiente, limpieza de archivo huérfano tras rollback y postulación idempotente', async () => {
  // CP-03: Egresado en estado PENDING intenta postularse y recibe 403 PARTICIPANT_NOT_ENABLED
  const blockedAlumniApply = await apiFetch(`/participants/jobs/${publishedJobId}/apply`, {
    method: 'POST',
    token: alumniToken,
    body: { jobVersionId: version1Id },
  });
  assert.equal(blockedAlumniApply.status, 403);
  assert.equal(blockedAlumniApply.data.code, 'PARTICIPANT_NOT_ENABLED');

  // Admin aprueba al egresado por lote (EV_ID_02)
  const batchApproveRes = await apiFetch('/admin/alumni/batch-approve', {
    method: 'POST',
    token: adminToken,
    body: {
      userIds: [alumniUser.id],
      status: 'APPROVED',
      reason: 'Verificación de título en registro académico UAM.',
    },
  });
  assert.equal(batchApproveRes.status, 200);
  assert.equal(batchApproveRes.data.data.processedCount, 1);

  // CP-14: Simular fallo en applyToJob después de subir un PDF nuevo -> verifica rollback total y 0 archivos huérfanos
  const filesBefore = fs.readdirSync(tempCvDir).length;
  const docsBefore = await prisma.cvDocument.count();

  const failForm = new FormData();
  failForm.append('jobVersionId', version1Id);
  failForm.append(
    'cv',
    new Blob([makeValidPdfBuffer('CV Fallo Transaccional CP-14')], { type: 'application/pdf' }),
    'cv_rollback_cp14.pdf',
  );

  await prisma.$executeRawUnsafe(`CREATE OR REPLACE FUNCTION uam_test_deny_apply() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'Fallo SQL de prueba tras almacenar PDF'; END; $$`);
  await prisma.$executeRawUnsafe(`CREATE TRIGGER uam_test_deny_apply BEFORE INSERT ON "Application" FOR EACH ROW EXECUTE FUNCTION uam_test_deny_apply()`);
  const simulatedFailRes = await apiFetch(`/participants/jobs/${publishedJobId}/apply`, {
    method: 'POST',
    token: studentToken,
    headers: { 'x-simulate-apply-failure': 'true' },
    body: failForm,
  });
  await prisma.$executeRawUnsafe('DROP TRIGGER uam_test_deny_apply ON "Application"');
  await prisma.$executeRawUnsafe('DROP FUNCTION uam_test_deny_apply()');
  assert.equal(simulatedFailRes.status, 500);

  const filesAfter = fs.readdirSync(tempCvDir).length;
  const docsAfter = await prisma.cvDocument.count();
  assert.equal(docsAfter, docsBefore, 'No debe quedar ningún CvDocument huérfano en BD tras rollback');
  assert.equal(filesAfter, filesBefore, 'No debe quedar ningún archivo PDF huérfano en disco tras rollback');

  // CP-23: Postulación exitosa con idempotencyId y repetición idempotente sin duplicados (EV_APP_01)
  const idempotencyKey = crypto.randomUUID();
  const applyRes1 = await apiFetch(`/participants/jobs/${publishedJobId}/apply`, {
    method: 'POST',
    token: studentToken,
    body: {
      jobVersionId: version1Id,
      idempotencyId: idempotencyKey,
    },
  });
  assert.equal(applyRes1.status, 201);
  studentAppId = applyRes1.data.data.applicationId;
  assert.equal(applyRes1.data.data.jobVersionId, version1Id);

  const applyReplay = await apiFetch(`/participants/jobs/${publishedJobId}/apply`, {
    method: 'POST',
    token: studentToken,
    body: {
      jobVersionId: version1Id,
      idempotencyId: idempotencyKey,
    },
  });
  assert.equal(applyReplay.status, 200);
  assert.equal(applyReplay.data.data.applicationId, studentAppId);
  assert.equal(applyReplay.data.data.idempotentReplay, true);
});

test('CP-13 y RN-09: Reemplazo de CV en PENDING (EV_APP_04), inmutabilidad del CV ante cambios de perfil y bloqueo en REVIEWING', async () => {
  // Estudiante reemplaza el CV de su postulación mientras está en PENDING (EV_APP_04)
  const replaceForm = new FormData();
  replaceForm.append(
    'cv',
    new Blob([makeValidPdfBuffer('CV Reemplazado Especifico Para Vacante')], {
      type: 'application/pdf',
    }),
    'cv_ana_especifico_v2.pdf',
  );

  const replaceRes = await apiFetch(`/participants/applications/${studentAppId}/cv`, {
    method: 'PATCH',
    token: studentToken,
    body: replaceForm,
  });
  assert.equal(replaceRes.status, 200);
  const replacedCvDocId = replaceRes.data.data.cvDocumentId;
  const replacedCvUrl = replaceRes.data.data.appliedCvUrl;
  assert.ok(replacedCvDocId);

  // RN-09: La estudiante sube un nuevo CV a su perfil general y luego elimina el CV de su perfil;
  // la postulación ya enviada DEBE conservar intacto su CvDocument (`replacedCvDocId`) y archivo físico.
  const profileNewCvForm = new FormData();
  profileNewCvForm.append(
    'cv',
    new Blob([makeValidPdfBuffer('CV Nuevo de Perfil General')], { type: 'application/pdf' }),
    'cv_ana_perfil_nuevo.pdf',
  );
  const upProfRes = await apiFetch('/profile/student/cv', {
    method: 'PATCH',
    token: studentToken,
    body: profileNewCvForm,
  });
  assert.equal(upProfRes.status, 200);

  const delProfRes = await apiFetch('/profile/student/cv', {
    method: 'DELETE',
    token: studentToken,
  });
  assert.equal(delProfRes.status, 200);

  const appInDb = await prisma.application.findUnique({
    where: { id: studentAppId },
  });
  assert.equal(appInDb.cvDocumentId, replacedCvDocId);
  assert.equal(replacedCvUrl, `/api/participants/applications/${studentAppId}/cv`);
  const replacedDoc = await prisma.cvDocument.findUnique({ where: { id: replacedCvDocId } });
  assert.ok(replacedDoc?.storageKey);
  assert.equal(appInDb.appliedCvUrl, replacedDoc.storageKey);

  // Verificar que la empresa puede seguir descargando el PDF inmutable de la postulación
  const companyDownloadCv = await apiFetch(`/company/applications/${studentAppId}/cv`, {
    token: companyToken,
  });
  assert.equal(companyDownloadCv.status, 200);
});

test('CP-12: Máquina de estados de postulación de dos pasos (prohibido PENDING -> REJECTED e INTERVIEW; obligatorio REVIEWING -> ACCEPTED/REJECTED, EV_APP_02)', async () => {
  // 1. Intento de paso directo PENDING -> REJECTED es bloqueado con 409 (RN-05, CA-06)
  const directRejectRes = await apiFetch(`/company/applications/${studentAppId}/status`, {
    method: 'PATCH',
    token: companyToken,
    body: { status: 'REJECTED' },
  });
  assert.equal(directRejectRes.status, 409);
  assert.equal(directRejectRes.data.code, 'INVALID_STATUS_TRANSITION');

  // 2. Intento de usar el estado eliminado INTERVIEW es rechazado con 400
  const interviewRes = await apiFetch(`/company/applications/${studentAppId}/status`, {
    method: 'PATCH',
    token: companyToken,
    body: { status: 'INTERVIEW' },
  });
  assert.equal(interviewRes.status, 400);

  // 3. Paso válido PENDING -> REVIEWING (EV_APP_02)
  const toReviewingRes = await apiFetch(`/company/applications/${studentAppId}/status`, {
    method: 'PATCH',
    token: companyToken,
    body: { status: 'REVIEWING' },
  });
  assert.equal(toReviewingRes.status, 200);
  assert.equal(toReviewingRes.data.data.application.status, 'REVIEWING');

  // CP-13: Una vez en REVIEWING, el participante NO puede reemplazar el CV ni retirar la postulación (409)
  const blockedReplaceForm = new FormData();
  blockedReplaceForm.append(
    'cv',
    new Blob([makeValidPdfBuffer('CV Tardio')], { type: 'application/pdf' }),
    'tardio.pdf',
  );
  const lateReplaceRes = await apiFetch(`/participants/applications/${studentAppId}/cv`, {
    method: 'PATCH',
    token: studentToken,
    body: blockedReplaceForm,
  });
  assert.equal(lateReplaceRes.status, 409);

  const lateWithdrawRes = await apiFetch(`/participants/applications/${studentAppId}/withdraw`, {
    method: 'PATCH',
    token: studentToken,
    body: { confirmPermanentWithdrawal: true },
  });
  assert.equal(lateWithdrawRes.status, 409);

  // 4. Paso válido REVIEWING -> ACCEPTED (EV_APP_02)
  const toAcceptedRes = await apiFetch(`/company/applications/${studentAppId}/status`, {
    method: 'PATCH',
    token: companyToken,
    body: { status: 'ACCEPTED' },
  });
  assert.equal(toAcceptedRes.status, 200);
  assert.equal(toAcceptedRes.data.data.application.status, 'ACCEPTED');
});

test('CP-07, CP-09, CP-10 y CP-11: Retiro permanente (WITHDRAWN, EV_APP_03), revisión material v2 (EV_JOB_05, EV_JOB_08, EV_JOB_04) y prohibición de re-postulación en v2', async () => {
  // Egresado habilitado se postula en la versión v1
  const alumniApplyRes = await apiFetch(`/participants/jobs/${publishedJobId}/apply`, {
    method: 'POST',
    token: alumniToken,
    body: { jobVersionId: version1Id },
  });
  assert.equal(alumniApplyRes.status, 201);
  const alumniAppId = alumniApplyRes.data.data.applicationId;

  // CP-10: Egresado retira voluntariamente su postulación mientras está en PENDING (EV_APP_03)
  const withdrawRes = await apiFetch(`/participants/applications/${alumniAppId}/withdraw`, {
    method: 'PATCH',
    token: alumniToken,
    body: { confirmPermanentWithdrawal: true },
  });
  assert.equal(withdrawRes.status, 200);
  assert.equal(withdrawRes.data.data.status, 'WITHDRAWN');

  // Intentar volver a postular en la misma versión v1 es rechazado con 409 PERMANENTLY_WITHDRAWN
  const reapplyV1Res = await apiFetch(`/participants/jobs/${publishedJobId}/apply`, {
    method: 'POST',
    token: alumniToken,
    body: { jobVersionId: version1Id },
  });
  assert.equal(reapplyV1Res.status, 409);
  assert.equal(reapplyV1Res.data.code, 'PERMANENTLY_WITHDRAWN');

  // El detalle público usa exclusivamente los datos aprobados de la v1.
  const beforeRevisionDetail = await apiFetch(`/participants/jobs/${publishedJobId}`, { token: studentToken });
  assert.equal(beforeRevisionDetail.status, 200);
  assert.equal(beforeRevisionDetail.data.data.schedule, 'Lunes a Viernes, 8:00 a.m. - 5:00 p.m.');
  assert.equal(beforeRevisionDetail.data.data.contactDetails, 'talento@lafise.com');
  assert.equal(beforeRevisionDetail.data.data.benefitsConditions, 'Seguro médico privado, estipendio competitivo y plan de carrera.');

  // CP-07: Empresa inicia revisión material de la oferta publicada (EV_JOB_05 -> PAUSED)
  const reviseRes = await apiFetch(`/company/jobs/${publishedJobId}/revise`, {
    method: 'POST',
    token: companyToken,
    body: { reason: 'Actualización de tecnologías y horario para versión 2.' },
  });
  assert.equal(reviseRes.status, 200);
  assert.equal(reviseRes.data.data.status, 'PAUSED');

  // Edita materialmente la oferta en PAUSED (EV_JOB_08)
  const editPausedRes = await apiFetch('/company/jobs/drafts', {
    method: 'POST',
    token: companyToken,
    body: {
      jobId: publishedJobId,
      title: 'Ingeniero de Software Fullstack Jr (v2 Actualizada)',
      schedule: 'Lunes a Viernes, 9:00 a.m. - 6:00 p.m. (Híbrido)',
      contactDetails: 'nuevo-contacto@example.invalid',
      benefitsConditions: 'Seguro actualizado y ayuda de transporte.',
    },
  });
  assert.equal(editPausedRes.status, 200);

  // Durante revisión la oferta está pausada y no se exponen sus cambios.
  const pendingDetail = await apiFetch(`/participants/jobs/${publishedJobId}`, { token: studentToken });
  assert.equal(pendingDetail.status, 404);
  const pendingJob = await prisma.job.findUnique({ where: { id: publishedJobId }, include: { currentVersion: true } });
  assert.equal(pendingJob.currentVersionId, version1Id);
  assert.equal(pendingJob.currentVersion.schedule, 'Lunes a Viernes, 8:00 a.m. - 5:00 p.m.');
  assert.equal(pendingJob.currentVersion.contactDetails, 'talento@lafise.com');
  assert.equal(pendingJob.currentVersion.benefitsConditions, 'Seguro médico privado, estipendio competitivo y plan de carrera.');

  // Intentar reanudar directamente a OPEN sin pasar por aprobación del admin tras cambios materiales falla con 409 (RN-11)
  const illegalResumeRes = await apiFetch(`/company/jobs/${publishedJobId}/status`, {
    method: 'PATCH',
    token: companyToken,
    body: { status: 'OPEN' },
  });
  assert.equal(illegalResumeRes.status, 409);
  assert.equal(illegalResumeRes.data.code, 'UNAPPROVED_MATERIAL_CHANGES');

  // Enviar a revisión para versión v2 (EV_JOB_02) y aprobar (EV_JOB_03 + EV_JOB_04)
  const submitV2Res = await apiFetch(`/company/jobs/${publishedJobId}/submit`, {
    method: 'POST',
    token: companyToken,
    body: {},
  });
  assert.equal(submitV2Res.status, 200);

  const approveV2Res = await apiFetch(`/admin/jobs/${publishedJobId}/status`, {
    method: 'PATCH',
    token: adminToken,
    body: { status: 'OPEN' },
  });
  assert.equal(approveV2Res.status, 200);
  assert.equal(approveV2Res.data.data.versionNumber, 2);
  version2Id = approveV2Res.data.data.currentVersionId;
  assert.notEqual(version2Id, version1Id);

  // Tras aprobar, detalle presenta los tres campos de la nueva versión juntos.
  const approvedDetail = await apiFetch(`/participants/jobs/${publishedJobId}`, { token: studentToken });
  assert.equal(approvedDetail.status, 200);
  assert.equal(approvedDetail.data.data.jobVersionId, version2Id);
  assert.equal(approvedDetail.data.data.schedule, 'Lunes a Viernes, 9:00 a.m. - 6:00 p.m. (Híbrido)');
  assert.equal(approvedDetail.data.data.contactDetails, 'nuevo-contacto@example.invalid');
  assert.equal(approvedDetail.data.data.benefitsConditions, 'Seguro actualizado y ayuda de transporte.');

  // Verificar que la postulación previa de Ana sigue apuntando inmutablemente a version1Id (RN-11)
  const anaAppAfterV2 = await prisma.application.findUnique({ where: { id: studentAppId } });
  assert.equal(anaAppAfterV2.jobVersionId, version1Id);

  // CP-11: Incluso publicada la versión v2, el egresado que retiró su postulación NO puede volver a postular (RN-07)
  const reapplyV2Res = await apiFetch(`/participants/jobs/${publishedJobId}/apply`, {
    method: 'POST',
    token: alumniToken,
    body: { jobVersionId: version2Id },
  });
  assert.equal(reapplyV2Res.status, 409);
  assert.equal(reapplyV2Res.data.code, 'PERMANENTLY_WITHDRAWN');

  // CP-09: Un tercer participante que intente postular enviando el jobVersionId viejo (version1Id) recibe 409 JOB_VERSION_CHANGED
  await apiFetch('/admin/institutional-records/import', {
    method: 'POST',
    token: adminToken,
    body: {
      records: [
        {
          cif: '22010777',
          fullName: 'Luis Fernando Castillo',
          email: 'lfcastillo@uamv.edu.ni',
          academicStatus: 'STUDENT',
          faculty: 'Ingeniería y Arquitectura',
          career: 'Ingeniería en Sistemas de Información',
          isActive: true,
        },
      ],
    },
  });
  await apiFetch('/auth/register/student', {
    method: 'POST',
    body: {
      email: 'lfcastillo@uamv.edu.ni',
      password: 'Password123!',
      cif: '22010777',
      firstName: 'Luis Fernando',
      lastName: 'Castillo',
      major: 'Ingeniería en Sistemas de Información',
      role: 'STUDENT',
    },
  });
  await verifyMailbox('lfcastillo@uamv.edu.ni');
  const loginLuis = await apiFetch('/auth/login', {
    method: 'POST',
    body: { email: 'lfcastillo@uamv.edu.ni', password: 'Password123!' },
  });
  const luisToken = loginLuis.data.data.token;

  const luisCvForm = new FormData();
  luisCvForm.append(
    'cv',
    new Blob([makeValidPdfBuffer('CV Luis')], { type: 'application/pdf' }),
    'cv_luis.pdf',
  );
  await apiFetch('/profile/student/cv', {
    method: 'PATCH',
    token: luisToken,
    body: luisCvForm,
  });

  const staleVersionApply = await apiFetch(`/participants/jobs/${publishedJobId}/apply`, {
    method: 'POST',
    token: luisToken,
    body: { jobVersionId: version1Id },
  });
  assert.equal(staleVersionApply.status, 409);
  assert.equal(staleVersionApply.data.code, 'JOB_VERSION_CHANGED');
});

test('CP-08, EV_JOB_06 y EV_JOB_07: Pausa operativa, cierre/archivado y prohibición de borrado físico de ofertas con historial (RN-12)', async () => {
  // Pausa operativa sin cambios materiales (EV_JOB_06) y reanudación a OPEN (EV_JOB_06)
  const pauseRes = await apiFetch(`/company/jobs/${publishedJobId}/status`, {
    method: 'PATCH',
    token: companyToken,
    body: { status: 'PAUSED', reason: 'Pausa operativa breve.' },
  });
  assert.equal(pauseRes.status, 200);

  const resumeRes = await apiFetch(`/company/jobs/${publishedJobId}/status`, {
    method: 'PATCH',
    token: companyToken,
    body: { status: 'OPEN', reason: 'Reanudación operativa.' },
  });
  assert.equal(resumeRes.status, 200);

  // Cerrar la oferta (EV_JOB_07)
  const closeRes = await apiFetch(`/company/jobs/${publishedJobId}/status`, {
    method: 'PATCH',
    token: companyToken,
    body: { status: 'CLOSED', reason: 'Convocatoria cerrada.' },
  });
  assert.equal(closeRes.status, 200);

  // CP-08: Intentar eliminar físicamente (DELETE) una oferta CLOSED con historial es rechazado con 409 (RN-12)
  const deleteClosedRes = await apiFetch(`/company/jobs/${publishedJobId}`, {
    method: 'DELETE',
    token: companyToken,
  });
  assert.equal(deleteClosedRes.status, 409);
  assert.equal(deleteClosedRes.data.code, 'PHYSICAL_DELETE_FORBIDDEN_BY_RN12');

  // Archivar la oferta con motivo (EV_JOB_07)
  const archiveRes = await apiFetch(`/company/jobs/${publishedJobId}/status`, {
    method: 'PATCH',
    token: companyToken,
    body: { status: 'ARCHIVED', reason: 'Archivado para expediente anual.' },
  });
  assert.equal(archiveRes.status, 200);
});

test('CP-16 y RN-15: Reportes P8 (vista vs exportación .xlsx y .pdf sin doble conteo de versiones), funciones IA asistivas y los 15 eventos de Tabla C4', async () => {
  // 1. Verificar Revisor IA de calidad de publicación (RN-15)
  const qualityRes = await apiFetch('/company/jobs/quality-review', {
    method: 'POST',
    token: companyToken,
    body: {
      title: 'Pasantía de Desarrollo Web',
      description: 'Apoyo en desarrollo frontend con asistencia presencial obligatoria todos los días.',
      requirements: '5 años de experiencia senior en liderazgo técnico.',
      opportunityType: 'INTERNSHIP',
      modality: 'REMOTE',
      targetCareers: ['Ingeniería en Sistemas de Información'],
    },
  });
  assert.equal(qualityRes.status, 200);
  assert.equal(qualityRes.data.data.isReadyForSubmission, false);
  assert.ok(qualityRes.data.data.contradictions.length >= 1);
  assert.ok(qualityRes.data.data.missingFields.length >= 1);

  // 2. Verificar Reportes P8 (GET /admin/reports vs /admin/reports/export?format=xlsx y format=pdf)
  const reportRes = await apiFetch('/admin/reports', { token: adminToken });
  assert.equal(reportRes.status, 200);
  const report = reportRes.data.data;

  // La oferta publicada tuvo 2 versiones (v1 y v2), pero totalDistinctJobs DEBE ser 1 (CA-10: sin doble conteo)
  assert.equal(report.publishedOpportunities.totalDistinctJobs, 1);
  assert.equal(report.selectedParticipants.uniqueSelectedUsers, 1);
  assert.equal(report.applications.totalAttempts, 2);

  const xlsxRes = await apiFetch('/admin/reports/export?format=xlsx', { token: adminToken });
  assert.equal(xlsxRes.status, 200);
  assert.ok(Buffer.isBuffer(xlsxRes.data));
  assert.ok(xlsxRes.data.length > 500);
  const exported=new ExcelJS.Workbook();await exported.xlsx.load(xlsxRes.data);
  assert.ok(exported.worksheets.some(sh=>sh.rowCount>3));
  const rows=[];exported.worksheets.forEach(sheet=>sheet.eachRow(row=>rows.push(row.values.slice(1))));
  assert.equal(rows.find(r=>r[1]==='Oportunidades distintas')[2],report.publishedOpportunities.totalDistinctJobs);
  assert.equal(rows.find(r=>r[1]==='Postulaciones totales')[2],report.applications.totalAttempts);
  assert.equal(rows.find(r=>r[1]==='Participantes únicos seleccionados')[2],report.selectedParticipants.uniqueSelectedUsers);
  const filtered=await apiFetch('/admin/reports?opportunityType=INTERNSHIP&modality=HYBRID',{token:adminToken});assert.equal(filtered.data.data.publishedOpportunities.totalDistinctJobs,0);assert.equal(filtered.data.data.applications.totalAttempts,0);
  const filteredFile=await apiFetch('/admin/reports/export?format=xlsx&opportunityType=INTERNSHIP&modality=HYBRID',{token:adminToken});const filteredBook=new ExcelJS.Workbook();await filteredBook.xlsx.load(filteredFile.data);const filteredRows=[];filteredBook.worksheets.forEach(sh=>sh.eachRow(r=>filteredRows.push(r.values.slice(1))));assert.equal(filteredRows.find(r=>r[1]==='Oportunidades distintas')[2],0);assert.equal(filteredRows.find(r=>r[1]==='Postulaciones totales')[2],0);
  fs.mkdirSync(path.resolve(__dirname,'../../outputs/cierre_demo_ejecucion/reportes'),{recursive:true});
  fs.writeFileSync(path.resolve(__dirname,'../../outputs/cierre_demo_ejecucion/reportes/reporte.xlsx'),xlsxRes.data);

  const pdfRes = await apiFetch('/admin/reports/export?format=pdf', { token: adminToken });
  assert.equal(pdfRes.status, 200);
  assert.ok(Buffer.isBuffer(pdfRes.data));
  assert.equal(pdfRes.data.subarray(0, 5).toString('ascii'), '%PDF-');
  fs.writeFileSync(path.resolve(__dirname,'../../outputs/cierre_demo_ejecucion/reportes/reporte.pdf'),pdfRes.data);
  fs.writeFileSync(path.resolve(__dirname,'../../outputs/cierre_demo_ejecucion/reportes/reporte.json'),JSON.stringify(report,null,2));

  // 3. Verificar que los 15 códigos de eventos de Tabla C4 están registrados en la base de datos
  const [appEvents, jobEvents, decisions, activityLogs] = await Promise.all([
    prisma.applicationEvent.findMany({ select: { eventType: true, jobVersionId: true, actorUserId: true } }),
    prisma.jobEvent.findMany({ select: { eventType: true } }),
    prisma.approvalDecision.findMany({
      select: { id: true, decision: true, companyProfileId: true, jobId: true, alumniUserId: true },
    }),
    prisma.activityLog.findMany({ select: { eventType: true } }),
  ]);

  assert.ok(appEvents.every(e=>e.jobVersionId&&e.actorUserId),'Cada evento de aplicación debe conservar actor y versión postulada.');
  assert.ok(decisions.length >= 4, 'Deben haberse registrado al menos 4 decisiones formales en ApprovalDecision');

  const recordedEventTypes = new Set([
    ...appEvents.map((e) => e.eventType),
    ...jobEvents.map((e) => e.eventType),
    ...activityLogs.map((e) => e.eventType),
  ].filter(Boolean));

  const expected15Events = [
    'EV_APP_01',
    'EV_APP_02',
    'EV_APP_03',
    'EV_APP_04',
    'EV_JOB_01',
    'EV_JOB_02',
    'EV_JOB_03',
    'EV_JOB_04',
    'EV_JOB_05',
    'EV_JOB_06',
    'EV_JOB_07',
    'EV_JOB_08',
    'EV_ID_01',
    'EV_ID_02',
    'EV_CO_01',
  ];

  for (const code of expected15Events) {
    assert.ok(
      recordedEventTypes.has(code),
      `El evento de auditoría ${code} (Tabla C4) debe haberse registrado durante el ciclo completo`,
    );
  }
});

}
