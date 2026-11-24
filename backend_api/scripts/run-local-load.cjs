'use strict';
// Carga local reproducible; se niega a usar una BD distinta de uam_test_load_* vacía.
const testUrl=new URL(process.env.LOAD_DATABASE_URL||'invalid:');
if(!['127.0.0.1','localhost'].includes(testUrl.hostname)||!/^\/uam_test_load_[a-z0-9_]+$/.test(testUrl.pathname))throw new Error('Se requiere una BD local uam_test_load_* desechable.');
process.env.DATABASE_URL=testUrl.href;process.env.NODE_ENV='test';process.env.MAIL_MODE='disabled';process.env.JWT_SECRET='uam_local_load_test_jwt_secret_2026';process.env.AI_EXTERNAL_ENABLED='false';process.env.AI_MATCH_ENABLED='false';
const fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto'),jwt=require('jsonwebtoken'),ExcelJS=require('exceljs');const {spawn}=require('node:child_process');
const db=require('../src/config/prisma');const makePdf=require('../tests/corePdfFixture');
async function main(){
 if(await db.user.count()||await db.job.count())throw new Error('La BD debe estar vacía.');
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'uam-load-'));process.env.INSTITUTIONAL_ROSTER_DIR=path.join(dir,'rosters');process.env.CV_LOCAL_DIR=path.join(dir,'cvs');await fs.mkdir(process.env.CV_LOCAL_DIR,{recursive:true});
 let server;
 try{
  const now=new Date(),deadline=new Date(Date.now()+30*86400000);const admin=await db.user.create({data:{email:'coordinacion@example.invalid',passwordHash:'fixture-inaccesible',role:'ADMIN'}});
  const users=Array.from({length:300},(_,i)=>({id:crypto.randomUUID(),email:`alumno${i}@uamv.edu.ni`,passwordHash:'fixture-inaccesible',role:'STUDENT',approvalStatus:'APPROVED',verifiedAt:now,emailVerifiedAt:now,privacyConsentAt:now,privacyConsentVersion:'pilot-2026-10-24'}));await db.user.createMany({data:users});
  const pdf=makePdf(),hash=crypto.createHash('sha256').update(pdf).digest('hex');
  const docs=users.map((u,i)=>({id:crypto.randomUUID(),userId:u.id,storageKey:`local_cv:load_${i}.pdf`,sha256:hash,byteSize:pdf.length,originalName:'CV sintético.pdf'}));await db.cvDocument.createMany({data:docs});
  for(let i=0;i<docs.length;i++)await fs.writeFile(path.join(process.env.CV_LOCAL_DIR,`load_${i}.pdf`),pdf);
  await db.studentProfile.createMany({data:users.map((u,i)=>({userId:u.id,cif:`26${String(i).padStart(6,'0')}`,firstName:'Ana María',lastName:'López Hernández',major:'Ingeniería en Sistemas',currentCvDocumentId:docs[i].id}))});
  const employer=await db.user.create({data:{email:'empresa@example.invalid',passwordHash:'fixture-inaccesible',role:'COMPANY',approvalStatus:'APPROVED'}});const company=await db.companyProfile.create({data:{userId:employer.id,companyName:'Empresa sintética CP17',contactName:'Luis Pérez',nif:'PRUEBA-CP17',sector:'Tecnología',phone:'00000000',location:'Managua',officeAddress:'Dirección sintética',approvalStatus:'APPROVED'}});
  const material={description:'Desarrollo y mantenimiento de aplicaciones institucionales de prueba.',requirements:'JavaScript, SQL, Git',sector:'Tecnología',location:'Managua',opportunityType:'VACANCY',modality:'HYBRID',targetCareers:['Ingeniería en Sistemas'],schedule:'Lunes a viernes',contactDetails:'empresa@example.invalid',benefitsConditions:'Condiciones sintéticas para pruebas',applicationDeadline:deadline,slotsAvailable:5,applicationLimit:20};
  const jobs=Array.from({length:1000},(_,i)=>({id:crypto.randomUUID(),companyProfileId:company.id,title:`Desarrollador de software ${i}`,status:'OPEN',publishedAt:now,...material}));await db.job.createMany({data:jobs});
  const versions=jobs.map(j=>({id:crypto.randomUUID(),jobId:j.id,versionNumber:1,approvedByUserId:admin.id,title:j.title,...material}));await db.jobVersion.createMany({data:versions});
  await db.$executeRawUnsafe('UPDATE "Job" j SET "currentVersionId"=v.id FROM "JobVersion" v WHERE v."jobId"=j.id');
  const applications=jobs.flatMap((j,i)=>Array.from({length:3},(_,k)=>{const n=(i*3+k)%users.length;return{id:crypto.randomUUID(),jobId:j.id,userId:users[n].id,jobVersionId:versions[i].id,cvDocumentId:docs[n].id,appliedCvUrl:docs[n].storageKey,idempotencyId:crypto.randomUUID(),status:'PENDING'};}));await db.application.createMany({data:applications});
  await db.applicationEvent.createMany({data:applications.map(a=>({applicationId:a.id,eventType:'EV_APP_01',actorUserId:a.userId,toStatus:'PENDING',newCvDocumentId:a.cvDocumentId,jobVersionId:a.jobVersionId,metadata:{syntheticLoadFixture:true}}))});
  await db.jobEvent.createMany({data:jobs.map((j,i)=>({jobId:j.id,eventType:'EV_JOB_04',actorUserId:admin.id,toStatus:'OPEN',newJobVersionId:versions[i].id,metadata:{syntheticLoadFixture:true}}))});
  const workbook=new ExcelJS.Workbook();const sheet=workbook.addWorksheet('Padron');sheet.addRow(['cif','academicStatus','firstName','lastName','email','major','graduationYear','gender','faculty','active']);users.forEach((u,i)=>sheet.addRow([`26${String(i).padStart(6,'0')}`,'STUDENT','Ana María','López Hernández',u.email,'Ingeniería en Sistemas',2027,'Femenino','Ingeniería',true]));await require('../src/services/institutionalRosterSource').activateRoster({buffer:Buffer.from(await workbook.xlsx.writeBuffer()),actorUserId:admin.id});
  const app=require('../src/index');server=await new Promise(resolve=>{const s=app.listen(0,'127.0.0.1',()=>resolve(s));});
  const queries=[{path:'/api/participants/jobs?page=1&limit=20&modality=HYBRID&career=Ingenier%C3%ADa%20en%20Sistemas',expectedStatus:200},{path:'/api/participants/jobs?page=2&limit=20&search=Desarrollador',expectedStatus:200}];
  const scenario={baseUrl:`http://127.0.0.1:${server.address().port}`,version:'codex/cierre-demo-integral local anterior a despliegue',datasetEvidence:'Conteos verificados directamente en PostgreSQL desechable',users:users.slice(0,20).map((u,i)=>({token:jwt.sign({userId:u.id,role:'STUDENT',authVersion:0},process.env.JWT_SECRET,{expiresIn:'1h'}),queries,details:[{path:`/api/participants/jobs/${jobs[i].id}`,expectedStatus:200}],writes:[{path:`/api/participants/jobs/${jobs[50+i].id}/save`,method:'POST',body:{},expectedStatuses:[200,201]}]}))};
  const scenarioFile=path.join(dir,'scenario.json');await fs.writeFile(scenarioFile,JSON.stringify(scenario),{mode:0o600});
  const output=path.resolve(__dirname,'../../outputs/cierre_demo_ejecucion/cp17_local_'+Date.now()+'.json');
  console.log('Fixture listo: 1000 ofertas,302 cuentas,3000 postulaciones. Iniciando3min calentamiento+15min medición,20usuarios.');
  const code=await new Promise((resolve,reject)=>{const child=spawn(process.execPath,[path.join(__dirname,'load-pilot.js'),'--scenario',scenarioFile,'--output',output],{env:process.env,stdio:'inherit'});child.on('error',reject);child.on('exit',resolve);});if(code)throw new Error('Falló prueba de carga.');
 }finally{if(server)await new Promise(r=>server.close(r));await db.$disconnect();await fs.rm(dir,{recursive:true,force:true});}
}
main().catch(e=>{console.error(e.message);process.exitCode=1;});
