'use strict';
const test=require('node:test');const assert=require('node:assert/strict');
if(process.env.RUN_DATABASE_TESTS!=='1')test('identidad SQL requiere runner aislado',{skip:true},()=>{});
else{
 const target=new URL(process.env.TEST_DATABASE_URL||'invalid:');if(!['postgres:','postgresql:'].includes(target.protocol)||!['127.0.0.1','localhost'].includes(target.hostname)||!/^\/uam_test_[a-z0-9_]+$/.test(target.pathname))throw new Error('BD de pruebas local obligatoria.');
 process.env.DATABASE_URL=target.href;process.env.NODE_ENV='test';process.env.MAIL_MODE='disabled';process.env.AUTH_RATE_LIMIT_MAX='10000';process.env.JWT_SECRET='uam_security_sql_test_only_2026_key';process.env.OTP_SECRET=require('node:crypto').randomBytes(32).toString('hex');
 const fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto'),jwt=require('jsonwebtoken'),ExcelJS=require('exceljs');
 const db=require('../src/config/prisma');const {fixtureAccess}=require('./fixtures/accessSession.cjs');const security=require('../src/services/securityChallengeService');
 test('identidad y recuperación reales: errores, titularidad, rollback, excepciones y concurrencia',async t=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'uam-security-sql-'));process.env.INSTITUTIONAL_ROSTER_DIR=dir;
  const app=require('../src/index');const server=await new Promise(resolve=>{const s=app.listen(0,'127.0.0.1',()=>resolve(s));});const url=`http://127.0.0.1:${server.address().port}/api`;
  t.after(async()=>{await new Promise(r=>server.close(r));await db.$disconnect();await fs.rm(dir,{recursive:true,force:true});});
  const run=crypto.randomUUID().slice(0,8);const admin=await db.user.create({data:{email:`admin-${run}@example.invalid`,passwordHash:'fixture',role:'ADMIN'}});const adminToken=await fixtureAccess(db,admin);
  async function api(endpoint,{body,method='GET',token}={}){const res=await fetch(url+endpoint,{method,headers:{...(body?{'Content-Type':'application/json'}:{}),...(token?{Authorization:`Bearer ${token}`}:{})},...(body?{body:JSON.stringify(body)}:{})});return{status:res.status,body:await res.json()};}
  const students=[0,1].map((v)=>({cif:`26${String(crypto.randomInt(0,1000000)).padStart(6,'0')}`,email:`prueba${v}${run}@uamv.edu.ni`,firstName:'Ana María',lastName:'López Hernández',major:'Ingeniería',role:'STUDENT',password:'PruebaClave2026!',consentAccepted:true,consentVersion:'pilot-2026-10-24'}));
  async function otp(email){const user=await db.user.findUnique({where:{email}});const c=await db.emailVerificationChallenge.findUnique({where:{userId:user.id}});const n=await db.notification.findFirst({where:{userId:user.id,channel:'EMAIL',type:'SECURITY'},orderBy:{createdAt:'desc'}});return{user,c,code:security.decryptSecurityMail(n.metadata.securityPayload).code};}
  await t.test('sin Excel responde503; consentimiento ausente400; no crea cuenta',async()=>{
   await db.systemSetting.deleteMany({where:{key:'institutional_roster_active'}});
   assert.equal((await api('/auth/register/student',{method:'POST',body:students[0]})).status,503);
   assert.equal((await api('/auth/register/student',{method:'POST',body:{...students[0],consentAccepted:false}})).status,400);
   assert.equal(await db.user.count({where:{email:students[0].email}}),0);
  });
  const workbook=new ExcelJS.Workbook();const sheet=workbook.addWorksheet('Padron');const keys=['cif','academicStatus','firstName','lastName','email','major','active','graduationYear','gender','faculty'];sheet.addRow(keys);for(const s of students)sheet.addRow([s.cif,'STUDENT',s.firstName,s.lastName,s.email,s.major,true,2027,'Femenino','Ingeniería']);
  const source=require('../src/services/institutionalRosterSource');const activated=await source.activateRoster({buffer:Buffer.from(await workbook.xlsx.writeBuffer()),actorUserId:admin.id});
  let account,login;
  await t.test('consulta CIF sin PII; correo distinto y ADMINbypass rechazados; OTP requiere confirmación',async()=>{
   const check=await api('/auth/institutional-check',{method:'POST',body:{cif:students[0].cif}});assert.equal(check.status,200);assert.equal(check.body.data.eligible,true);assert.equal(JSON.stringify(check.body).includes(students[0].email),false);
   assert.equal((await api('/auth/register/student',{method:'POST',body:{...students[0],email:'ajeno@uamv.edu.ni'}})).status,400);
   const r=await api('/auth/register/student',{method:'POST',body:students[0]});assert.equal(r.status,201,JSON.stringify(r.body));assert.equal(r.body.data.canApply,false);
   account=(await otp(students[0].email)).user;
   const override=await api(`/admin/students/${account.id}/verify`,{method:'PATCH',token:adminToken,body:{reason:'Intento de omitir titularidad'}});assert.equal(override.status,409);
   login=await api('/auth/login',{method:'POST',body:{email:students[0].email,password:students[0].password}});assert.equal(login.body.data.user.canApply,false);assert.equal(login.body.data.requiresEmailVerification,true);
  });
  await t.test('OTP fallido5veces se conserva; expira y limita reenvíos60s/3hora',async()=>{
   const {c,code}=await otp(students[0].email);assert.notEqual(c.codeHash,code);
   assert.equal((await api('/auth/email-verification/request',{method:'POST',body:{requestId:c.id}})).status,429);
   await db.emailVerificationChallenge.update({where:{id:c.id},data:{expiresAt:new Date(Date.now()-1)}});
   assert.equal((await api('/auth/email-verification/confirm',{method:'POST',body:{requestId:c.id,code}})).status,400);
   await db.emailVerificationChallenge.update({where:{id:c.id},data:{expiresAt:new Date(Date.now()+900000)}});
   for(let i=0;i<5;i++){const r=await api('/auth/email-verification/confirm',{method:'POST',body:{requestId:c.id,code:code==='999999'?'999998':'999999'}});assert.equal(r.status,i===4?429:400);}
   assert.equal((await db.emailVerificationChallenge.findUnique({where:{id:c.id}})).attempts,5);
   assert.equal((await api('/auth/email-verification/confirm',{method:'POST',body:{requestId:c.id,code}})).status,429);
   for(let i=0;i<2;i++){await db.emailVerificationChallenge.update({where:{id:c.id},data:{sentAt:new Date(Date.now()-61000)}});assert.equal((await api('/auth/email-verification/request',{method:'POST',body:{requestId:c.id}})).status,200);}
   await db.emailVerificationChallenge.update({where:{id:c.id},data:{sentAt:new Date(Date.now()-61000)}});assert.equal((await api('/auth/email-verification/request',{method:'POST',body:{requestId:c.id}})).status,429);
   const fresh=await otp(students[0].email);assert.equal((await api('/auth/email-verification/confirm',{method:'POST',body:{requestId:c.id,code:fresh.code}})).status,200);
   assert.equal((await api('/auth/email-verification/confirm',{method:'POST',body:{requestId:c.id,code:fresh.code}})).status,409);
  });
  await t.test('fallo SQL de auditoría revierte verificación y consumo del OTP',async()=>{
   assert.equal((await api('/auth/register/student',{method:'POST',body:students[1]})).status,201);const {c,code,user}=await otp(students[1].email);
   await db.$executeRawUnsafe(`CREATE FUNCTION uam_test_deny_identity() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW."eventType"::text='EV_ID_01' THEN RAISE EXCEPTION 'Auditoría no disponible'; END IF; RETURN NEW; END; $$`);
   await db.$executeRawUnsafe(`CREATE TRIGGER uam_test_deny_identity BEFORE INSERT ON "ActivityLog" FOR EACH ROW EXECUTE FUNCTION uam_test_deny_identity()`);
   try{assert.equal((await api('/auth/email-verification/confirm',{method:'POST',body:{requestId:c.id,code}})).status,500);assert.equal((await db.user.findUnique({where:{id:user.id}})).emailVerifiedAt,null);assert.equal((await db.emailVerificationChallenge.findUnique({where:{id:c.id}})).consumedAt,null);}
   finally{await db.$executeRawUnsafe('DROP TRIGGER uam_test_deny_identity ON "ActivityLog"');await db.$executeRawUnsafe('DROP FUNCTION uam_test_deny_identity()');}
   assert.equal((await api('/auth/email-verification/confirm',{method:'POST',body:{requestId:c.id,code}})).status,200);
  });
  await t.test('ALUMNI ausente exige correo confirmado y evidencia individual, no lote',async()=>{
   const body={...students[0],cif:`16${String(crypto.randomInt(0,1000000)).padStart(6,'0')}`,email:`egresado-${run}@uamv.edu.ni`,role:'ALUMNI'};const r=await api('/auth/register/student',{method:'POST',body});assert.equal(r.status,201);const {user,c,code}=await otp(body.email);
   assert.equal((await api('/auth/email-verification/confirm',{method:'POST',body:{requestId:c.id,code}})).status,200);
   const batch=await api('/admin/alumni/batch-approve',{method:'POST',token:adminToken,body:{userIds:[user.id],status:'APPROVED',reason:'Documento revisado'}});assert.equal(batch.status,409);
   const noEvidence=await api(`/admin/alumni/${user.id}/decision`,{method:'PATCH',token:adminToken,body:{status:'APPROVED',reason:'Documento revisado'}});assert.equal(noEvidence.status,409);
   const decision={status:'APPROVED',reason:'Título revisado por coordinación',evidenceReference:'Expediente piloto sintético2026'};
   const approved=await api(`/admin/alumni/${user.id}/decision`,{method:'PATCH',token:adminToken,body:decision});assert.equal(approved.status,200,JSON.stringify(approved.body));
   assert.equal((await api(`/admin/alumni/${user.id}/decision`,{method:'PATCH',token:adminToken,body:decision})).status,409);
  });
  await t.test('recuperación enlazada a correo, un solo consumo concurrente y revocación JWT',async()=>{
   const email=students[0].email;const current=await api('/auth/login',{method:'POST',body:{email,password:students[0].password}});const token=current.body.data.token;
   assert.equal((await api('/auth/forgot-password',{method:'POST',body:{email:'ausente@example.invalid'}})).status,200);
   assert.equal((await api('/auth/forgot-password',{method:'POST',body:{email}})).status,200);
   const n=await db.notification.findFirst({where:{userId:account.id,type:'SECURITY',eventKey:{startsWith:'SECURITY:RESET:'}},orderBy:{createdAt:'desc'}});const code=security.decryptSecurityMail(n.metadata.securityPayload).code;
   assert.equal((await api('/auth/verify-otp',{method:'POST',body:{code}})).status,400);
   assert.equal((await api('/auth/verify-otp',{method:'POST',body:{email:students[1].email,otp:code}})).status,400);
   const body={email,token:code,newPassword:'OtraClaveNueva2026!'};const results=await Promise.all([api('/auth/reset-password',{method:'POST',body}),api('/auth/reset-password',{method:'POST',body})]);assert.deepEqual(results.map(r=>r.status).sort(),[200,409]);
   assert.equal((await api('/auth/me',{token})).status,401);
   assert.equal((await api('/auth/login',{method:'POST',body:{email,password:'OtraClaveNueva2026!'}})).status,200);
  });
  await t.test('rotación independiente por HTTP: login, JWT ausente/expirado, OTP anterior y nueva sesión',async()=>{
   const jwtBefore=process.env.JWT_SECRET,otpBefore=process.env.OTP_SECRET;
   const email=students[0].email,password='OtraClaveNueva2026!';
   const verify=otp=>api('/auth/verify-otp',{method:'POST',body:{email,otp}});
   try{
    const login=await api('/auth/login',{method:'POST',body:{email,password}});
    assert.equal(login.status,200);
    const token=login.body.data.token;
    assert.equal((await api('/auth/me',{token})).status,200);
    assert.equal((await api('/auth/me')).status,401);
    const user=await db.user.findUnique({where:{email}});
    const claims={userId:user.id, role:user.role, authVersion:user.authVersion};
    const expired=jwt.sign(claims,jwtBefore,{algorithm:'HS256',expiresIn:-1});
    assert.equal((await api('/auth/me',{token:expired})).status,401);
    await db.passwordResetToken.updateMany({where:{userId:user.id},data:{sentAt:new Date(Date.now()-61000)}});
    assert.equal((await api('/auth/forgot-password',{method:'POST',body:{email}})).status,200);
    const latest=()=>db.notification.findFirst({where:{userId:user.id,type:'SECURITY',eventKey:{startsWith:'SECURITY:RESET:'}},orderBy:{createdAt:'desc'}});
    const queued=await latest();
    const oldCode=security.decryptSecurityMail(queued.metadata.securityPayload).code;
    process.env.JWT_SECRET=crypto.randomBytes(32).toString('hex');
    assert.equal((await api('/auth/me',{token})).status,401);
    assert.equal((await verify(oldCode)).status,200);
    const otpSigned=jwt.sign(claims,otpBefore,{algorithm:'HS256',expiresIn:60});
    assert.equal((await api('/auth/me',{token:otpSigned})).status,401);
    const next=await api('/auth/login',{method:'POST',body:{email,password}});
    assert.equal(next.status,200);
    assert.equal((await api('/auth/me',{token:next.body.data.token})).status,200);
    process.env.OTP_SECRET=crypto.randomBytes(32).toString('hex');
    assert.equal((await verify(oldCode)).status,400);
    assert.throws(()=>security.decryptSecurityMail(queued.metadata.securityPayload));
    assert.equal((await api('/auth/me',{token:next.body.data.token})).status,200);
    await db.passwordResetToken.updateMany({where:{userId:user.id},data:{sentAt:new Date(Date.now()-61000),sendCount:1}});
    assert.equal((await api('/auth/forgot-password',{method:'POST',body:{email}})).status,200);
    const fresh=await latest();
    const newCode=security.decryptSecurityMail(fresh.metadata.securityPayload).code;
    assert.equal((await verify(newCode)).status,200);
    delete process.env.OTP_SECRET;
    const known=await api('/auth/forgot-password',{method:'POST',body:{email}});
    const unknown=await api('/auth/forgot-password',{method:'POST',body:{email:'missing@example.invalid'}});
    assert.equal(known.status,503);
    assert.deepEqual(known,unknown);
    assert.equal((await api('/auth/me',{token:next.body.data.token})).status,200);
   }finally{process.env.JWT_SECRET=jwtBefore;process.env.OTP_SECRET=otpBefore;}
  });

  await t.test('aprobación concurrente de empresa sólo genera una decisión y un correo cifrado',async()=>{
   const user=await db.user.create({data:{email:`empresa-${run}@example.invalid`,passwordHash:'fixture',role:'COMPANY'}});const profile=await db.companyProfile.create({data:{userId:user.id,companyName:'Empresa sintética',contactName:'Ana López',nif:run,sector:'Tecnología',phone:'00000000',location:'Managua',approvalStatus:'PENDING'}});
   const r=await Promise.all([api(`/admin/companies/${profile.id}/approve`,{method:'PATCH',token:adminToken,body:{}}),api(`/admin/companies/${profile.id}/approve`,{method:'PATCH',token:adminToken,body:{}})]);assert.equal(r.filter(x=>x.status===200).length,1);assert.ok(r.some(x=>[400,409].includes(x.status)));
   assert.equal(await db.approvalDecision.count({where:{companyProfileId:profile.id}}),1);
   const messages=await db.notification.findMany({where:{userId:user.id,channel:'EMAIL'}});assert.equal(messages.length,1);assert.equal(messages[0].deliveryStatus,'PENDING');assert.equal(JSON.stringify(messages).includes('Contraseña temporal'),false);
  });
  await t.test('confirmar correo después de rechazo no revierte decisión final',async()=>{
   for(const role of ['STUDENT','ALUMNI']){
    const body={...students[0],cif:`26${String(crypto.randomInt(0,1000000)).padStart(6,'0')}`,email:`rechazo-${role.toLowerCase()}-${run}@uamv.edu.ni`,role};
    if(role==='STUDENT'){
     const active=await source.readActive();const w=new ExcelJS.Workbook();const sh=w.addWorksheet('Padron');sh.addRow(keys);for(const r of active.records)sh.addRow([r.cif,r.academicStatus,'Ana María','López Hernández',r.institutionalEmail,r.major,true,2027,'Femenino','Ingeniería']);sh.addRow([body.cif,role,'Ana María','López Hernández',body.email,'Ingeniería',true,2027,'Femenino','Ingeniería']);await source.activateRoster({buffer:Buffer.from(await w.xlsx.writeBuffer()),actorUserId:admin.id});
    }
    assert.equal((await api('/auth/register/student',{method:'POST',body})).status,201);
    const {user,c,code}=await otp(body.email);
    const path=role==='STUDENT'?`/admin/students/${user.id}/verify`:`/admin/alumni/${user.id}/decision`;
    assert.equal((await api(path,{method:'PATCH',token:adminToken,body:{verificationResult:'REJECTED',status:'REJECTED',reason:'Datos rechazados por coordinación'}})).status,200);
    assert.equal((await api('/auth/email-verification/confirm',{method:'POST',body:{requestId:c.id,code}})).status,200);
    const updated=await db.user.findUnique({where:{id:user.id}});assert.equal(updated.approvalStatus,'REJECTED');assert.equal(updated.verifiedAt,null);assert.ok(updated.emailVerifiedAt);
   }
  });
  await t.test('fuente alterada503 y documentos/correos privados no quedan expuestos',async()=>{
   const current=await api('/auth/login',{method:'POST',body:{email:students[0].email,password:'OtraClaveNueva2026!'}});const token=current.body.data.token;
   assert.equal((await api('/admin/institutional-records',{token})).status,403);
   const notifications=await api('/notifications',{token});assert.equal(notifications.status,200);assert.equal(JSON.stringify(notifications.body).includes('securityPayload'),false);
   const currentSource=await source.readActive();const file=path.join(dir,currentSource.source.sha256+'.xlsx');await fs.appendFile(file,'alterado');
   assert.equal((await api('/auth/institutional-check',{method:'POST',body:{cif:students[0].cif}})).status,503);

  });
 });
}
