'use strict';
const test=require('node:test');const assert=require('node:assert/strict');
if(process.env.RUN_DATABASE_TESTS!=='1')test('migración de legado requiere runner aislado',{skip:true},()=>{});
else test('migración histórica conserva relaciones, exige OTP y deja hashes desconocidos identificados',async()=>{
 const url=new URL(process.env.TEST_DATABASE_URL||'invalid:');if(!['localhost','127.0.0.1'].includes(url.hostname)||!/^\/uam_test_[a-z0-9_]+$/.test(url.pathname))throw new Error('BD local desechable obligatoria.');
 const {Client}=require('pg'),crypto=require('node:crypto'),fs=require('node:fs/promises'),path=require('node:path');const database='uam_test_legacy_'+crypto.randomBytes(5).toString('hex');const parent=new Client({connectionString:url.href});let created=false,db;
 await parent.connect();try{
  await parent.query(`CREATE DATABASE "${database}"`);created=true;url.pathname='/'+database;url.search='';db=new Client({connectionString:url.href});await db.connect();
  const folder=path.resolve(__dirname,'../prisma/migrations');const migrations=(await fs.readdir(folder,{withFileTypes:true})).filter(f=>f.isDirectory()).map(f=>f.name).sort();
  for(const name of migrations.filter(n=>n<'202610'))await db.query((await fs.readFile(path.join(folder,name,'migration.sql'),'utf8')).replace(/^\uFEFF/,''));
  const user=crypto.randomUUID(),employer=crypto.randomUUID(),company=crypto.randomUUID(),job=crypto.randomUUID(),application=crypto.randomUUID(),profile=crypto.randomUUID();
  await db.query('INSERT INTO "User"(id,email,"passwordHash",role,"updatedAt") VALUES($1,$2,$3,$4,NOW()),($5,$6,$3,$7,NOW())',[user,'legacy-student@example.invalid','fixture', 'STUDENT',employer,'legacy-company@example.invalid','COMPANY']);
  await db.query('INSERT INTO "StudentProfile"(id,"userId",cif,"firstName","lastName",gender,major,"graduationYear","cvUrl")VALUES($1,$2,$3,$4,$5,$6,$7,2022,$8)',[profile,user,'22019999','Ana María','López Hernández','Femenino','Ingeniería','local_cv:legacy.pdf']);
  await db.query('INSERT INTO "CompanyProfile"(id,"userId","companyName",phone,location,"approvalStatus","contactName",nif,sector)VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)',[company,employer,'Empresa legado','00000000','Managua','APPROVED','Luis Pérez','LEGACY-TEST','Tecnología']);
  await db.query('INSERT INTO "Job"(id,"companyProfileId",title,description,requirements,status,"updatedAt",modality,location,"opportunityType","targetCareers")VALUES($1,$2,$3,$4,$5,$6,NOW(),$7,$8,$9,$10)',[job,company,'Vacante anterior','Descripción anterior','SQL','OPEN','HYBRID','Managua','vacante laboral',['Ingeniería']]);
  await db.query('INSERT INTO "Application"(id,"userId","jobId",status,"appliedCvUrl")VALUES($1,$2,$3,$4,$5)',[application,user,job,'INTERVIEW','local_cv:legacy.pdf']);
  for(const name of migrations.filter(n=>n>='202610'))await db.query((await fs.readFile(path.join(folder,name,'migration.sql'),'utf8')).replace(/^\uFEFF/,''));
  const account=(await db.query('SELECT * FROM "User" WHERE id=$1',[user])).rows[0];assert.equal(account.verifiedAt,null);assert.equal(account.emailVerifiedAt,null);assert.equal(account.privacyConsentAt,null);assert.equal(account.approvalStatus,'PENDING');
  const actual=(await db.query('SELECT * FROM "Application" WHERE id=$1',[application])).rows[0];assert.equal(actual.status,'REVIEWING');assert.ok(actual.jobVersionId);assert.ok(actual.cvDocumentId);assert.equal(actual.appliedCvUrl,'local_cv:legacy.pdf');
  const version=(await db.query('SELECT * FROM "JobVersion" WHERE id=$1',[actual.jobVersionId])).rows[0];assert.equal(version.jobId,job);assert.equal(version.description,'Descripción anterior');assert.equal(version.versionNumber,1);
  const document=(await db.query('SELECT * FROM "CvDocument" WHERE id=$1',[actual.cvDocumentId])).rows[0];assert.equal(document.sha256,'0'.repeat(64));assert.equal(document.byteSize,0);assert.equal(document.storageKey,'local_cv:legacy.pdf');
  const current=(await db.query('SELECT * FROM "StudentProfile" WHERE id=$1',[profile])).rows[0];assert.equal(current.currentCvDocumentId,document.id);
  await assert.rejects(db.query('UPDATE "Application" SET "jobVersionId"=$1 WHERE id=$2',[crypto.randomUUID(),application]));
 }finally{if(db)await db.end();if(created)await parent.query(`DROP DATABASE "${database}" WITH (FORCE)`);await parent.end();}
});
