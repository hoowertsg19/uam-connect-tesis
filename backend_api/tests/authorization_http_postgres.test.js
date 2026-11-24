"use strict";
const test=require('node:test'),assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs/promises'),crypto=require('node:crypto');
const {createRequire}=require('node:module'),root=path.resolve(__dirname,'..'),req=createRequire(path.join(root,'package.json'));
if(process.env.RUN_DATABASE_TESTS!=='1'){test('autorizacion HTTP PostgreSQL aislada',{skip:'Requiere runner PostgreSQL aislado'},()=>{});}else{
const u=new URL(process.env.TEST_DATABASE_URL||'invalid:');if(process.env.RUN_DATABASE_TESTS!=='1'||!['localhost','127.0.0.1'].includes(u.hostname)||!/^\/uam_test_[a-z0-9_]+$/.test(u.pathname))throw Error('Isolated database required');
process.env.DATABASE_URL=u.href;process.env.NODE_ENV='test';process.env.MAIL_MODE='disabled';process.env.PUSH_ENABLED='false';
const db=req('./src/config/prisma'),{fixtureAccess}=require('./fixtures/accessSession.cjs');
test('HTTP BOLA/CV/session/push with real synthetic PostgreSQL users',async()=>{
 const dir=await fs.mkdtemp(path.join(require('node:os').tmpdir(),'uam-bola-sandbox-'));process.env.CV_STORAGE_DRIVER='local';process.env.CV_LOCAL_DIR=dir;
 const events=[];let server;
 try{
 const pdf=req('./tests/corePdfFixture')(),salt=crypto.randomUUID();
 async function user(role,name){return db.user.create({data:{role,email:name+'-'+salt+'@example.invalid',passwordHash:'synthetic-unused',...(role==='COMPANY'?{companyProfile:{create:{companyName:name,contactName:'Synthetic',nif:name+'-'+salt,sector:'Testing',phone:'00000000',location:'Synthetic',approvalStatus:'APPROVED'}}}:{})},include:{companyProfile:true}})}
 const alice=await user('STUDENT','alice'),bob=await user('STUDENT','bob'),coA=await user('COMPANY','coA'),coB=await user('COMPANY','coB'),admin=await user('ADMIN','admin');
 async function fixture(owner,company,index){
  const key='local_cv:fixture-'+index+'.pdf';await fs.writeFile(path.join(dir,'fixture-'+index+'.pdf'),pdf);
  const cv=await db.cvDocument.create({data:{userId:owner.id,storageKey:key,originalName:'Synthetic.pdf',sha256:crypto.createHash('sha256').update(pdf).digest('hex'),byteSize:pdf.length}});
  await db.studentProfile.create({data:{userId:owner.id,cif:'1122334'+index,firstName:'Synthetic',lastName:'Fixture',major:'Testing',cvUrl:key}});
  const job=await db.job.create({data:{companyProfileId:company.companyProfile.id,title:'Synthetic',description:'Synthetic',status:'OPEN'}});
  const version=await db.jobVersion.create({data:{jobId:job.id,versionNumber:1,title:'Synthetic',description:'Synthetic',opportunityType:'INTERNSHIP',targetCareers:['Testing'],modality:'REMOTE',slotsAvailable:1,applicationLimit:25,schedule:'Synthetic',contactDetails:'example.invalid',benefitsConditions:'Synthetic'}});
  await db.job.update({where:{id:job.id},data:{currentVersionId:version.id}});
  const app=await db.application.create({data:{userId:owner.id,jobId:job.id,jobVersionId:version.id,cvDocumentId:cv.id,appliedCvUrl:key}});return{cv,job,app};
 }
 const a=await fixture(alice,coA,1),b=await fixture(bob,coB,2);
 server=await new Promise(r=>{const s=req('./src/index').listen(0,'127.0.0.1',()=>r(s))});const base='http://127.0.0.1:'+server.address().port;
 const token=(user,claims)=>fixtureAccess(db,user,{claims});
 async function call(route,actor,method='GET',body,extra={}){const r=await fetch(base+'/api'+route,{method,headers:{...(actor?{Authorization:'Bearer '+await token(actor)}:{}),...(body?{'Content-Type':'application/json'}:{}),...extra},...(body?{body:JSON.stringify(body)}:{})});const bytes=Buffer.from(await r.arrayBuffer());return{status:r.status,bytes,headers:r.headers};}
 async function expect(name,route,actor,statuses,method,body,headers){const r=await call(route,actor,method,body,headers);assert([].concat(statuses).includes(r.status),name+': '+r.status);if(r.status===200&&route.includes('/cv'))assert.deepEqual(r.bytes,pdf);events.push({name,status:r.status});return r;}
 const participant='/participants/applications/'+a.app.id+'/cv',company='/company/applications/'+a.app.id+'/cv',doc='/applications/'+a.app.id+'/documents/';
 await expect('CV without session',participant,null,401);
 await expect('Own participant CV',participant,alice,200);
 await expect('Other participant CV',participant,bob,404);
 await expect('Owning company CV',company,coA,200);
 await expect('Other company CV',company,coB,403);
 await expect('Participant cannot use company route',company,alice,403);
 await expect('Admin authorized historical document',doc+a.cv.id,admin,200);
 await expect('Foreign company historical document',doc+a.cv.id,coB,404);
 await expect('Foreign participant historical document',doc+a.cv.id,bob,404);
 await expect('Unrelated document under own application',doc+b.cv.id,coA,404);
 await expect('Other company applicants','/company/jobs/'+a.job.id+'/applications',coB,403);
 await expect('Foreign company cannot change application status','/company/applications/'+a.app.id+'/status',coB,404,'PATCH',{status:'REVIEWING'});assert.equal((await db.application.findUnique({where:{id:a.app.id}})).status,'PENDING');
 await expect('Participant cannot use admin API','/admin/workspace/companies',alice,403);await expect('Admin positive authorization control','/admin/workspace/companies',admin,200);
 const originalProfile=await db.studentProfile.findUnique({where:{userId:alice.id}});
 await expect('Profile rejects mixed update with forged CV reference','/profile/student',alice,403,'PATCH',{experience:'Synthetic summary',cvUrl:'local_cv:../../outside.pdf',currentCvDocumentId:b.cv.id});
 assert.deepEqual(await db.studentProfile.findUnique({where:{userId:alice.id}}),originalProfile);
 const notice=await db.notification.create({data:{userId:alice.id,channel:'IN_APP',type:'APPLICATION_STATUS',message:'Synthetic',metadata:{applicationId:a.app.id}}});
 await expect('Own notice','/notifications/'+notice.id,alice,200);
 await expect('Other account notice','/notifications/'+notice.id,bob,404);
 await expect('Cookie JWT is not session','/notifications/read-all',null,401,'PATCH',null,{Cookie:'access_token='+await token(alice),Origin:'https://attacker.example.invalid'});
 assert.equal((await db.notification.findUnique({where:{id:notice.id}})).isRead,false);
 await expect('Review-purpose JWT rejected','/notifications',null,401,'GET',null,{Authorization:'Bearer '+await token(alice,{purpose:'REGISTRATION_REVIEW'})});
 await expect('Signed role mismatch rejected','/notifications',null,401,'GET',null,{Authorization:'Bearer '+await token(alice,{role:'ADMIN'})});
 const installation=crypto.randomUUID(),device='/notifications/devices/'+installation;
 await expect('Register own installation',device,alice,200,'PUT',{token:'synthetic-fcm-token-not-deliverable-'+installation,platform:'android'});
 await expect('Other account DELETE is harmless',device,bob,200,'DELETE');assert.equal((await db.pushInstallation.findUnique({where:{id:installation}})).enabled,true);
 process.env.PUSH_ENABLED='true';await db.$transaction(tx=>req('./src/services/notificationOutboxService').enqueueNotification(tx,{eventKey:'synthetic-'+salt,userId:alice.id,type:'APPLICATION_STATUS',message:'Synthetic',metadata:{applicationId:a.app.id}}));
 await expect('Installation reassignment',device,bob,200,'PUT',{token:'synthetic-rotated-fcm-not-deliverable-'+installation,platform:'android'});
 let sends=0;await req('./src/services/pushNotifications').createPushService({db,send:async()=>{sends++}}).flush();assert.equal(sends,0);assert.equal(await db.pushDelivery.count({where:{status:'CANCELLED'}}),1);events.push({name:'Old recipient delivery cancelled after account change',sends});
 await db.user.update({where:{id:alice.id},data:{authVersion:{increment:1}}});await expect('Revoked real DB session rejected','/notifications',alice,401);
 assert.equal(events.length,25);console.log('BOLA_RESULTS='+JSON.stringify(events));
 }finally{if(server){server.closeAllConnections?.();await new Promise(r=>server.close(r))}await db.$disconnect();assert(path.dirname(dir)===path.resolve(require('node:os').tmpdir())&&path.basename(dir).startsWith('uam-bola-sandbox-'));await fs.rm(dir,{recursive:true,force:true})}
});

}
