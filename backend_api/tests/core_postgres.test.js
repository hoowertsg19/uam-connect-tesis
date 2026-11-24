'use strict';
// Sólo ejecutable contra la BD desechable del runner. Nunca carga .env ni trunca tablas.
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
if (process.env.RUN_DATABASE_TESTS !== '1') {
  test('concurrencia PostgreSQL real (requiere runner aislado)', { skip: 'RUN_DATABASE_TESTS no habilitado' }, () => {});
} else {
  const target = new URL(process.env.TEST_DATABASE_URL || 'invalid:');
  if (!['postgresql:', 'postgres:'].includes(target.protocol) ||
      !['localhost', '127.0.0.1', '::1', '[::1]'].includes(target.hostname) ||
      !/^\/uam_test_[a-z0-9_]+$/.test(target.pathname)) {
    throw new Error('TEST_DATABASE_URL debe identificar una BD local desechable uam_test_.');
  }
  process.env.DATABASE_URL = target.href;
  process.env.NODE_ENV = 'test';
  process.env.MAIL_MODE = 'disabled';
  const dotenvPath = require.resolve('dotenv');
  require.cache[dotenvPath] = { id: dotenvPath, filename: dotenvPath, loaded: true, exports: { config: () => ({}) } };
  const db = require('../src/config/prisma');
  const participant = require('../src/controllers/participantController');
  const company = require('../src/controllers/companyController');
  const storage = require('../src/utils/cvStorage');
  const source = require('../src/services/institutionalRosterSource');
  const ExcelJS = require('exceljs');
  const makePdf = require('./corePdfFixture');
  const { snapshotData } = require('../src/services/jobIntegrityService');
  const deferred = () => { let resolve; const promise = new Promise(r => { resolve = r; }); return { promise, resolve }; };
  const response = () => ({ status(code) { this.code = code; return this; }, json(body) { this.body = body; return this; }, setHeader() {} });
  const invoke = async (handler, request) => { const res = response(); await handler(request, res); return res; };
  const req = (userId, params, body) => ({ user: { id: userId }, params, body, headers: {} });
  async function waitForLock(table) {
    const until = Date.now() + 6000;
    do {
      const rows = await db.$queryRaw`SELECT count(*) AS n FROM pg_stat_activity WHERE datname = current_database() AND wait_event_type = 'Lock' AND query ~ ${`"(${table})"`}`;
      if (Number(rows[0].n) > 0) return;
      await new Promise(resolve => setTimeout(resolve, 20));
    } while (Date.now() < until);
    throw new Error(`No se observó espera real de candado en ${table}.`);
  }
  test('invariantes de concurrencia con PostgreSQL y filesystem reales', { timeout: 90000 }, async t => {
    const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'uam-test-core-'));
    process.env.CV_LOCAL_DIR = path.join(directory, 'cvs');
    process.env.INSTITUTIONAL_ROSTER_DIR = path.join(directory, 'rosters');
    process.env.CV_STORAGE_DRIVER = 'local';
    t.after(async () => { await db.$disconnect(); await fs.rm(directory, { recursive: true, force: true }); });
    const run = crypto.randomUUID();
    const admin = await db.user.create({ data: { email: `${run}-admin@example.invalid`, role: 'ADMIN', passwordHash: 'fixture-only' } });
    const employer = await db.user.create({ data: { email: `${run}-company@example.invalid`, role: 'COMPANY', passwordHash: 'fixture-only', approvalStatus: 'APPROVED' } });
    const employerProfile = await db.companyProfile.create({ data: { userId: employer.id, companyName: 'Empresa de prueba concurrente', contactName: 'Prueba', nif: run, sector: 'Tecnología', phone: '00000000', location: 'Managua', approvalStatus: 'APPROVED' } });
    const learners = [];
    for (let i = 0; i < 3; i++) {
      const cif = `26${String(crypto.randomInt(0, 1000000)).padStart(6, '0')}`;
      const email = `test${run.replaceAll('-', '')}${i}@uamv.edu.ni`;
      const user = await db.user.create({ data: { email, role: 'STUDENT', passwordHash: 'fixture-only', approvalStatus: 'APPROVED', verifiedAt: new Date(), emailVerifiedAt: new Date() } });
      await db.studentProfile.create({ data: { userId: user.id, cif, firstName: 'Ana María', lastName: 'López Hernández', major: 'Ingeniería en Sistemas', skills: [], registrationReviewedAt: new Date() } });
      const document = await db.cvDocument.create({ data: { userId: user.id, storageKey: `local_cv:${crypto.randomUUID()}.pdf`, sha256: crypto.createHash('sha256').update(makePdf()).digest('hex'), byteSize: makePdf().length, originalName: 'CV.pdf' } });
      learners.push({ ...user, cif, document });
    }
    const book = new ExcelJS.Workbook();
    const sheet = book.addWorksheet('Padron');
    sheet.addRow(['cif','academicStatus','firstName','lastName','email','major','active','graduationYear','gender','faculty']);
    for (const learner of learners) sheet.addRow([learner.cif,'STUDENT','Ana María','López Hernández',learner.email,'Ingeniería en Sistemas',true,2027,'Femenino','Ingeniería']);
    await source.activateRoster({ buffer: Buffer.from(await book.xlsx.writeBuffer()), actorUserId: admin.id, filename: 'concurrencia-ficticia.xlsx' });
    async function createJob(overrides = {}) {
      const data = { companyProfileId: employerProfile.id, title: 'Pasantía en sistemas', description: 'Prueba aislada de concurrencia', requirements: 'Conocimientos de programación', sector: 'Tecnología', opportunityType: 'INTERNSHIP', targetCareers: ['Ingeniería en Sistemas'], location: 'Managua', modality: 'ON_SITE', slotsAvailable: 2, applicationLimit: 10, schedule: 'Lunes a viernes', contactDetails: 'demo@example.invalid', benefitsConditions: 'Aprendizaje', applicationDeadline: new Date(Date.now() + 86400000), status: 'OPEN', ...overrides };
      const job = await db.job.create({ data });
      const { id } = job;
      const snapshot = snapshotData(job);
      const version = await db.jobVersion.create({ data: { ...snapshot, jobId: job.id, versionNumber: 1, approvedByUserId: admin.id } });
      return { ...await db.job.update({ where: { id: job.id }, data: { currentVersionId: version.id } }), version };
    }
    const apply = (job, learner, key = crypto.randomUUID()) => invoke(participant.applyToJob, req(learner.id, { jobId: job.id }, { jobVersionId: job.version.id, idempotencyId: key, cvDocumentId: learner.document.id }));
    async function createApplication(job, learner, status = 'PENDING') {
      return db.application.create({ data: { userId: learner.id, jobId: job.id, jobVersionId: job.version.id, cvDocumentId: learner.document.id, appliedCvUrl: learner.document.storageKey, status } });
    }
    await t.test('selección usa cupos publicados aunque el borrador cambie sin aprobar', async () => {
      const job=await createJob({slotsAvailable:1,applicationLimit:3});
      await db.job.update({where:{id:job.id},data:{status:'PAUSED',slotsAvailable:2}});
      const a=await db.application.create({data:{userId:learners[0].id,jobId:job.id,jobVersionId:job.version.id,status:'REVIEWING'}});
      const b=await db.application.create({data:{userId:learners[1].id,jobId:job.id,jobVersionId:job.version.id,status:'REVIEWING'}});
      const result=await Promise.all([a,b].map(app=>invoke(company.updateApplicationStatus,req(employer.id,{applicationId:app.id},{status:'ACCEPTED'}))));
      assert.deepEqual(result.map(r=>r.code).sort(),[200,409]);
      assert.equal(await db.application.count({where:{jobId:job.id,status:'ACCEPTED'}}),1);
    });
    await t.test('reconciliación cancela UUID ausente y rechaza su POST tardío',async()=>{
      const job=await createJob();const id=crypto.randomUUID();
      const result=await invoke(participant.reconcileApplicationAttempt,req(learners[0].id,{idempotencyId:id},{jobId:job.id,jobVersionId:job.version.id}));
      assert.equal(result.code,200);assert.equal(result.body.data.state,'FAILED');
      const late=await apply(job,learners[0],id);
      assert.equal(late.code,409);assert.equal(await db.application.count({where:{jobId:job.id}}),0);
    });
    await t.test('reconciliación espera COMMIT real y nunca cancela una postulación confirmada',async()=>{
      const job=await createJob();const id=crypto.randomUUID();
      await db.applicationAttempt.create({data:{id,userId:learners[0].id,jobId:job.id,jobVersionId:job.version.id,requestHash:'1'.repeat(64)}});
      const ready=deferred(),release=deferred();let appId;
      const committing=db.$transaction(async tx=>{await tx.$queryRaw`SELECT id FROM "Job" WHERE id=${job.id} FOR UPDATE`;const a=await tx.application.create({data:{userId:learners[0].id,jobId:job.id,jobVersionId:job.version.id,idempotencyId:id}});appId=a.id;await tx.applicationAttempt.update({where:{id},data:{state:'SUCCEEDED',applicationId:a.id}});ready.resolve();await release.promise;},{timeout:20000});
      await ready.promise;
      const result=invoke(participant.reconcileApplicationAttempt,req(learners[0].id,{idempotencyId:id},{jobId:job.id,jobVersionId:job.version.id}));
      try{await waitForLock('Job');}finally{release.resolve();}
      await committing;const response=await result;assert.equal(response.code,200);assert.equal(response.body.data.state,'SUCCEEDED');assert.equal(response.body.data.applicationId,appId);
    });
    await t.test('misma UUID simultánea genera una sola postulación y un evento',async()=>{
      const job=await createJob();const id=crypto.randomUUID();const results=await Promise.all([apply(job,learners[0],id),apply(job,learners[0],id)]);
      assert.equal(results.filter(r=>r.code===201).length,1);assert.ok(results.every(r=>[200,201,409].includes(r.code)));
      const a=await db.application.findUnique({where:{idempotencyId:id}});assert.ok(a);assert.equal(await db.applicationEvent.count({where:{applicationId:a.id,eventType:'EV_APP_01'}}),1);
    });
    await t.test('reemplazo de CV contra revisión produce resultado serializable sin perder documento anterior',async()=>{
      const job=await createJob();const a=await createApplication(job,learners[0],'PENDING');const before=await db.cvDocument.findUnique({where:{id:a.cvDocumentId}});
      const replacement=req(learners[0].id,{applicationId:a.id},{});replacement.file={buffer:makePdf(),originalname:'CV actualizado.pdf',mimetype:'application/pdf'};
      const results=await Promise.all([invoke(participant.replaceApplicationCv,replacement),invoke(company.updateApplicationStatus,req(employer.id,{applicationId:a.id},{status:'REVIEWING'}))]);
      assert.equal(results[1].code,200);assert.ok([200,409].includes(results[0].code));
      const after=await db.application.findUnique({where:{id:a.id}});assert.equal(after.status,'REVIEWING');assert.equal((await db.cvDocument.findUnique({where:{id:before.id}})).sha256,before.sha256);
      if(results[0].code===200)assert.notEqual(after.cvDocumentId,before.id);else assert.equal(after.cvDocumentId,before.id);
      assert.equal(await db.applicationEvent.count({where:{applicationId:a.id,eventType:'EV_APP_04'}}),results[0].code===200?1:0);
    });
    await t.test('dos postulantes compiten por el último límite sin excederlo ni duplicar eventos', async () => {
      const job = await createJob({ slotsAvailable: 1, applicationLimit: 1 });
      const results = await Promise.all([apply(job, learners[0]), apply(job, learners[1])]);
      assert.deepEqual(results.map(r => r.code).sort(), [201, 409]);
      assert.equal(await db.application.count({ where: { jobId: job.id } }), 1);
      assert.equal(await db.applicationEvent.count({ where: { application: { jobId: job.id }, eventType: 'EV_APP_01' } }), 1);
      assert.equal(await db.applicationAttempt.count({ where: { jobId: job.id, state: 'SUCCEEDED' } }), 1);
      assert.equal(await db.applicationAttempt.count({ where: { jobId: job.id, state: 'FAILED' } }), 1);
    });
    await t.test('dos selecciones para el último cupo confirman una y cierran la oportunidad una sola vez', async () => {
      const job = await createJob({ slotsAvailable: 1 });
      const apps = await Promise.all(learners.slice(0, 2).map(learner => createApplication(job, learner, 'REVIEWING')));
      const results = await Promise.all(apps.map(application => invoke(company.updateApplicationStatus, req(employer.id, { applicationId: application.id }, { status: 'ACCEPTED' }))));
      assert.deepEqual(results.map(r => r.code).sort(), [200, 409]);
      assert.equal(await db.application.count({ where: { jobId: job.id, status: 'ACCEPTED' } }), 1);
      assert.equal((await db.job.findUnique({ where: { id: job.id } })).status, 'CLOSED');
      assert.equal(await db.jobEvent.count({ where: { jobId: job.id, eventType: 'EV_JOB_07' } }), 1);
    });
    await t.test('retiro contra revisión serializa Job→Application y conserva sólo una decisión', async () => {
      const job = await createJob();
      const application = await createApplication(job, learners[0]);
      const results = await Promise.all([
        invoke(participant.withdrawApplication, req(learners[0].id, { applicationId: application.id }, { confirmPermanentWithdrawal: true })),
        invoke(company.updateApplicationStatus, req(employer.id, { applicationId: application.id }, { status: 'REVIEWING' })),
      ]);
      assert.deepEqual(results.map(r => r.code).sort(), [200, 409]);
      const row = await db.application.findUnique({ where: { id: application.id } });
      assert.ok(['WITHDRAWN', 'REVIEWING'].includes(row.status));
      assert.equal(row.withdrawnAt !== null, row.status === 'WITHDRAWN');
      assert.equal(await db.applicationEvent.count({ where: { applicationId: application.id } }), 1);
    });
    for (const kind of ['PAUSE', 'VERSION']) await t.test(`postulación espera candado real y relee ${kind}`, async () => {
      const job = await createJob();
      let nextVersion;
      if (kind === 'VERSION') {
        const { id, createdAt, ...snapshot } = job.version;
        nextVersion = await db.jobVersion.create({ data: { ...snapshot, versionNumber: 2, title: 'Oferta modificada y aprobada' } });
      }
      const ready = deferred(); const release = deferred();
      const writer = db.$transaction(async tx => {
        await tx.$queryRaw`SELECT id FROM "Job" WHERE id = ${job.id} FOR UPDATE`;
        ready.resolve(); await release.promise;
        await tx.job.update({ where: { id: job.id }, data: kind === 'PAUSE' ? { status: 'PAUSED' } : { currentVersionId: nextVersion.id, title: nextVersion.title } });
      }, { timeout: 20000 });
      await ready.promise;
      const pending = apply(job, learners[0]);
      let lockError;
      try { await waitForLock('Job|ApplicationAttempt'); } catch (error) { lockError = error; } finally { release.resolve(); }
      await writer;
      const result = await pending;
      if (lockError) throw lockError;
      assert.equal(result.code, 409);
      assert.equal(result.body.code, kind === 'PAUSE' ? 'JOB_NOT_OPEN' : 'JOB_VERSION_CHANGED');
      assert.equal(await db.application.count({ where: { jobId: job.id } }), 0);
    });
    await t.test('backfill legado deriva huella de bytes reales sin alterar postulación ni CV elegido', async () => {
      const { backfillLegacyCvDocuments, readKnownCvBytes } = require('../scripts/backfill-cv-hashes');
      await fs.mkdir(process.env.CV_LOCAL_DIR, { recursive: true });
      const filename = `legacy-${crypto.randomUUID()}.pdf`; const bytes = makePdf();
      await fs.writeFile(path.join(process.env.CV_LOCAL_DIR, filename), bytes);
      const document = await db.cvDocument.create({ data: { userId: learners[2].id, storageKey: `local_cv:${filename}`, originalName: 'Legado.pdf', sha256: '0'.repeat(64), byteSize: 0 } });
      const job = await createJob();
      const application = await db.application.create({ data: { userId: learners[2].id, jobId: job.id, jobVersionId: job.version.id, cvDocumentId: document.id, appliedCvUrl: document.storageKey } });
      await db.studentProfile.update({ where: { userId: learners[2].id }, data: { currentCvDocumentId: document.id, cvUrl: document.storageKey } });
      const options = { db, readBytes: readKnownCvBytes, validate: storage.validatePdfStructure };
      const dry = await backfillLegacyCvDocuments(options);
      assert.equal(dry.documents.find(value => value.id === document.id).status, 'READY');
      assert.equal((await db.cvDocument.findUnique({ where: { id: document.id } })).sha256, '0'.repeat(64));
      const applied = await backfillLegacyCvDocuments({ ...options, dryRun: false });
      assert.equal(applied.documents.find(value => value.id === document.id).status, 'UPDATED');
      const actual = await db.cvDocument.findUnique({ where: { id: document.id } });
      assert.equal(actual.sha256, crypto.createHash('sha256').update(bytes).digest('hex')); assert.equal(actual.byteSize, bytes.length);
      const preserved = await db.application.findUnique({ where: { id: application.id } });
      assert.equal(preserved.cvDocumentId, document.id); assert.equal(preserved.appliedCvUrl, document.storageKey); assert.equal(preserved.jobVersionId, job.version.id);
      assert.equal((await db.studentProfile.findUnique({ where: { userId: learners[2].id } })).currentCvDocumentId, document.id);
    });
    for (const outcome of ['COMMIT', 'ROLLBACK']) await t.test(`limpieza espera diario real durante ${outcome} y respeta su resultado`, async () => {
      const ready = deferred(); const release = deferred(); let key;
      const transaction = db.$transaction(async tx => {
        const created = await storage.createImmutableCvDocument(tx, { userId: learners[2].id, buffer: makePdf(), originalName: 'CV concurrente.pdf', onStorageKey: value => { key = value; } });
        ready.resolve(); await release.promise;
        if (outcome === 'ROLLBACK') throw new Error('rollback controlado');
        return created;
      }, { timeout: 20000 });
      const settled = transaction.then(value => ({ value }), error => ({ error }));
      await ready.promise;
      const cleaning = storage.cleanupUnreferencedStorageKey(key);
      try { await waitForLock('FileUploadIntent'); } finally { release.resolve(); }
      const result = await settled;
      const cleaned = await cleaning;
      const journal = await db.fileUploadIntent.findUnique({ where: { storageKey: key } });
      const files = await fs.readdir(process.env.CV_LOCAL_DIR);
      if (outcome === 'COMMIT') {
        assert.equal(result.error, undefined); assert.equal(cleaned, false);
        assert.equal(journal.state, 'COMMITTED');
        assert.ok(files.includes(key.slice('local_cv:'.length)));
      } else {
        assert.match(result.error.message, /rollback controlado/); assert.equal(cleaned, true);
        assert.equal(journal.state, 'CLEANED');
        assert.equal(files.includes(key.slice('local_cv:'.length)), false);
      }
    });
  });
}
