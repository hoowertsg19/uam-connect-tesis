"use strict";
// Slice 5: sólo el staging existente. No crea infraestructura ni cambia secretos.
const fs=require('node:fs'),path=require('node:path'),https=require('node:https'),crypto=require('node:crypto'),cp=require('node:child_process');
const {model,validate,docker}=require('./staging-config.cjs');
const root=path.resolve(__dirname,'../..'),project='uam-staging-slice4';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const ensure=(ok,message)=>{if(!ok)throw Error(message)};
async function main(envfile,output) {
 const dir=path.resolve(output);cp.execFileSync('git',['check-ignore','--quiet','--',dir],{cwd:root});fs.mkdirSync(dir,{recursive:true,mode:0o700});
 const config=model(envfile,project);ensure(validate(config).configurationReady,'STAGING_CONFIGURATION_REJECTED');
 const ids={};for(const service of ['backend','worker','db','caddy']){const found=docker(['ps','-a','-q','--filter','label=com.docker.compose.project='+project,'--filter','label=com.docker.compose.service='+service]).trim().split(/\s+/).filter(Boolean);ensure(found.length===1,'SERVICE_ID_GUARD');ids[service]=found[0];}
 const ca=docker(['exec',ids.caddy,'cat','/data/caddy/pki/authorities/local/root.crt']);
 const previous=fs.existsSync(path.join(dir,'fixtures.private.json'))?JSON.parse(fs.readFileSync(path.join(dir,'fixtures.private.json'),'utf8')):null;
 const executedImage=JSON.parse(docker(['inspect',ids.backend]))[0].Image;
 if(previous)ensure(/^s5-[a-f0-9]{8}$/.test(previous.prefix)&&(!previous.executedImage||previous.executedImage===executedImage),'RESUME_IMAGE_OR_FIXTURE_CHANGED');
 const prefix=previous?.prefix||'s5-'+crypto.randomUUID().slice(0,8);
 const prior=fs.existsSync(path.join(dir,'results.json'))?JSON.parse(fs.readFileSync(path.join(dir,'results.json'),'utf8')):null;
 const results=prior?.results||[],http=prior?.http||[];
 const fixtures=previous||{prefix,createdAt:new Date().toISOString(),accounts:{},jobs:[],applications:[]};
 fixtures.executedImage=executedImage;
 const save=()=>{fs.writeFileSync(path.join(dir,'fixtures.private.json'),JSON.stringify(fixtures,null,2),{mode:0o600});fs.writeFileSync(path.join(dir,'results.json'),JSON.stringify({schemaVersion:1,head:cp.execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim(),scope:'existing-uam-staging-slice4-synthetic',prefix,results,http},null,2),{mode:0o600});};
 async function step(id,label,expected,fn,module='backend_api') {if(results.filter(r=>r.id===id).at(-1)?.status==='PASS'){console.log(id+' REUSE verified fixture');return;}try{const obtained=await fn();results.push({id,label,expected,obtained:obtained||'Assertions satisfied',status:'PASS',module,at:new Date().toISOString()});console.log(id+' PASS '+label);}catch(e){results.push({id,label,expected,obtained:String(e.message).slice(0,250),status:'FAIL',module,at:new Date().toISOString()});console.log(id+' FAIL '+label);save();throw e;}save();}
 function remote(body,input={}) {
  const guard="if(process.env.STAGING_SYNTHETIC_ONLY!=='true'||process.env.PUSH_ENABLED!=='false'||new URL(process.env.DATABASE_URL).hostname!=='db'||new URL(process.env.DATABASE_URL).pathname!=='/uam_staging')throw Error('GUARD');";
  const code=guard+"const input="+JSON.stringify(input)+";const db=require('./src/config/prisma');(async()=>{const value=await(async()=>{"+body+"})();console.log(JSON.stringify(value));await db.$disconnect();})().catch(()=>{console.error('ACCEPTANCE_REMOTE_FAILED');process.exit(1)});";
  return JSON.parse(docker(['exec','-i',ids.backend,'node'],code));
 }
 const sql=(query,args=[])=>remote('return db.$queryRawUnsafe(input.query,...input.args);',{query,args});
 async function api(endpoint,{token,method='GET',body,form=false,headers={}}={}) {
  let data;
  if(form){const boundary='qa'+crypto.randomBytes(12).toString('hex');const parts=[];for(const [name,value] of Object.entries(body.fields||{}))parts.push(Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="${name}"\r\n\r\n${value}\r\n`));const file=body.file;parts.push(Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="${file.field}"; filename="${file.name}"\r\nContent-Type: ${file.mime||'application/pdf'}\r\n\r\n`),file.bytes,Buffer.from(`\r\n--${boundary}--\r\n`));data=Buffer.concat(parts);headers['Content-Type']='multipart/form-data; boundary='+boundary;}
  else if(body!==undefined){data=Buffer.from(JSON.stringify(body));headers['Content-Type']='application/json';}
  if(token)headers.Authorization='Bearer '+token;if(data)headers['Content-Length']=data.length;
  const t=Date.now();const response=await new Promise((resolve,reject)=>{const req=https.request('https://localhost:8443'+endpoint,{ca,family:4,method,headers,timeout:20000},res=>{const chunks=[];res.on('data',b=>chunks.push(b));res.on('end',()=>{const bytes=Buffer.concat(chunks);let json=null;try{json=JSON.parse(bytes.toString())}catch{}resolve({status:res.statusCode,headers:res.headers,json,bytes});});});req.on('timeout',()=>req.destroy(Error('HTTP_TIMEOUT')));req.on('error',reject);if(data)req.write(data);req.end();});
  http.push({method,path:endpoint.replace(/[0-9a-f]{8}-[0-9a-f-]{27,}/g,':id'),status:response.status,ms:Date.now()-t});return response;
 }
 const call=async(endpoint,options,status=200)=>{const r=await api('/api'+endpoint,options);ensure([].concat(status).includes(r.status),'HTTP '+endpoint+' expected '+status+' obtained '+r.status+' '+(r.json?.code||''));return r;};
 const password=()=>crypto.randomBytes(14).toString('hex')+'Z9!';
 const login=async account=>{const r=await call('/auth/login',{method:'POST',body:{email:account.email,password:account.password}});account.token=r.json.data.token;account.id=r.json.data.user.id;return r;};
 async function mail(account,subject) {
  for(let n=0;n<45;n++){const search=await api('/__mail/api/v1/search?query='+encodeURIComponent('to:'+account.email+(subject?' subject:'+subject:'')));ensure(search.status===200,'MAIL_SEARCH_FAILED');const found=search.json.messages||[];if(found.length){const r=await api('/__mail/api/v1/message/'+found[0].ID);ensure(r.status===200,'MAIL_READ_FAILED');return r.json;}await sleep(500);}throw Error('MAIL_DELIVERY_TIMEOUT');
 }
 const pdf=require('../tests/corePdfFixture')();
 let {admin,s1,s2,e1,e2,er,c1,c2,cr}=fixtures.accounts;let policy,job1=fixtures.jobs[0],job2=fixtures.jobs[1],app1=fixtures.applications[0],app2=fixtures.applications[1];
 try {
 if(previous)policy=(await call('/auth/privacy-policy')).json.data;
 await step('B02.1','Bootstrap admin y contraseña obligatoria','403 antes de cambio; token anterior revocado; login nuevo permitido',async()=>{
  admin={email:prefix+'-admin@example.invalid',password:password()};fixtures.accounts.admin=admin;
  const created=remote("return require('./scripts/create-admin').bootstrapAdmin(db,input);",{email:admin.email,password:admin.password,firstName:'QA',lastName:'Sintetico'});ensure(created.created,'ADMIN_NOT_CREATED');
  const first=await login(admin);ensure(first.json.data.mustChangePassword===true,'INITIAL_CHANGE_NOT_REQUIRED');await call('/admin/dashboard-stats',{token:admin.token},403);const old=admin.token;admin.password=password();await call('/auth/change-password',{method:'PATCH',token:old,body:{newPassword:admin.password}});await call('/auth/me',{token:old},401);await login(admin);await call('/admin/dashboard-stats',{token:admin.token});
  const again=remote("return require('./scripts/create-admin').bootstrapAdmin(db,input);",{email:admin.email,password:password()});ensure(!again.created,'BOOTSTRAP_OVERWROTE_ADMIN');await login(admin);
 });
 await step('B03.1','Consentimiento ausente y desactualizado','400/409 y cero cuentas de rechazo',async()=>{
  policy=(await call('/auth/privacy-policy')).json.data;ensure(policy.registrationAvailable&&policy.version==='synthetic-staging-v1','PRIVACY_LAB_NOT_READY');
  s1={email:prefix+'-s1@uamv.edu.ni',password:password(),cif:String(crypto.randomInt(10000000,99999999)),role:'STUDENT'};s2={...s1,email:prefix+'-s2@uamv.edu.ni',password:password(),cif:String(crypto.randomInt(10000000,99999999))};e1={...s1,email:prefix+'-e1@uamv.edu.ni',password:password(),cif:String(crypto.randomInt(10000000,99999999)),role:'ALUMNI'};e2={...e1,email:prefix+'-e2@example.invalid',password:password(),cif:String(crypto.randomInt(10000000,99999999))};er={...e2,email:prefix+'-er@example.invalid',password:password(),cif:String(crypto.randomInt(10000000,99999999))};Object.assign(fixtures.accounts,{s1,s2,e1,e2,er});
  const body={...s1,firstName:'Persona',lastName:'Sintetica',major:'Ingeniería en Sistemas',consentVersion:policy.version};await call('/auth/register/student',{method:'POST',body},400);await call('/auth/register/student',{method:'POST',body:{...body,consentAccepted:true,consentVersion:'old-synthetic'}},409);const rows=await sql(`SELECT count(*)::int AS n FROM "User" WHERE email=$1`,[s1.email]);ensure(rows[0].n===0,'FAILED_CONSENT_CREATED_ACCOUNT');
 });
 await step('B04.1','Padrón sintético importado por HTTP','Importación real de Excel QA, preservando registros previos',async()=>{
  const excel=remote("const Excel=require('exceljs');const source=require('./src/services/institutionalRosterSource');let old=[];const active=await db.systemSetting.findUnique({where:{key:'institutional_roster_active'}});if(active){old=(await source.readActive()).records;}const wb=new Excel.Workbook(),sh=wb.addWorksheet('Padron');sh.addRow(['cif','academicStatus','firstName','lastName','email','major','active','graduationYear','gender','faculty']);for(const r of old)sh.addRow([r.cif,r.academicStatus,r.firstName,r.lastName,r.institutionalEmail,r.major,r.active,r.graduationYear,r.gender,r.faculty]);for(const a of input.accounts)sh.addRow([a.cif,a.role,'Persona','Sintetica',a.email,'Ingeniería en Sistemas',true,2026,'Otro','Ingeniería']);return {bytes:(await wb.xlsx.writeBuffer()).toString('base64'),previous:old.length};",{accounts:[s1,s2,e1]});
  const r=await call('/admin/institutional-records/import',{method:'POST',token:admin.token,form:true,body:{file:{field:'file',name:prefix+'-padron.xlsx',mime:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',bytes:Buffer.from(excel.bytes,'base64')}}},[200,201]);return {status:r.status,preservedRows:excel.previous,addedRows:3};
 });
 async function register(account) {
  if(account.id)return;
  const r=await call('/auth/register/student',{method:'POST',body:{...account,firstName:'Persona',lastName:'Sintetica',major:'Ingeniería en Sistemas',gender:'Otro',graduationYear:2026,consentAccepted:true,consentVersion:policy.version}},201);account.requestId=r.json.data.verificationRequestId;account.id=(await sql(`SELECT id FROM "User" WHERE email=$1`,[account.email]))[0].id;return r;
 }
 async function verify(account) {
  const row=(await sql(`SELECT u."emailVerifiedAt",s."registrationReviewedAt" FROM "User" u JOIN "StudentProfile" s ON s."userId"=u.id WHERE u.id=$1`,[account.id]))[0];
  if(!row.emailVerifiedAt){const message=await mail(account,'Verifica');const code=(message.Text||'').match(/\b\d{6}\b/)?.[0];ensure(code,'OTP_NOT_IN_CAPTURE');const r=await call('/auth/email-verification/confirm',{method:'POST',body:{requestId:account.requestId,code,reviewRegistration:true}});account.reviewToken=r.json.data.reviewToken;}
  if(!row.registrationReviewedAt){if(!account.reviewToken){if(!account.token)await login(account);account.reviewToken=(await call('/auth/registration-review/resume',{method:'POST',token:account.token})).json.data.reviewToken;}await call('/auth/registration-review',{method:'PUT',token:account.reviewToken,body:{firstName:'Persona',lastName:'Sintetica',major:'Ingeniería en Sistemas',gender:'Otro',graduationYear:2026}});}
  account.reviewDone=true;await login(account);
 }
 await step('B04.2','Estudiantes completos y titularidad de correo','No canApply antes de OTP; luego revisión y sesión habilitadas',async()=>{
  for(const a of [s1,s2]){await register(a);const before=await login(a);if(!a.reviewDone)ensure(before.json.data.user.canApply===false,'APPLY_BEFORE_OTP');await verify(a);const me=await call('/auth/me',{token:a.token});ensure(me.json.data.canApply,'PARTICIPANT_NOT_ENABLED');const row=(await sql(`SELECT "privacyConsentVersion","emailVerifiedAt" FROM "User" WHERE id=$1`,[a.id]))[0];ensure(row.privacyConsentVersion===policy.version&&row.emailVerifiedAt,'CONSENT_OR_EMAIL_NOT_SAVED');}
 });
 await step('B05.1','Egresados en padrón, excepción y rechazo','Excepción exige evidencia; aprobación única; rechazo final no se revierte',async()=>{
  for(const a of [e1,e2]){await register(a);await verify(a);}
  await call('/admin/alumni/'+e2.id+'/decision',{method:'PATCH',token:admin.token,body:{status:'APPROVED',reason:'QA sintetica'}},409);
  for(const a of [e1,e2]){await call('/admin/alumni/'+a.id+'/decision',{method:'PATCH',token:admin.token,body:{status:'APPROVED',reason:'QA con documentos ficticios',evidenceReference:'Expediente sintetico '+prefix}});await call('/admin/alumni/'+a.id+'/decision',{method:'PATCH',token:admin.token,body:{status:'APPROVED',reason:'QA repeticion',evidenceReference:prefix}},409);}
  await register(er);await call('/admin/alumni/'+er.id+'/decision',{method:'PATCH',token:admin.token,body:{status:'REJECTED',reason:'Documento ficticio rechazado'}});await verify(er);const row=(await sql(`SELECT "approvalStatus","verifiedAt","emailVerifiedAt" FROM "User" WHERE id=$1`,[er.id]))[0];ensure(row.approvalStatus==='REJECTED'&&!row.verifiedAt&&row.emailVerifiedAt,'LATE_OTP_REVERSED_REJECTION');
 });
 await step('B06.1','Empresas registradas, aprobadas y rechazadas','Pendiente bloqueada; aprobada obliga cambiar clave; rechazado no habilita',async()=>{
  const companies=[];for(let i=0;i<3;i++){const a={email:prefix+'-company'+i+'@example.invalid',password:password()};const r=await call('/auth/register/company',{method:'POST',body:{email:a.email,companyName:'Empresa ficticia '+prefix+' '+i,contactName:'Contacto Sintetico',nif:prefix+'-'+i,sector:'Tecnología',phone:'00000000',location:'Managua',officeAddress:'Oficina de QA ficticia',consentAccepted:true,consentVersion:policy.version}},201);a.id=r.json.data.userId;const rows=await sql(`SELECT id FROM "CompanyProfile" WHERE "userId"=$1`,[a.id]);a.profileId=rows[0].id;companies.push(a);}
  [c1,c2,cr]=companies;Object.assign(fixtures.accounts,{c1,c2,cr});
  const pending=remote("return require('jsonwebtoken').sign({userId:input.id,role:'COMPANY',authVersion:0},process.env.JWT_SECRET,{expiresIn:'1m'});",{id:c1.id});await call('/company/dashboard',{token:pending},403);
  for(const a of [c1,c2]){await call('/admin/companies/'+a.profileId+'/approve',{method:'PATCH',token:admin.token,body:{reason:'QA sintetica aprobada'}});const m=await mail(a,'aprobada');const temp=(m.Text||'').match(/Contraseña temporal[:\s]+([^\s]+)/i)?.[1];ensure(temp,'TEMP_PASSWORD_NOT_IN_CAPTURE');a.password=temp;const r=await login(a);ensure(r.json.data.mustChangePassword,'COMPANY_INITIAL_CHANGE_MISSING');const old=a.token;await call('/company/dashboard',{token:old},403);a.password=password();await call('/auth/change-password',{method:'PATCH',token:old,body:{newPassword:a.password}});await call('/auth/me',{token:old},401);await login(a);await call('/company/dashboard',{token:a.token});}
  await call('/admin/companies/'+cr.profileId+'/reject',{method:'PATCH',token:admin.token,body:{reason:'Solicitud ficticia rechazada por QA'}});const row=(await sql(`SELECT "approvalStatus" FROM "CompanyProfile" WHERE id=$1`,[cr.profileId]))[0];ensure(row.approvalStatus==='REJECTED','COMPANY_REJECTION_NOT_SAVED');
 });
 // Remaining integrated scenarios appended below.

 await step('B09.1','CV válido/invalidado/límite y reemplazo inmutable','400 para inválido y >5MiB; 200 privado para documento propio',async()=>{
  for(const a of [s1,s2]){await call('/profile/student/cv',{method:'POST',token:a.token,form:true,body:{file:{field:'cv',name:'CV-ficticio.pdf',bytes:pdf}}});a.cv=(await sql(`SELECT "currentCvDocumentId" AS id FROM "StudentProfile" WHERE "userId"=$1`,[a.id]))[0].id;}
  await call('/profile/student/cv',{method:'POST',token:s1.token,form:true,body:{file:{field:'cv',name:'invalido.pdf',bytes:Buffer.from('%PDF-1.4 basura ficticia EOF')}}},400);
  await call('/profile/student/cv',{method:'POST',token:s1.token,form:true,body:{file:{field:'cv',name:'demasiado.pdf',bytes:Buffer.alloc(5*1024*1024+1)}}},400);
  const own=await call('/profile/student/cv/download',{token:s1.token});ensure(own.bytes.equals(pdf),'CV_BYTES_CHANGED');ensure(/private/.test(own.headers['cache-control'])&&/no-store/.test(own.headers['cache-control']),'CV_CACHE_UNSAFE');
 });
 async function createJob(account,status='OPEN') {
  const r=await call('/company/jobs',{method:'POST',token:account.token,body:{title:'Pasantia ficticia '+prefix,description:'Escenario privado de QA sintetico',requirements:'Programacion de prueba',opportunityType:'INTERNSHIP',targetCareers:['Ingeniería en Sistemas'],sector:'Tecnología',modality:'REMOTE',slotsAvailable:3,applicationLimit:10,schedule:'Horario ficticio',contactDetails:account.email,benefitsConditions:'Aprendizaje sintetico',applicationDeadline:new Date(Date.now()+86400000*7).toISOString()}},201);
  const job={id:r.json.data.id};ensure(job.id,'JOB_ID_MISSING');fixtures.jobs.push(job);
  await call('/participants/jobs/'+job.id,{token:s1.token},404);
  const event=(await sql(`SELECT id FROM "JobEvent" WHERE "jobId"=$1 AND "eventType"='EV_JOB_02' ORDER BY "createdAt" DESC LIMIT 1`,[job.id]))[0];
  await call('/admin/jobs/'+job.id+'/status',{method:'PATCH',token:admin.token,body:{status,reason:'Decision ficticia QA',reviewRequestEventId:event.id}});
  const row=(await sql(`SELECT status,"currentVersionId" FROM "Job" WHERE id=$1`,[job.id]))[0];ensure(row.status===status,'MODERATION_NOT_SAVED');job.version=row.currentVersionId;return job;
 }
 await step('B10.1','Vacantes moderadas con versión y rechazo','No visible pendiente; OPEN visible; REJECTED no visible',async()=>{
  job1=await createJob(c1);job2=await createJob(c2);await call('/participants/jobs/'+job1.id,{token:s1.token});await call('/company/notification-preferences',{method:'PATCH',token:c1.token,body:{jobApproval:false}});const rejected=await createJob(c1,'REJECTED');await call('/participants/jobs/'+rejected.id,{token:s1.token},404);
 });
 async function apply(account,job,expect=201,key=crypto.randomUUID()) {
  const body={jobVersionId:job.version,idempotencyId:key,cvDocumentId:account.cv};const r=await call('/participants/jobs/'+job.id+'/apply',{method:'POST',token:account.token,body},expect);return {id:r.json.data?.applicationId,key,body,jobId:job.id};
 }
 await step('B10.2','Postulaciones e idempotencia de intención','201 inicial/200 replay; una fila y misma identidad; duplicado409',async()=>{
  app1=await apply(s1,job1);fixtures.applications.push(app1);const replay=await call('/participants/jobs/'+job1.id+'/apply',{method:'POST',token:s1.token,body:app1.body});ensure(replay.json.data.applicationId===app1.id&&replay.json.data.idempotentReplay,'REPLAY_CHANGED_RESULT');await apply(s1,job1,409);
  const state=await call('/participants/application-attempts/'+app1.key+'?jobId='+job1.id,{token:s1.token});ensure(state.json.data.state==='SUCCEEDED','INTENT_NOT_CONFIRMED');
  await call('/company/notification-preferences',{method:'PATCH',token:c2.token,body:{newApplicants:false}});app2=await apply(s2,job2);fixtures.applications.push(app2);const rows=await sql(`SELECT count(*)::int AS n FROM "Application" WHERE "userId"=$1 AND "jobId"=$2`,[s1.id,job1.id]);ensure(rows[0].n===1,'DUPLICATED_APPLICATION');
 });
 await step('B09.2','CV posterior no modifica historial de postulación','Nuevo CvDocument en perfil; postulación conserva bytes y documento anteriores',async()=>{
  const changed=Buffer.from(pdf.toString().replace('612 792','613 792'));await call('/profile/student/cv',{method:'PATCH',token:s1.token,form:true,body:{file:{field:'cv',name:'CV-ficticio-actualizado.pdf',bytes:changed}}});s1.latestCv=(await sql(`SELECT "currentCvDocumentId" AS id FROM "StudentProfile" WHERE "userId"=$1`,[s1.id]))[0].id;ensure(s1.latestCv!==s1.cv,'CV_WAS_OVERWRITTEN');const r=await call('/participants/applications/'+app1.id+'/cv',{token:s1.token});ensure(r.bytes.equals(pdf),'HISTORICAL_CV_CHANGED');await call('/participants/jobs/'+job1.id+'/apply',{method:'POST',token:s1.token,body:{...app1.body,cvDocumentId:s1.latestCv}},409);
 });
 const auth=[];
 async function authcase(label,endpoint,actor,expected,method='GET',body,headers={}){const r=await call(endpoint,{token:actor?.token,method,body,headers},expected);auth.push({label,expected,obtained:r.status});}
 await step('B08.1','25 controles cruzados en staging con fixtures reales','Dueño/admin autorizado; ajenos sin lectura ni mutación; sesión/purpose/rol comprobados',async()=>{
  const cv='/participants/applications/'+app1.id+'/cv',company='/company/applications/'+app1.id+'/cv',doc='/applications/'+app1.id+'/documents/';
  await authcase('sin sesión',cv,null,401);await authcase('CV propio',cv,s1,200);await authcase('CV otro participante',cv,s2,404);await authcase('empresa propietaria',company,c1,200);await authcase('empresa ajena',company,c2,403);await authcase('participante ruta empresa',company,s1,403);await authcase('admin historial',doc+s1.cv,admin,200);await authcase('empresa ajena historial',doc+s1.cv,c2,404);await authcase('participante ajeno historial',doc+s1.cv,s2,404);await authcase('documento no relacionado',doc+s2.cv,c1,404);await authcase('postulantes otra empresa','/company/jobs/'+job1.id+'/applications',c2,403);await authcase('cambio estado ajeno','/company/applications/'+app1.id+'/status',c2,404,'PATCH',{status:'REVIEWING'});
  ensure((await sql(`SELECT status FROM "Application" WHERE id=$1`,[app1.id]))[0].status==='PENDING','FOREIGN_MUTATION');await authcase('participante no admin','/admin/workspace/companies',s1,403);await authcase('admin positivo','/admin/workspace/companies',admin,200);await authcase('referencia perfil ignorada','/profile/student',s1,200,'PATCH',{firstName:'Persona',cvUrl:'local_cv:../../QA-outside.pdf',currentCvDocumentId:s2.cv});ensure((await sql(`SELECT "currentCvDocumentId" AS id FROM "StudentProfile" WHERE "userId"=$1`,[s1.id]))[0].id===s1.latestCv,'FORGED_CV_REFERENCE_WRITTEN');
  const notice=(await sql(`SELECT id FROM "Notification" WHERE "userId"=$1 AND channel='IN_APP' LIMIT 1`,[c1.id]))[0];ensure(notice,'NOTICE_MISSING');await authcase('aviso propio','/notifications/'+notice.id,c1,200);await authcase('aviso ajeno','/notifications/'+notice.id,c2,404);await authcase('cookie no es sesión','/notifications/read-all',null,401,'PATCH',undefined,{Cookie:'access_token='+s1.token});
  const sign=extra=>remote("return require('jsonwebtoken').sign({userId:input.id,role:'STUDENT',authVersion:0,...input.extra},process.env.JWT_SECRET,{expiresIn:60});",{id:s1.id,extra});
  await authcase('JWT revisión no sesión','/notifications',null,401,'GET',undefined,{Authorization:'Bearer '+sign({purpose:'REGISTRATION_REVIEW'})});await authcase('rol firmado no coincide DB','/notifications',null,401,'GET',undefined,{Authorization:'Bearer '+sign({role:'ADMIN'})});
  const device=crypto.randomUUID(),endpoint='/notifications/devices/'+device;await authcase('registrar instalación propia',endpoint,s1,200,'PUT',{token:'synthetic-no-fcm-'+device,platform:'android'});await authcase('DELETE instalación ajena inocuo',endpoint,s2,200,'DELETE');ensure((await sql(`SELECT enabled FROM "PushInstallation" WHERE id=$1`,[device]))[0].enabled,'FOREIGN_DELETE_DISABLED_DEVICE');await authcase('reasignar instalación',endpoint,s2,200,'PUT',{token:'synthetic-no-fcm-rotated-'+device,platform:'android'});ensure((await sql(`SELECT "userId" FROM "PushInstallation" WHERE id=$1`,[device]))[0].userId===s2.id,'DEVICE_NOT_REASSIGNED');
  const expired=remote("return require('jsonwebtoken').sign({userId:input.id,role:'STUDENT',authVersion:0},process.env.JWT_SECRET,{expiresIn:-1});",{id:s1.id});await authcase('token expirado','/notifications',null,401,'GET',undefined,{Authorization:'Bearer '+expired});await authcase('historial propio','/participants/applications/'+app1.id+'/history',s1,200);ensure(auth.length===25,'AUTH_CASE_COUNT');fs.writeFileSync(path.join(dir,'authorization-25.json'),JSON.stringify(auth,null,2),{mode:0o600});
 });
 await step('B11.1','Avisos reales y lectura/contador','APPLICATION_STATUS, NEW_APPLICANT y VACANCY_STATUS; metadatos coherentes; lectura idempotente',async()=>{
  await call('/company/applications/'+app1.id+'/status',{method:'PATCH',token:c1.token,body:{status:'REVIEWING'}});await call('/company/applications/'+app1.id+'/status',{method:'PATCH',token:c1.token,body:{status:'ACCEPTED'}});await call('/company/applications/'+app1.id+'/status',{method:'PATCH',token:c1.token,body:{status:'REVIEWING'}},409);
  const rows=await sql(`SELECT id,type,metadata FROM "Notification" WHERE channel='IN_APP' AND "userId" IN ($1,$2) AND type IN ('APPLICATION_STATUS','NEW_APPLICANT','VACANCY_STATUS')`,[s1.id,c1.id]);ensure(['APPLICATION_STATUS','NEW_APPLICANT','VACANCY_STATUS'].every(t=>rows.some(r=>r.type===t)),'PILOT_NOTICE_MISSING');
  const n=rows.find(r=>r.type==='APPLICATION_STATUS');ensure(n.metadata.applicationId===app1.id,'NOTICE_TARGET_METADATA_WRONG');await call('/notifications/'+n.id,{token:s1.token});await call('/notifications/'+n.id+'/read',{method:'PATCH',token:s1.token});await call('/notifications/'+n.id+'/read',{method:'PATCH',token:s1.token});const count=(await sql(`SELECT count(*)::int AS n FROM "Notification" WHERE "userId"=$1 AND channel='IN_APP' AND "isRead"=false`,[s1.id]))[0].n;const inbox=(await call('/notifications',{token:s1.token})).json.data;ensure(inbox.unreadCount===count,'INBOX_COUNTER_MISMATCH');await call('/notifications/read-all',{method:'PATCH',token:s1.token});ensure((await sql(`SELECT count(*)::int AS n FROM "Notification" WHERE "userId"=$1 AND channel='IN_APP' AND "isRead"=false`,[s1.id]))[0].n===0,'READ_ALL_FAILED');return {types:[...new Set(rows.map(r=>r.type))],counterBeforeReadAll:count};
 });
 await step('B12.1','Preferencias y recurso ausente','IN_APP y EMAIL independientes; 404 sin datos; empresa sin newApplicants',async()=>{
  const before=await sql(`SELECT channel,count(*)::int AS n FROM "Notification" WHERE "userId"=$1 AND type='APPLICATION_STATUS' GROUP BY channel`,[s2.id]);ensure(before.length===0,'UNEXPECTED_INITIAL_APPLICATION_NOTICE');
  await call('/notifications/preferences',{method:'PATCH',token:s2.token,body:{applicationUpdates:false,applicationEmail:true}});await call('/company/applications/'+app2.id+'/status',{method:'PATCH',token:c2.token,body:{status:'REVIEWING'}});let rows=await sql(`SELECT channel FROM "Notification" WHERE "userId"=$1 AND type='APPLICATION_STATUS'`,[s2.id]);ensure(rows.length===1&&rows[0].channel==='EMAIL','PREFERENCES_COUPLED');
  await call('/notifications/preferences',{method:'PATCH',token:s2.token,body:{applicationUpdates:true,applicationEmail:false}});await call('/company/applications/'+app2.id+'/status',{method:'PATCH',token:c2.token,body:{status:'REJECTED'}});rows=await sql(`SELECT channel FROM "Notification" WHERE "userId"=$1 AND type='APPLICATION_STATUS'`,[s2.id]);ensure(rows.filter(r=>r.channel==='EMAIL').length===1&&rows.filter(r=>r.channel==='IN_APP').length===1,'EMAIL_PREFERENCE_IGNORED');
  ensure((await sql(`SELECT count(*)::int AS n FROM "Notification" WHERE "userId"=$1 AND type='NEW_APPLICANT' AND channel='IN_APP'`,[c2.id]))[0].n===0,'COMPANY_PREFERENCE_IGNORED');await call('/notifications/'+crypto.randomUUID(),{token:s1.token},404);await call('/participants/applications/'+crypto.randomUUID()+'/cv',{token:s1.token},404);
 });
 await step('B07.1','Recuperación, consumo único y revocación','OTP por Mailpit, reset único; sesión previa y clave anterior denegadas',async()=>{
  await call('/auth/login',{method:'POST',body:{email:s1.email,password:'IncorrectaSintetica9!'}},401);const old=s1.token;await call('/auth/forgot-password',{method:'POST',body:{email:s1.email}});const m=await mail(s1,'Recuperación');const code=(m.Text||'').match(/\b\d{6}\b/)?.[0];ensure(code,'RESET_OTP_NOT_IN_CAPTURE');await call('/auth/verify-otp',{method:'POST',body:{email:s2.email,otp:code}},400);s1.password=password();const body={email:s1.email,token:code,newPassword:s1.password};await call('/auth/reset-password',{method:'POST',body});await call('/auth/reset-password',{method:'POST',body},409);await call('/auth/me',{token:old},401);await login(s1);await call('/auth/me',{token:s1.token});
 });
 await step('B13.1','Cuota lectura por cuenta y recuperación real','429 + Retry-After; otra cuenta sigue; recuperación sin reiniciar ni alterar límites',async()=>{
  let blocked;const begin=Date.now();for(let i=0;i<245;i++){const r=await api('/api/notifications',{token:s2.token});if(r.status===429){blocked=r;break;}ensure(r.status===200,'UNEXPECTED_RATE_STATUS');}
  ensure(blocked&&Number(blocked.headers['retry-after'])>0,'RATE_LIMIT_NOT_ENFORCED');await call('/notifications',{token:s1.token});const seconds=Math.min(65,Number(blocked.headers['retry-after'])+1);console.log('RATE_WINDOW_WAIT_SECONDS='+seconds);await sleep(seconds*1000);await call('/notifications',{token:s2.token});return {retryAfter:Number(blocked.headers['retry-after']),elapsedMs:Date.now()-begin};
 });
 }catch(e){console.error('ACCEPTANCE_SCENARIO_STOPPED: see sanitized results');}
 finally{save();}
 const latest=[...new Map(results.map(r=>[r.id,r])).values()];const summary={pass:latest.filter(r=>r.status==='PASS').length,fail:latest.filter(r=>r.status==='FAIL').length,prefix};console.log(JSON.stringify(summary));if(summary.fail)process.exitCode=2;
}
if(require.main===module)main(process.argv[2],process.argv[3]).catch(()=>{console.error('ACCEPTANCE_GUARD_OR_SETUP_FAILED');process.exitCode=1;});
