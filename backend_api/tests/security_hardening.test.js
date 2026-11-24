"use strict";
const test=require('node:test'),assert=require('node:assert/strict'),http=require('node:http');
const {encryptSecurityMail,decryptSecurityMail}=require('../src/services/securityChallengeService');
const {validateRuntimeSecurity}=require('../src/config/runtimeSecurity');
test('GCM exige estructura canonica, IV12, tag16 y autenticacion antes de JSON',()=>{
 const secret='synthetic-only-key-not-used-in-any-environment',body={code:'123456'},v=encryptSecurityMail(body,secret);
 assert.deepEqual(decryptSecurityMail(v,secret),body);
 for(const n of [0,1,4,8,12,13,14,15])assert.throws(()=>decryptSecurityMail({...v,tag:Buffer.from(v.tag,'base64').subarray(0,n).toString('base64')},secret));
 for(const bad of [null,[],{}, {...v,iv:Buffer.alloc(11).toString('base64')},{...v,iv:Buffer.alloc(13).toString('base64')},{...v,tag:v.tag+' '},{...v,ciphertext:'!'}, {...v,extra:true},{...v,ciphertext:'A'.repeat(131076)}])assert.throws(()=>decryptSecurityMail(bad,secret));
 const data=Buffer.from(v.ciphertext,'base64');data[0]^=1;assert.throws(()=>decryptSecurityMail({...v,ciphertext:data.toString('base64')},secret));assert.throws(()=>decryptSecurityMail(v,'different-synthetic-key'));
});
test('arranque production rechaza OTP ausente/debil/compartido sin revelar valores',()=>{
 const env={NODE_ENV:'production',JWT_SECRET:'jwt-synthetic-only-'.repeat(3),OTP_SECRET:'otp-synthetic-only-'.repeat(3)};
 assert.doesNotThrow(()=>validateRuntimeSecurity(env));
 for(const OTP_SECRET of [undefined,'short',env.JWT_SECRET])assert.throws(()=>validateRuntimeSecurity({...env,OTP_SECRET}));
 assert.doesNotThrow(()=>validateRuntimeSecurity({NODE_ENV:'test'}));
});
test('separación en local y worker: JWT sin OTP permite arrancar; JWT inválido o OTP reutilizado no', () => {
 const {randomBytes} = require('node:crypto');
 const jwt = randomBytes(32).toString('hex');
 const otp = randomBytes(32).toString('hex');
 const env = { NODE_ENV:'development', JWT_SECRET:jwt };
 assert.doesNotThrow(() => validateRuntimeSecurity(env));
 assert.throws(() => validateRuntimeSecurity({NODE_ENV:'development'}), /JWT_SECRET_CONFIGURATION_REQUIRED/);
 assert.throws(() => validateRuntimeSecurity({...env,OTP_SECRET:'short'}), /OTP_SECRET_CONFIGURATION_REQUIRED/);
 assert.throws(() => validateRuntimeSecurity({...env,OTP_SECRET:jwt}), /OTP_SECRET_MUST_BE_INDEPENDENT/);
 assert.throws(() => validateRuntimeSecurity({...env,OTP_SECRET:' '+jwt+' '}), /OTP_SECRET_MUST_BE_INDEPENDENT/);
 assert.doesNotThrow(() => validateRuntimeSecurity({...env,OTP_SECRET:otp}));
 assert.doesNotThrow(() => validateRuntimeSecurity({NODE_ENV:'production',OTP_SECRET:otp}, {requireJwt:false}));
 assert.throws(() => validateRuntimeSecurity({NODE_ENV:'production'}, {requireJwt:false}), /OTP_SECRET_CONFIGURATION_REQUIRED/);
});
test('limites separan usuarios, categorias e IP y permiten recuperar la ventana',async()=>{
 const express=require('express');const {createOperationLimits}=require('../src/middlewares/operationLimits');
 const limits=createOperationLimits({read:[500,2],write:[500,2],upload:[500,1],expensive:[500,1]},50);
 const app=express();app.use(limits.ipLimit);app.use((req,res,next)=>{req.user={id:req.headers['x-fixture-user']||'alice'};next()});app.use(limits.authenticatedLimit);app.use((req,res)=>res.json({ok:true}));
 const server=await new Promise(r=>{const s=app.listen(0,'127.0.0.1',()=>r(s))});
 try{
  const call=(url,method='GET',user='alice')=>fetch(`http://127.0.0.1:${server.address().port}`+url,{method,headers:{'x-fixture-user':user}});
  assert.equal((await call('/a')).status,200);assert.equal((await call('/b')).status,200);const blocked=await call('/api/company/dashboard');assert.equal(blocked.status,429);assert(/^\d+$/.test(blocked.headers.get('retry-after')));assert.equal((await blocked.json()).code,'RATE_LIMITED');
  assert.equal((await call('/a','GET','bob')).status,200);assert.equal((await call('/a','PATCH')).status,200);
  assert.equal((await call('/profile/student/cv','POST')).status,200);assert.equal((await call('/profile/student/cv','POST')).status,429);
  assert.equal((await call('/admin/assistant/','POST')).status,200);assert.equal((await call('/admin/assistant?x=1','POST')).status,429);
  await new Promise(r=>setTimeout(r,550));assert.equal((await call('/a')).status,200);
 }finally{server.closeAllConnections();await new Promise(r=>server.close(r))}
 const app2=express(),ip=createOperationLimits(undefined,1);app2.use(ip.ipLimit);app2.use((req,res)=>res.sendStatus(200));const s=await new Promise(r=>{const v=app2.listen(0,'127.0.0.1',()=>r(v))});
 try{const url=`http://127.0.0.1:${s.address().port}`;assert.equal((await fetch(url+'/api/jobs')).status,200);assert.equal((await fetch(url+'/api/jobs')).status,429);assert.equal((await fetch(url+'/api/health')).status,200);}finally{s.closeAllConnections();await new Promise(r=>s.close(r))}
});
