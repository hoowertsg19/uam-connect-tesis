'use strict';
const crypto = require('node:crypto');
const bcrypt = require('bcryptjs');
const { readOtpSecret } = require('../config/runtimeSecurity');
const { institutionalAuditEvidence } = require('./auditService');
const { normalizeEmail } = require('../utils/emailValidation');
const pilot = require('../config/academicPilot');
const fail = (message, statusCode = 400, code = 'INVALID_VERIFICATION_CODE') => Object.assign(new Error(message), { statusCode, code });
const missingSecret = () => fail('La verificación de seguridad no está configurada.',503,'SECURITY_CONFIGURATION_REQUIRED');
const keyFor = secret => crypto.createHash('sha256').update(`uam-security-mail:${secret}`).digest();
function encryptSecurityMail(value, secret = readOtpSecret()) {
  if (typeof secret !== 'string' || !secret) throw missingSecret();
  const iv=crypto.randomBytes(12);const cipher=crypto.createCipheriv('aes-256-gcm',keyFor(secret),iv);
  const ciphertext=Buffer.concat([cipher.update(JSON.stringify(value),'utf8'),cipher.final()]);
  return {iv:iv.toString('base64'),tag:cipher.getAuthTag().toString('base64'),ciphertext:ciphertext.toString('base64')};
}
function decryptSecurityMail(value, secret = readOtpSecret()) {
  const invalid = () => { throw new Error('INVALID_SECURITY_ENVELOPE'); };
  if (typeof secret !== 'string' || !secret) throw missingSecret();
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
      Object.keys(value).sort().join(',') !== 'ciphertext,iv,tag') invalid();
  const decode = (input, length, maximum) => {
    if (typeof input !== 'string' || !input.length || input.length > maximum ||
        !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(input)) invalid();
    const bytes = Buffer.from(input, 'base64');
    if (bytes.toString('base64') !== input || (length && bytes.length !== length)) invalid();
    return bytes;
  };
  const iv = decode(value.iv, 12, 16);
  const tag = decode(value.tag, 16, 24);
  const ciphertext = decode(value.ciphertext, null, 131072);
  const cipher = crypto.createDecipheriv('aes-256-gcm', keyFor(secret), iv, { authTagLength: 16 });
  cipher.setAuthTag(tag);
  return JSON.parse(Buffer.concat([cipher.update(ciphertext), cipher.final()]).toString('utf8'));
}
const validPassword = value => typeof value==='string' && /^(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9\s]).{8,128}$/.test(value);
function createSecurityChallengeService({db,roster,now=()=>new Date(),secret}={}) {
  const client=()=>db||require('../config/prisma');
  const source=()=>roster||require('./institutionalRosterSource');
  const getSecret=()=>{const s=secret??readOtpSecret();if(!s)throw missingSecret();return s;};
  const digest=(purpose,userId,id,code)=>crypto.createHmac('sha256',getSecret()).update(`${purpose}:${userId}:${id}:${code}`).digest('hex');
  const modelFor=(tx,purpose)=>purpose==='EMAIL'?tx.emailVerificationChallenge:tx.passwordResetToken;
  const hashField=purpose=>purpose==='EMAIL'?'codeHash':'token';
  const transaction=(tx,fn)=>tx?fn(tx):client().$transaction(fn);
  async function queue(tx,user,challenge,code,purpose) {
    const subject=purpose==='EMAIL'?'Verifica tu correo institucional | UAM Connect':'Recuperación de contraseña | UAM Connect';
    await tx.notification.create({data:{userId:user.id,channel:'EMAIL',deliveryStatus:'PENDING',eventKey:`SECURITY:${purpose}:${challenge.id}:${challenge.sentAt.toISOString()}`,type:'SECURITY',message:subject,metadata:{emailSubject:subject,securityPayload:encryptSecurityMail({templateId:purpose==='EMAIL'?'verify-email':'password-reset',audience:user.role,code,text:`Tu código de UAM Connect es ${code}. Vence en 15 minutos. Si no lo solicitaste, ignora este mensaje.`},getSecret())}}});
  }
  async function issue(user,purpose,{tx,sourceVersionId=null}={}) {
    getSecret();
    return transaction(tx,async t=>{
      await t.$queryRaw`SELECT id FROM "User" WHERE id = ${user.id} FOR UPDATE`;
      const account = await t.user.findUnique({
        where: { id: user.id },
        select: {
          deactivatedAt: true, email: true, role: true,
          emailVerifiedAt: true, institutionalExceptionApproved: true,
          studentProfile: { select: { cif: true } },
          companyProfile: { select: { approvalStatus: true } },
        },
      });
      if (!account || account.deactivatedAt || (pilot.enabled() && (!pilot.allowsAccount(account) || !pilot.recipientFor(account.email)))) {
        if (purpose === 'RESET') return null;
        throw fail('Solicitud no disponible.', 401, 'ACCOUNT_UNAVAILABLE');
      }
      if (pilot.enabled() && purpose === 'RESET') {
        if (['STUDENT', 'ALUMNI'].includes(account.role)) {
          if (!account.emailVerifiedAt) return null;
          const matched = await source().lookupCif(account.studentProfile?.cif, t, { includeUnmatched: true });
          const approvedException = account.role === 'ALUMNI' && Boolean(account.institutionalExceptionApproved) && !matched?.record;
          const validRosterEmail = Boolean(
            matched?.record?.active
            && matched.record.academicStatus === account.role
            && matched.record.institutionalEmail?.toLowerCase() === account.email.toLowerCase(),
          );
          if (!approvedException && !validRosterEmail) return null;
        } else if (account.role === 'COMPANY' && account.companyProfile?.approvalStatus !== 'APPROVED') {
          return null;
        }
      }
      const model=modelFor(t,purpose);const previous=await model.findFirst({where:{userId:user.id}});const date=now();
      if(previous?.sentAt&&date-new Date(previous.sentAt)<60000)throw fail('Espera un minuto antes de solicitar otro código.',429,'VERIFICATION_COOLDOWN');
      const sameWindow=previous?.windowStartedAt&&date-new Date(previous.windowStartedAt)<3600000;
      if(sameWindow&&previous.sendCount>=3)throw fail('Se alcanzó el límite de solicitudes de esta hora.',429,'VERIFICATION_RATE_LIMIT');
      const id=previous?.id||crypto.randomUUID();const code=String(crypto.randomInt(0,1000000)).padStart(6,'0');
      const data={[hashField(purpose)]:digest(purpose,user.id,id,code),expiresAt:new Date(date.getTime()+900000),attempts:0,consumedAt:null,sentAt:date,sendCount:sameWindow?(previous.sendCount||0)+1:1,windowStartedAt:sameWindow?previous.windowStartedAt:date};
      if(purpose==='EMAIL'){data.email=user.email;data.sourceVersionId=sourceVersionId;}
      const challenge=previous?await model.update({where:{id},data}):await model.create({data:{id,userId:user.id,...data}});
      await queue(t,user,challenge,code,purpose);
      return {requiresEmailVerification:purpose==='EMAIL',verificationRequestId:id,requestId:id};
    });
  }
  async function issueEmail(user,options={}) {return issue(user,'EMAIL',options);}
  async function resendEmail(requestId) {
    getSecret();
    if(typeof requestId!=='string'||requestId.length>128)throw fail('Solicitud de verificación inválida.');
    const challenge=await client().emailVerificationChallenge.findUnique({where:{id:requestId}});
    if(!challenge||challenge.consumedAt)throw fail('Solicitud de verificación inválida.');
    const user=await client().user.findUnique({where:{id:challenge.userId}});
    if(!user||user.emailVerifiedAt)throw fail('La solicitud ya no está pendiente.',409,'CHALLENGE_USED');
    return issueEmail(user,{sourceVersionId:challenge.sourceVersionId});
  }
  async function issueReset(email) {
    getSecret();
    const normalizedEmail=normalizeEmail(email);
    const user=normalizedEmail?await client().user.findUnique({where:{email:normalizedEmail}}):null;
    if(user && !user.deactivatedAt)await issue(user,'RESET');
    return {requested:true};
  }
  async function checkInTransaction(t,user,purpose,code,requestId) {
    await t.$queryRaw`SELECT id FROM "User" WHERE id = ${user.id} FOR UPDATE`;
    const account = await t.user.findUnique({ where: { id: user.id }, select: { deactivatedAt: true } });
    if (!account || account.deactivatedAt || !pilot.allowsAccount(user) || (pilot.enabled() && !pilot.recipientFor(user.email))) return {error:fail('Código inválido o expirado.')};
    const model=modelFor(t,purpose);const challenge=requestId?await model.findUnique({where:{id:requestId}}):await model.findFirst({where:{userId:user.id}});
    if(!challenge||challenge.userId!==user.id)return {error:fail('Código inválido o expirado.')};
    if(challenge.consumedAt)return {error:fail('El código ya fue utilizado.',409,'CHALLENGE_USED')};
    if(challenge.attempts>=5)return {error:fail('Solicita un nuevo código; se agotaron los intentos.',429,'VERIFICATION_ATTEMPTS_EXCEEDED')};
    if(new Date(challenge.expiresAt)<=now())return {error:fail('Código inválido o expirado.')};
    const expected=digest(purpose,user.id,challenge.id,String(code||''));
    const stored=String(challenge[hashField(purpose)]||'');
    const matches=/^\d{6}$/.test(String(code||''))&&stored.length===64&&crypto.timingSafeEqual(Buffer.from(expected,'hex'),Buffer.from(stored,'hex'));
    if(!matches){const attempts=challenge.attempts+1;await model.update({where:{id:challenge.id},data:{attempts}});return {error:fail('Código inválido o expirado.',attempts>=5?429:400,attempts>=5?'VERIFICATION_ATTEMPTS_EXCEEDED':'INVALID_VERIFICATION_CODE')};}
    return {challenge,model};
  }
  async function confirmEmail(requestId,code) {
    getSecret();
    if(typeof requestId!=='string'||requestId.length>128)throw fail('Solicitud inválida.');
    const initial=await client().emailVerificationChallenge.findUnique({where:{id:requestId}});
    if(!initial)throw fail('Solicitud inválida.');
    const result=await client().$transaction(async t=>{
      await t.$queryRaw`SELECT id FROM "User" WHERE id = ${initial.userId} FOR UPDATE`;
      const user=await t.user.findUnique({where:{id:initial.userId},include:{studentProfile:true}});
      if(!user) return {error:fail('Solicitud inválida.')};
      const checked=await checkInTransaction(t,user,'EMAIL',code,requestId);if(checked.error)return checked;
      if(checked.challenge.email!==user.email)return {error:fail('El correo de la solicitud ya no coincide.')};
      const matched=await source().lookupCif(user.studentProfile?.cif,t,{includeUnmatched:true});
      const exception=user.role==='ALUMNI'&&!matched?.record;
      if(!exception&&(!matched?.record?.active||matched.record.academicStatus!==user.role||matched.record.institutionalEmail?.toLowerCase()!==user.email.toLowerCase()))return {error:fail('Los datos institucionales cambiaron; solicita revisión.',409,'INSTITUTIONAL_RECORD_CHANGED')};
      // La fuente sólo se copia al perfil después de demostrar titularidad, dentro de la misma transacción.
      if(matched?.record){const data={};const profile=user.studentProfile||{};
        for(const field of ['firstName','lastName','major','gender'])if(!profile[field]&&matched.record[field])data[field]=matched.record[field];
        if(profile.graduationYear==null&&matched.record.graduationYear!=null)data.graduationYear=matched.record.graduationYear;
        if(Object.keys(data).length)await t.studentProfile.update({where:{userId:user.id},data});
      }
      const date=now();
      const rejected=user.approvalStatus==='REJECTED';
      const updated=await t.user.update({where:{id:user.id},data:{emailVerifiedAt:date,verifiedAt:rejected||exception?null:date,approvalStatus:rejected?'REJECTED':user.role==='STUDENT'?'APPROVED':'PENDING'}});
      await t.emailVerificationChallenge.update({where:{id:checked.challenge.id},data:{consumedAt:date}});
      const evidence = await institutionalAuditEvidence(t, {...user,emailVerifiedAt:rejected?null:date}, matched);
      await t.activityLog.create({data:{userId:user.id,subjectUserId:user.id,eventType:user.role==='STUDENT'&&!rejected?'EV_ID_01':null,institutionalRecordId:evidence.institutionalRecordId,verificationResult:rejected?'REJECTED':exception?'PENDING_INSTITUTIONAL_REVIEW':'VERIFIED',entityName:'User',actionType:'Titularidad de correo confirmada',details:JSON.stringify({...evidence.metadata,verificationMethod:'EMAIL_OTP',exception})}});
      return {verified:Boolean(updated.verifiedAt),emailVerified:true,approvalStatus:updated.approvalStatus,canApply:updated.role==='STUDENT'&&updated.approvalStatus==='APPROVED'&&Boolean(user.studentProfile?.registrationReviewedAt)};
    });
    if(result.error)throw result.error;return result;
  }
  async function checkReset(email,code,newPassword) {
    getSecret();
    const normalizedEmail=normalizeEmail(email);
    if(!normalizedEmail)throw fail('El correo y el código son requeridos.');
    if(newPassword!==undefined&&!validPassword(newPassword))throw fail('Usa al menos 8 caracteres, mayúscula, número y símbolo.');
    const user=await client().user.findUnique({where:{email:normalizedEmail}});
    if(!user)throw fail('Código inválido o expirado.');
    const passwordHash=newPassword!==undefined?await bcrypt.hash(newPassword,12):null;
    const result=await client().$transaction(async t=>{
      const checked=await checkInTransaction(t,user,'RESET',code);if(checked.error)return checked;
      if(passwordHash){
        if(await bcrypt.compare(newPassword,user.passwordHash))return {error:fail('Elige una contraseña diferente de la actual.')};
        await t.user.update({where:{id:user.id},data:{passwordHash,mustChangePassword:false,authVersion:{increment:1}}});
        await t.passwordResetToken.update({where:{id:checked.challenge.id},data:{consumedAt:now()}});
        await t.activityLog.create({data:{userId:user.id,actionType:'Contraseña recuperada y sesiones anteriores revocadas',entityName:'User'}});
      }
      return passwordHash?{requiresLogin:true}:{valid:true};
    });
    if(result.error)throw result.error;return result;
  }
  return {issueEmail,resendEmail,confirmEmail,issueReset,checkReset};
}
let instance;const service=()=>instance||=createSecurityChallengeService();
module.exports={createSecurityChallengeService,encryptSecurityMail,decryptSecurityMail,validPassword,issueEmail:(...a)=>service().issueEmail(...a),resendEmail:(...a)=>service().resendEmail(...a),confirmEmail:(...a)=>service().confirmEmail(...a),issueReset:(...a)=>service().issueReset(...a),checkReset:(...a)=>service().checkReset(...a)};
