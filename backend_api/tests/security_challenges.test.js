'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
function store() {
  const users = new Map(); const challenges = new Map(); const resets = new Map(); const mail = [];
  const model = rows => ({
    async findUnique({ where }) { return [...rows.values()].find(x => Object.entries(where).every(([k,v]) => x[k] === v)) || null; },
    async findFirst({ where }) { return [...rows.values()].find(x => Object.entries(where).every(([k,v]) => x[k] === v)) || null; },
    async create({ data }) { const x={ id:crypto.randomUUID(), ...data }; rows.set(x.id,x); return x; },
    async update({ where,data }) { const x=await this.findUnique({where}); for(const[k,v]of Object.entries(data))x[k]=v&&typeof v==='object'&&'increment'in v?(x[k]||0)+v.increment:v;return x; },
    async deleteMany({where}) { for (const[k,v]of rows)if(Object.entries(where).every(([a,b])=>v[a]===b))rows.delete(k); },
  });
  const db={ user:model(users),emailVerificationChallenge:model(challenges),passwordResetToken:model(resets),notification:{ async create({data}) {mail.push(data);return data;} },activityLog:{async create(){}},async $queryRaw(){return[];},async $transaction(fn){return fn(this);} };
  return {db,users,challenges,resets,mail};
}
test('OTP de correo tiene uso único, máximo cinco intentos y no guarda código en claro', async () => {
  const {createSecurityChallengeService, decryptSecurityMail}=require('../src/services/securityChallengeService');
  const s=store();let clock=new Date('2026-10-24T12:00:00Z');
  const user={id:crypto.randomUUID(),email:'amlopez@uamv.edu.ni',role:'STUDENT',approvalStatus:'PENDING',studentProfile:{cif:'22010713'}};s.users.set(user.id,user);
  const roster={lookupCif:async()=>({record:{active:true,academicStatus:'STUDENT',institutionalEmail:user.email},source:{id:'source',sha256:'a'.repeat(64)}})};
  const service=createSecurityChallengeService({db:s.db,roster,now:()=>clock,secret:'test-only-long-random-secret'});
  const issued=await service.issueEmail(user);
  assert.equal(issued.requiresEmailVerification,true);
  const code=decryptSecurityMail(s.mail[0].metadata.securityPayload,'test-only-long-random-secret').code;
  assert.match(code,/^\d{6}$/);
  assert.ok(!JSON.stringify([...s.challenges.values()]).includes(code));
  for(let i=0;i<4;i++)await assert.rejects(()=>service.confirmEmail(issued.verificationRequestId,'abcdef'),e=>e.statusCode===400);
  await assert.rejects(()=>service.confirmEmail(issued.verificationRequestId,'abcdef'),e=>e.statusCode===429);
  await assert.rejects(()=>service.confirmEmail(issued.verificationRequestId,code),e=>e.statusCode===429);
  clock=new Date(clock.getTime()+61000);
  const again=await service.resendEmail(issued.verificationRequestId);
  const code2=decryptSecurityMail(s.mail[1].metadata.securityPayload,'test-only-long-random-secret').code;
  const result=await service.confirmEmail(again.requestId,code2);
  assert.equal(result.canApply,false);assert.ok(user.emailVerifiedAt);assert.ok(user.verifiedAt);
  await assert.rejects(()=>service.confirmEmail(again.requestId,code2),e=>e.statusCode===409);
});
test('reset exige cuenta, respeta contador compartido y no busca OTP global', async () => {
  const {createSecurityChallengeService,decryptSecurityMail}=require('../src/services/securityChallengeService');
  const s=store();const user={id:crypto.randomUUID(),email:'usuario@uamv.edu.ni',passwordHash:'old',authVersion:0};s.users.set(user.id,user);
  const service=createSecurityChallengeService({db:s.db,roster:{},secret:'test-only-long-random-secret'});
  await service.issueReset(user.email);
  await assert.rejects(()=>service.checkReset('', '123456'),e=>e.statusCode===400);
  const code=decryptSecurityMail(s.mail[0].metadata.securityPayload,'test-only-long-random-secret').code;
  for(let i=0;i<4;i++)await assert.rejects(()=>service.checkReset(user.email,'abcdef'),e=>e.statusCode===400);
  await assert.rejects(()=>service.checkReset(user.email,'abcdef'),e=>e.statusCode===429);
  await assert.rejects(()=>service.checkReset(user.email,code),e=>e.statusCode===429);
});

test('sin OTP no usa JWT para emitir, validar ni descifrar correos de seguridad', async () => {
  const {createSecurityChallengeService,encryptSecurityMail,decryptSecurityMail}=require('../src/services/securityChallengeService');
  const previous = {...process.env};
  const jwt = crypto.randomBytes(32).toString('hex');
  process.env.JWT_SECRET = jwt;
  delete process.env.OTP_SECRET;
  const neverRead = () => assert.fail('Una operación sin OTP no debe consultar la cuenta.');
  const db = { user:{findUnique:neverRead}, $transaction:neverRead };
  const service = createSecurityChallengeService({db});
  const missing = error => error.statusCode === 503 && error.code === 'SECURITY_CONFIGURATION_REQUIRED';
  try {
    await assert.rejects(service.issueEmail({id:'fixture'}), missing);
    await assert.rejects(service.issueReset('unknown@example.invalid'), missing);
    await assert.rejects(service.checkReset('unknown@example.invalid','000000'), missing);
    await assert.rejects(service.resendEmail('fixture'), missing);
    await assert.rejects(service.confirmEmail('fixture','000000'), missing);
    assert.throws(() => encryptSecurityMail({code:'000000'}), missing);
    const legacy = encryptSecurityMail({code:'000000'},jwt);
    assert.throws(() => decryptSecurityMail(legacy), missing);
    process.env.OTP_SECRET = jwt;
    assert.throws(() => decryptSecurityMail(legacy), missing);
    process.env.OTP_SECRET = crypto.randomBytes(32).toString('hex');
    assert.throws(() => decryptSecurityMail(legacy));
  } finally {
    for (const name of ['JWT_SECRET','OTP_SECRET']) {
      if (previous[name] === undefined) delete process.env[name];
      else process.env[name] = previous[name];
    }
  }
});

test('códigos de correo y contraseña expiran y rechazan huellas bajo un secreto anterior', async () => {
  const {createSecurityChallengeService,decryptSecurityMail}=require('../src/services/securityChallengeService');
  const s = store();
  let clock = new Date('2026-10-24T12:00:00Z');
  const user = {id:crypto.randomUUID(),email:'fixture@example.invalid',role:'ALUMNI',approvalStatus:'PENDING'};
  s.users.set(user.id,user);
  const original = crypto.randomBytes(32).toString('hex');
  const current = crypto.randomBytes(32).toString('hex');
  const make = secret => createSecurityChallengeService({db:s.db,roster:{lookupCif:async()=>null},now:()=>clock,secret});
  const starter = make(original);
  const email = await starter.issueEmail(user);
  await starter.issueReset(user.email);
  const oldEmail = decryptSecurityMail(s.mail[0].metadata.securityPayload,original).code;
  const oldReset = decryptSecurityMail(s.mail[1].metadata.securityPayload,original).code;
  const invalid = error => error.statusCode === 400 && error.code === 'INVALID_VERIFICATION_CODE';
  const rotated = make(current);
  await assert.rejects(rotated.confirmEmail(email.requestId,oldEmail),invalid);
  await assert.rejects(rotated.checkReset(user.email,oldReset),invalid);
  clock = new Date(+clock+900001);
  await assert.rejects(starter.confirmEmail(email.requestId,oldEmail),invalid);
  await assert.rejects(starter.checkReset(user.email,oldReset),invalid);
  await rotated.resendEmail(email.requestId);
  await rotated.issueReset(user.email);
  await rotated.confirmEmail(email.requestId,decryptSecurityMail(s.mail[2].metadata.securityPayload,current).code);
  assert.deepEqual(await rotated.checkReset(user.email,decryptSecurityMail(s.mail[3].metadata.securityPayload,current).code),{valid:true});
});
