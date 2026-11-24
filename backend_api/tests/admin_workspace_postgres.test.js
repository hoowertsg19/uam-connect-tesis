"use strict";
const test=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto');
if(process.env.RUN_DATABASE_TESTS!=='1')test('panel administrativo en PostgreSQL real',{skip:'Requiere una base aislada'},()=>{});
else {
 const target=new URL(process.env.TEST_DATABASE_URL||'invalid:');
 if(!['localhost','127.0.0.1','[::1]'].includes(target.hostname)||!/^\/uam_test_[a-z0-9_]+$/.test(target.pathname))throw new Error('Se requiere una base local desechable.');
 process.env.DATABASE_URL=target.href;process.env.JWT_SECRET='admin-workspace-fixture-at-least-32-characters';
 const dotenvPath=require.resolve('dotenv');require.cache[dotenvPath]={id:dotenvPath,filename:dotenvPath,loaded:true,exports:{config:()=>({})}};
 const db=require('../src/config/prisma'),{fixtureAccess}=require('./fixtures/accessSession.cjs');
 test('configuración persistente y actividad paginada por rol, tipo y fecha',{timeout:60000},async t=>{
  const app=require('../src/index');const server=await new Promise(resolve=>{const value=app.listen(0,'127.0.0.1',()=>resolve(value));});
  const before=await db.systemSetting.findUnique({where:{key:'operational_config'}});
  t.after(async()=>{if(before)await db.systemSetting.upsert({where:{key:before.key},create:before,update:{value:before.value,updatedByUserId:before.updatedByUserId}});else await db.systemSetting.deleteMany({where:{key:'operational_config'}});await new Promise(resolve=>server.close(resolve));await db.$disconnect();});
  const suffix=crypto.randomUUID();
  const admin=await db.user.create({data:{email:`admin-workspace-${suffix}@example.invalid`,passwordHash:await require('bcryptjs').hash('ActualFixture1!',4),role:'ADMIN',approvalStatus:'APPROVED',verifiedAt:new Date(),emailVerifiedAt:new Date(),adminProfile:{create:{firstName:'Coordinación',lastName:'Prueba'}}}});
  const student=await db.user.create({data:{email:`student-workspace-${suffix}@example.invalid`,passwordHash:'fixture',role:'STUDENT',approvalStatus:'APPROVED',verifiedAt:new Date(),emailVerifiedAt:new Date()}});
  async function api(path,user=admin,method='GET',body){const result=await fetch(`http://127.0.0.1:${server.address().port}/api${path}`,{method,headers:{'Content-Type':'application/json',...(user?{Authorization:`Bearer ${await fixtureAccess(db,user)}`}:{})},...(body?{body:JSON.stringify(body)}:{})});return{status:result.status,body:await result.json()};}
  assert.equal((await api('/admin/settings',null)).status,401);assert.equal((await api('/admin/settings',student)).status,403);
  assert.equal(typeof (await api('/admin/settings')).body.data.weeklyDigestEnabled,'boolean');
  let result=await api('/admin/settings',admin,'PUT',{staleJobDays:45,weeklyDigestEnabled:false});assert.equal(result.status,200);assert.equal(result.body.data.weeklyDigestEnabled,false);
  result=await api('/admin/settings');assert.equal(result.body.data.staleJobDays,45);assert.equal(result.body.data.weeklyDigestEnabled,false);
  for(const body of [{staleJobDays:6},{staleJobDays:181},{staleJobDays:7.5},{weeklyDigestEnabled:'false'}])assert.equal((await api('/admin/settings',admin,'PUT',body)).status,400);
  assert.equal((await api('/admin/settings')).body.data.staleJobDays,45);
  for(const eventType of ['EV_JOB_02','EV_JOB_04','EV_APP_01','EV_ID_01','EV_CO_01'])await db.activityLog.create({data:{userId:admin.id,eventType,actionType:`${eventType}: PRIVATE_RAW_ACTION`,entityName:'Job',details:JSON.stringify({fromStatus:'PENDING_APPROVAL',toStatus:'OPEN',privateSecret:'PRIVATE_RAW_DETAILS'}),createdAt:new Date('2020-05-04T14:00:00Z')}});
  assert.equal((await api('/admin/audit',student)).status,403);
  result=await api('/admin/audit?source=JOB&from=2020-05-04&to=2020-05-04&limit=1&page=2');assert.equal(result.status,200);assert.equal(result.body.data.pagination.total,2);assert.equal(result.body.data.pagination.page,2);assert.equal(result.body.data.events.length,1);assert.equal(result.body.data.events[0].actor,'Coordinación Prueba');assert.equal(result.body.data.events[0].source,'JOB');assert.match(result.body.data.events[0].summary,/Pendiente de revisión.*Activa/);assert.doesNotMatch(JSON.stringify(result.body.data.events),/PRIVATE_RAW|PENDING_APPROVAL|passwordHash/);
  result=await api('/admin/audit?type=EV_APP_01&from=2020-05-04&to=2020-05-04');assert.equal(result.body.data.events.length,1);assert.equal(result.body.data.events[0].source,'APPLICATION');
  result=await api('/admin/audit?source=JOB&type=EV_CO_01&from=2020-05-04&to=2020-05-04');assert.equal(result.body.data.pagination.total,0);
  for(const query of ['source=UNKNOWN','type=UNKNOWN','from=2020-02-30','from=2020-05-05&to=2020-05-04'])assert.equal((await api('/admin/audit?'+query)).status,400);
  result=await api('/admin/audit?source=JOB&from=2020-05-04&to=2020-05-04&limit=1&page=99');assert.equal(result.body.data.pagination.page,2);
  result=await api('/auth/update-password',admin,'PATCH',{currentPassword:'Incorrecta1!',newPassword:'NuevaFixture1!'});assert.equal(result.status,400);assert.equal((await api('/admin/settings')).status,200);
  result=await api('/auth/update-password',admin,'PATCH',{currentPassword:'ActualFixture1!',newPassword:'NuevaFixture1!'});assert.equal(result.status,200);assert.equal(result.body.data.requiresLogin,true);assert.equal((await api('/admin/settings')).status,401);

 });
}
