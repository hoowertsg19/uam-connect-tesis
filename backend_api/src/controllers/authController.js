/**
 * src/controllers/authController.js
 * Autenticación Core — Bolsa de Trabajo UAM (UAM Connect)
 *
 * Alineado con RF-01, RN-01, CA-01, EV_ID_01 y seguridad OTP SHA-256.
 */

const bcrypt = require('bcryptjs');
const { logFailure } = require('../utils/logFailure');
const crypto = require('crypto');
const { z } = require('zod');
const { isSectorInput, companySectorLabel } = require('../constants/companySectors');
const { academicLevel, contactPhone, phoneExtension, recruiterJobTitle } = require('../constants/companyContact');
const prisma = require('../config/prisma');
const { recordStudentVerificationEvent } = require('../services/auditService');
const { enqueueNotification } = require('../services/notificationOutboxService');
const rosterSource = require('../services/institutionalRosterSource');
const security = require('../services/securityChallengeService');
const { createSession, rotateSession, revokeSession } = require('../services/authSessionService');
const { getPrivacyPolicy, assertCurrentConsent } = require('../services/privacyPolicy');
const pilot = require('../config/academicPilot');
const { cifLoginEnabled, isCif, usesCif } = require('../middlewares/participantCifLogin');
const { registrationDisclosures, createRegistrationDisclosures } = require('../services/personalProfile');
const {
  normalizeEmail,
  isValidEmail,
  isInstitutionalEmail,
  EMAIL_INVALID_MESSAGE,
  INSTITUTIONAL_EMAIL_INVALID_MESSAGE,
} = require('../utils/emailValidation');

const PARTICIPANT_ROLES = ['STUDENT', 'ALUMNI'];
// Bcrypt con el mismo coste que las cuentas actuales, también cuando el identificador no existe.
const DUMMY_PASSWORD_HASH = '$2b$12$KdlS5whDvTa6zW6Ec66bveXiBe6EAch366pihYmHmnUQsVyET20tS';

const response = (res, statusCode, success, data, message, extra = {}) =>
  res.status(statusCode).json({ success, data, message, ...extra });

/**
 * Clasifica colisiones concurrentes de unicidad (Prisma P2002) sin exponer detalles internos.
 */
function duplicateRegistrationConflict(error) {
  if (error?.code !== 'P2002') return null;
  const targets = [
    ...(Array.isArray(error.meta?.target) ? error.meta.target : []),
    ...(Array.isArray(error.meta?.driverAdapterError?.cause?.constraint?.fields)
      ? error.meta.driverAdapterError.cause.constraint.fields
      : []),
    error.meta?.driverAdapterError?.cause?.constraint?.index,
    error.meta?.modelName,
    error.message,
  ]
    .filter(Boolean)
    .map((entry) => String(entry).toLowerCase());
  const joined = targets.join(' ');
  if (joined.includes('cif')) {
    return {
      status: 409,
      code: 'CIF_ALREADY_REGISTERED',
      message: 'El CIF ya está registrado.',
    };
  }
  if (joined.includes('email')) {
    return {
      status: 409,
      code: 'EMAIL_ALREADY_REGISTERED',
      message: 'El correo ya está registrado. Inicia sesión o recupera tu contraseña.',
    };
  }
  return {
    status: 409,
    code: 'DUPLICATE_REGISTRATION',
    message: 'El correo o el CIF ya están registrados.',
  };
}

const studentRegisterSchema = z.object({
  email: z
    .string({ error: INSTITUTIONAL_EMAIL_INVALID_MESSAGE })
    .transform(normalizeEmail)
    .refine(isInstitutionalEmail, INSTITUTIONAL_EMAIL_INVALID_MESSAGE),
  password: z.string().refine(security.validPassword, 'Usa al menos 8 caracteres, mayúscula, número y símbolo.'),
  consentAccepted: z.literal(true, { message: 'Debes aceptar el aviso de privacidad del piloto.' }),
  consentVersion: z.string().trim().min(1).max(80),
  cif: z
    .string()
    .trim()
    .regex(/^\d{8}$/, 'El CIF debe ser exactamente 8 dígitos numéricos.'),
  firstName: z.string().trim().min(1, 'El nombre es requerido.').optional(),
  prefillFromRoster: z.boolean().default(false),
  lastName: z.string().trim().min(1, 'El apellido es requerido.').optional(),
  gender: z.string().trim().optional().nullable(),
  major: z.string().trim().min(1, 'La carrera es requerida.').optional(),
  graduationYear: z.coerce.number().int().min(1980).max(2100).optional().nullable(),
  role: z.enum(['STUDENT', 'ALUMNI']).default('STUDENT'),
  personalInformation: registrationDisclosures.optional(),
}).superRefine((v, ctx) => {
  if (!v.prefillFromRoster) {
    for (const field of ['firstName', 'lastName', 'major']) {
      if (!v[field]) ctx.addIssue({ code: 'custom', path: [field], message: 'Este dato es requerido.' });
    }
  }
});

const companyRegisterSchema = z.object({
  consentAccepted: z.literal(true),
  consentVersion: z.string().trim().min(1).max(80),
  email: z
    .string({ error: 'Formato de correo inválido.' })
    .transform(normalizeEmail)
    .refine(isValidEmail, 'Formato de correo inválido.'),
  companyName: z.string().trim().min(1, 'El nombre de la empresa es requerido.'),
  contactName: z.string().trim().min(1, 'El nombre de contacto es requerido.'),
  nif: z.string().trim().min(1, 'El NIF/RUC es requerido.').transform((nif) => nif.toUpperCase()),
  sector: z.string()
    .refine(isSectorInput, 'Selecciona un sector económico válido.')
    .transform(companySectorLabel),
  phone: contactPhone('Teléfono personal del reclutador'),
  recruiterAcademicLevel: academicLevel,
  recruiterJobTitle,
  corporatePhone: contactPhone('Teléfono corporativo'),
  phoneExtension: phoneExtension.optional(),
  location: z.string().trim().min(1, 'La ubicación es requerida.'),
  officeAddress: z.string().optional(),
  address: z.string().optional(),
  description: z.string().optional(),
}).superRefine((data, ctx) => {
  const officeAddress = (data.officeAddress || data.address || '').trim();
  if (!officeAddress) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['officeAddress'],
      message: 'La dirección específica de oficinas es requerida.',
    });
  }
});

/**
 * POST /api/auth/register/student
 * Crea User (STUDENT|ALUMNI) + StudentProfile en una transacción atómica.
 * Valida padrón institucional (`InstitutionalRecord`) según RF-01, RN-01, CA-01.
 */
const registerStudent = async (req, res) => {
  try {
    const parsed = studentRegisterSchema.safeParse(req.body);
    if (!parsed.success) return response(res,400,false,parsed.error.flatten().fieldErrors,'Revisa los datos y acepta el aviso de privacidad vigente.');
    assertCurrentConsent(parsed.data);
    const {email,password,role,gender,graduationYear,consentAccepted,consentVersion,prefillFromRoster,personalInformation,...profileData}=parsed.data;
    if (pilot.enabled() && !pilot.matchesRegistration({ role, email, cif: profileData.cif })) {
      return response(res,403,false,null,'Esta identidad no está autorizada para el piloto.',{code:'PILOT_IDENTITY_FORBIDDEN'});
    }
    if(await prisma.user.findUnique({where:{email}}))return response(res,400,false,null,'El correo ya está registrado. Inicia sesión o recupera tu contraseña.');
    if(await prisma.studentProfile.findUnique({where:{cif:profileData.cif}}))return response(res,400,false,null,'El CIF ya está registrado.');
    const matched=await rosterSource.lookupCif(profileData.cif);
    if(!matched&&role==='STUDENT')return response(res,400,false,null,'El CIF no aparece en el Excel institucional.',{code:'INSTITUTIONAL_RECORD_NOT_FOUND'});
    if(matched){
      if(!matched.record.active)return response(res,400,false,null,'El CIF se encuentra inactivo.',{code:'INSTITUTIONAL_RECORD_INACTIVE'});
      if(matched.record.academicStatus!==role)return response(res,400,false,null,'La condición académica no coincide con el Excel.',{code:'INSTITUTIONAL_RECORD_MISMATCH'});
      if(!matched.record.institutionalEmail||matched.record.institutionalEmail.toLowerCase()!==email)return response(res,400,false,null,'El correo no coincide con el asociado a tu CIF.',{code:'INSTITUTIONAL_EMAIL_MISMATCH'});
    }
    const passwordHash=await bcrypt.hash(password,12);
    const result=await prisma.$transaction(async tx=>{
      const user=await tx.user.create({data:{email,passwordHash,role,approvalStatus:'PENDING',verifiedAt:null,emailVerifiedAt:null,privacyConsentAt:new Date(),privacyConsentVersion:consentVersion}});
      await tx.studentProfile.create({data:{userId:user.id,...profileData,firstName:prefillFromRoster?'':profileData.firstName,lastName:prefillFromRoster?'':profileData.lastName,major:prefillFromRoster?'':profileData.major,gender:prefillFromRoster?null:gender||null,graduationYear:prefillFromRoster?null:graduationYear??null}});
      // El piloto exige titularidad y sesión antes de capturar información personal.
      const personalInformationStatus = pilot.enabled()
        ? (Object.values(personalInformation || {}).some(value => value != null) ? 'DEFERRED' : undefined)
        : await createRegistrationDisclosures(tx, user.id, personalInformation);
      const challenge=await security.issueEmail(user,{tx,sourceVersionId:matched?.source.id||null});
      await tx.activityLog.create({data:{userId:user.id,actionType:'Registro pendiente de titularidad por correo',entityName:'User',details:JSON.stringify({sourceVersionId:matched?.source.id||null,sourceSha256:matched?.source.sha256||null,consentVersion,exception:!matched})}});
      if(role==='ALUMNI'){
        const admins=await tx.user.findMany({where:{role:'ADMIN'},select:{id:true}});
        for(const admin of admins)await enqueueNotification(tx,{eventKey:`ALUMNI_REG:${user.id}`,userId:admin.id,type:'ACCOUNT_VERIFICATION',message:'Un egresado solicitó revisión institucional.',metadata:{subjectUserId:user.id}});
      }
      return {user,challenge,personalInformationStatus};
    });
    return response(res,201,true,{userId:result.user.id,role,approvalStatus:'PENDING',emailVerified:false,verified:false,canApply:false,...result.challenge,
      ...(result.personalInformationStatus ? { personalInformationStatus: result.personalInformationStatus } : {}),
    },'Registro recibido. Confirma el código enviado a tu correo para continuar.');
  } catch(error){
    const conflict = duplicateRegistrationConflict(error);
    if (conflict) return response(res, conflict.status, false, null, conflict.message, { code: conflict.code });
    return response(res,error.statusCode||500,false,null,error.statusCode?error.message:'No se pudo completar el registro.',{code:error.code||'REGISTRATION_FAILED'});
  }
};

/**
 * POST /api/auth/register/company
 */
const registerCompany = async (req, res) => {
  try {
    const parsed = companyRegisterSchema.safeParse(req.body);
    if (!parsed.success) {
      return response(
        res,
        400,
        false,
        parsed.error.flatten().fieldErrors,
        'Errores de validación en los datos de la empresa.',
      );
    }

    assertCurrentConsent(parsed.data);
    const { email, address, officeAddress, consentAccepted, consentVersion, ...profileData } = parsed.data;
    if (pilot.enabled() && !pilot.matchesRegistration({ role: 'COMPANY', email, nif: profileData.nif })) {
      return response(res,403,false,null,'Esta identidad no está autorizada para el piloto.',{code:'PILOT_IDENTITY_FORBIDDEN'});
    }
    const normalizedOfficeAddress = (officeAddress || address || '').trim();

    const emailExists = await prisma.user.findUnique({ where: { email } });
    if (emailExists) {
      return response(res, 400, false, null, 'El correo electrónico ya está registrado.');
    }

    const tempHash = await bcrypt.hash(crypto.randomBytes(16).toString('hex'), 12);

    const newUser = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          email,
          passwordHash: tempHash,
          role: 'COMPANY',
          privacyConsentAt: new Date(),
          privacyConsentVersion: consentVersion,
          approvalStatus: 'PENDING',
          mustChangePassword: true,
        },
      });

      await tx.companyProfile.create({
        data: {
          userId: user.id,
          ...profileData,
          officeAddress: normalizedOfficeAddress,
          approvalStatus: 'PENDING',
        },
      });

      const admins = await tx.user.findMany({ where: { role: 'ADMIN' }, select: { id: true } });
      for (const admin of admins) {
        await enqueueNotification(tx, {
          eventKey: `COMPANY_REG:${user.id}`,
          userId: admin.id,
          type: 'COMPANY_APPROVAL',
          message: `La empresa ${profileData.companyName} ha solicitado registro y espera tu revisión.`,
          metadata: { companyUserId: user.id, companyName: profileData.companyName },
        });
      }

      await enqueueNotification(tx, {eventKey:`COMPANY_PENDING:${user.id}`,userId:user.id,type:'COMPANY_APPROVAL',message:'Solicitud recibida; pendiente de revisión.',sendEmail:true,emailSubject:'Solicitud recibida | UAM Connect',metadata:{securityPayload:security.encryptSecurityMail({templateId:'company-pending',companyName:profileData.companyName,contactName:profileData.contactName,text:`Recibimos la solicitud de ${profileData.companyName}. La coordinación revisará tus datos antes de habilitar el acceso.`})}});
      return user;
    });

    return response(
      res,
      201,
      true,
      { userId: newUser.id, email: newUser.email, approvalStatus: 'PENDING' },
      'Solicitud de registro de empresa enviada. Pendiente de aprobación por el administrador.',
    );
  } catch (error) {
    const conflict = duplicateRegistrationConflict(error);
    if (conflict) return response(res, conflict.status, false, null, conflict.message, { code: conflict.code });
    if (error.statusCode) return response(res,error.statusCode,false,null,error.message,{code:error.code});
    logFailure('[authController] registerCompany', error);
    return response(res, 500, false, null, 'Error interno del servidor al registrar empresa.');
  }
};

/**
 * POST /api/auth/login
 */
const login = async (req, res) => {
  try {
    const body = req.body ?? {};
    const { password } = body;
    const byCif = usesCif(body);
    const email = normalizeEmail(body.email);
    if (byCif && Object.hasOwn(body, 'email')) {
      return response(res, 400, false, null, 'Usa un solo identificador para iniciar sesión.');
    }
    if (typeof password !== 'string' || !password || (byCif ? !isCif(body.cif) : !email)) {
      return response(res, 400, false, null, byCif
        ? 'Ingresa un CIF de ocho dígitos y tu contraseña.'
        : 'El correo y la contraseña son requeridos.');
    }
    if (byCif && !cifLoginEnabled()) {
      return response(res, 403, false, null, 'El acceso con CIF aún no está habilitado. Usa tu correo electrónico.',
        { code: 'CIF_LOGIN_DISABLED' });
    }

    const include = {
      companyProfile: { select: { approvalStatus: true } },
      studentProfile: { select: { firstName: true, lastName: true, registrationReviewedAt: true } },
      adminProfile: { select: { firstName: true, lastName: true } },
    };
    // StudentProfile.cif ya es único y pertenece a la cuenta existente.
    const user = byCif
      ? await prisma.user.findFirst({
        where: { role: { in: PARTICIPANT_ROLES }, studentProfile: { is: { cif: body.cif } } },
        include,
      })
      : await prisma.user.findUnique({ where: { email }, include });

    const isValidPassword = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_PASSWORD_HASH);
    if (!user || !isValidPassword || user.deactivatedAt || !pilot.allowsAccount(user)) {
      return response(res, 401, false, null, 'Credenciales inválidas.');
    }

    if (user.role === 'COMPANY') {
      const status = user.companyProfile?.approvalStatus;
      if (status !== 'APPROVED') {
        if (status === 'REJECTED') {
          return response(
            res,
            403,
            false,
            null,
            'Tu solicitud de empresa fue rechazada. Contacta a la administración de la UAM.',
          );
        }
        return response(
          res,
          403,
          false,
          null,
          'Tu cuenta de empresa está pendiente de aprobación. Recibirás un correo cuando sea procesada.',
        );
      }
    }

    const verified = Boolean(user.verifiedAt);
    const requiresRegistrationReview = ['STUDENT','ALUMNI'].includes(user.role) && !user.studentProfile?.registrationReviewedAt;
    const canApply = ['STUDENT', 'ALUMNI'].includes(user.role) &&
      !requiresRegistrationReview && user.approvalStatus === 'APPROVED' &&
      verified && Boolean(user.emailVerifiedAt);

    let verificationRequestId = null;
    const requiresEmailVerification = ['STUDENT','ALUMNI'].includes(user.role) && !user.emailVerifiedAt;
    if(requiresEmailVerification){
      const challenge=await prisma.emailVerificationChallenge.findUnique({where:{userId:user.id}});
      verificationRequestId=challenge?.id || (await security.issueEmail(user)).verificationRequestId;
    }
    const session = await createSession(prisma, user);
    if (!session) return response(res, 401, false, null, 'Credenciales inválidas.');

    return response(
      res,
      200,
      true,
      {
        ...session, requiresEmailVerification, verificationRequestId, requiresRegistrationReview,
        user: {
          id: user.id,
          email: user.email,
          role: user.role,
          approvalStatus: user.approvalStatus,
          verified,
          emailVerified: Boolean(user.emailVerifiedAt),
          canApply,
          profilePictureUrl: user.profilePictureUrl,
          firstName: user.studentProfile?.firstName || user.adminProfile?.firstName || null,
          lastName: user.studentProfile?.lastName || user.adminProfile?.lastName || null,
          sharedReviewAccount: pilot.isSharedReviewAccount(user),
        },
        mustChangePassword: user.mustChangePassword,
      },
      user.mustChangePassword
        ? 'Login exitoso. Debes cambiar tu contraseña antes de continuar.'
        : 'Login exitoso.',
    );
  } catch (error) {
    if (error.code === 'ACCOUNT_UNAVAILABLE') return response(res, 401, false, null, 'Credenciales inválidas.');
    if (error.code === 'SECURITY_CONFIGURATION_REQUIRED') {
      return response(res, 503, false, null, error.message, { code: error.code });
    }
    logFailure('[authController] login', error);
    return response(res, 500, false, null, 'Error interno del servidor al iniciar sesión.');
  }
};

const refresh = async (req, res) => {
  try {
    const result = await rotateSession(prisma, req.body?.refreshToken, req.headers.authorization);
    if (result.code === 'REFRESH_IN_PROGRESS') {
      return response(res, 409, false, null, 'La sesión ya se está renovando.', { code: result.code });
    }
    if (result.code) {
      return response(res, 401, false, null, 'La sesión expiró o fue revocada.', { code: result.code });
    }
    return response(res, 200, true, result, 'Sesión renovada.');
  } catch (error) {
    logFailure('[authController] refresh', error);
    return response(res, 503, false, null, 'No se puede renovar la sesión en este momento.', { code: 'AUTH_SERVICE_UNAVAILABLE' });
  }
};

const logout = async (req, res) => {
  try {
    const closed = await revokeSession(prisma, req.body?.refreshToken, req.headers.authorization);
    if (!closed) return response(res, 401, false, null, 'La sesión expiró o fue revocada.', { code: 'INVALID_SESSION' });
    return response(res, 200, true, null, 'Sesión cerrada.');
  } catch (error) {
    logFailure('[authController] logout', error);
    return response(res, 503, false, null, 'No se puede cerrar la sesión en este momento.', { code: 'AUTH_SERVICE_UNAVAILABLE' });
  }
};

/**
 * PATCH /api/auth/change-password
 */
const changeInitialPassword = async (req, res) => {
  try {
    const userId = req.user?.userId || req.user?.id;
    const { newPassword } = req.body;

    if (!security.validPassword(newPassword)) {
      return response(
        res,
        400,
        false,
        null,
        'La nueva contraseña debe tener al menos 8 caracteres.',
      );
    }

    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      return response(res, 404, false, null, 'Usuario no encontrado.');
    }

    if (!user.mustChangePassword) {
      return response(
        res,
        400,
        false,
        null,
        'Este endpoint solo está disponible para el cambio inicial forzado de contraseña.',
      );
    }

    const isSamePassword = await bcrypt.compare(newPassword, user.passwordHash);
    if (isSamePassword) {
      return response(
        res,
        400,
        false,
        null,
        'La nueva contraseña no puede ser igual a la contraseña temporal.',
      );
    }

    const newPasswordHash = await bcrypt.hash(newPassword, 12);

    await prisma.user.update({
      where: { id: userId },
      data: {
        passwordHash: newPasswordHash,
        mustChangePassword: false,
        authVersion: { increment: 1 },
      },
    });

    return response(
      res,
      200,
      true,
      { requiresLogin: true },
      'Contraseña actualizada. Vuelve a iniciar sesión.',
    );
  } catch (error) {
    logFailure('[authController] changeInitialPassword', error);
    return response(res, 500, false, null, 'Error interno del servidor al cambiar la contraseña.');
  }
};

/**
 * POST /api/auth/verify-current-password
 */
const verifyCurrentPassword = async (req, res) => {
  try {
    const userId = req.user?.userId || req.user?.id;
    const { currentPassword } = req.body;

    if (!userId) {
      return response(res, 401, false, null, 'No autorizado. Token inválido.');
    }

    if (!currentPassword) {
      return response(res, 400, false, null, 'La contraseña actual es requerida.');
    }

    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      return response(res, 404, false, null, 'Usuario no encontrado.');
    }

    const isCurrentValid = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!isCurrentValid) {
      return response(res, 400, false, null, 'La contraseña actual no es correcta.');
    }

    return response(res, 200, true, { verified: true }, 'Contraseña actual verificada.');
  } catch (error) {
    logFailure('[authController] verifyCurrentPassword', error);
    return response(res, 500, false, null, 'Error interno del servidor al verificar la contraseña.');
  }
};

/**
 * PATCH /api/auth/update-password
 */
const updatePassword = async (req, res) => {
  try {
    const userId = req.user?.userId || req.user?.id;
    const { currentPassword, newPassword } = req.body;

    if (!userId) {
      return response(res, 401, false, null, 'No autorizado. Token inválido.');
    }

    if (!currentPassword || !newPassword) {
      return response(
        res,
        400,
        false,
        null,
        'La contraseña actual y la nueva contraseña son requeridas.',
      );
    }

    if (!security.validPassword(newPassword)) {
      return response(
        res,
        400,
        false,
        null,
        'La nueva contraseña debe tener al menos 8 caracteres, una mayúscula, un número y un símbolo.',
      );
    }

    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      return response(res, 404, false, null, 'Usuario no encontrado.');
    }

    const isCurrentValid = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!isCurrentValid) {
      return response(res, 400, false, null, 'La contraseña actual no es correcta.');
    }

    const isSamePassword = await bcrypt.compare(newPassword, user.passwordHash);
    if (isSamePassword) {
      return response(
        res,
        400,
        false,
        null,
        'Por seguridad, elige una contraseña que no hayas utilizado recientemente en esta cuenta.',
      );
    }

    const newPasswordHash = await bcrypt.hash(newPassword, 12);

    await prisma.user.update({
      where: { id: userId },
      data: { passwordHash: newPasswordHash, authVersion: { increment: 1 } },
    });

    return response(res, 200, true, { requiresLogin: true }, 'Contraseña actualizada. Vuelve a iniciar sesión.');
  } catch (error) {
    logFailure('[authController] updatePassword', error);
    return response(res, 500, false, null, 'Error interno del servidor al actualizar la contraseña.');
  }
};

/**
 * POST /api/auth/forgot-password
 * Genera un OTP numérico de 6 dígitos (válido 15 min), guarda su HMAC-SHA256 en BD
 * con respuesta uniforme para evitar enumeración de cuentas.
 */
const securityReply = (res,error) => response(res,error.statusCode||500,false,null,error.statusCode?error.message:'No se pudo procesar la verificación.',{code:error.code||'SECURITY_OPERATION_FAILED'});
const forgotPassword = async(req,res)=>{try{
  const email=normalizeEmail(req.body?.email);
  if(!email)return response(res,400,false,null,'El correo es requerido.');
  try{await security.issueReset(email);}catch(e){if(e.statusCode!==429)throw e;}
  return response(res,200,true,null,'Si la cuenta existe, recibirás las instrucciones de recuperación.');
}catch(e){return securityReply(res,e);}};
const verifyOtp=async(req,res)=>{try{return response(res,200,true,await security.checkReset(req.body?.email,req.body?.otp),'Código verificado.');}catch(e){return securityReply(res,e);}};
const resetPassword=async(req,res)=>{try{if(!security.validPassword(req.body?.newPassword))return response(res,400,false,null,'Usa al menos 8 caracteres, mayúscula, número y símbolo.');return response(res,200,true,await security.checkReset(req.body?.email,req.body?.token,req.body?.newPassword),'Contraseña actualizada. Vuelve a iniciar sesión.');}catch(e){return securityReply(res,e);}};
const institutionalCheck=async(req,res)=>{try{
  const cif=String(req.body?.cif||'').trim();if(!/^\d{8}$/.test(cif))return response(res,400,false,null,'El CIF debe contener ocho dígitos.');
  if (!pilot.allowsCifLookup(cif)) return response(res,403,false,null,'Esta identidad no está autorizada para el piloto.',{code:'PILOT_IDENTITY_FORBIDDEN'});
  const match=await rosterSource.lookupCif(cif);
  return response(res,200,true,{eligible:Boolean(match?.record.active),academicStatus:match?.record.active?match.record.academicStatus:null,mayRequestAlumniReview:!match},'Consulta institucional realizada.');
}catch(e){return securityReply(res,e);}};
const reviewService=require('../services/registrationReviewService').createRegistrationReviewService();
const confirmEmail=async(req,res)=>{try{
 const result=await security.confirmEmail(req.body?.requestId,req.body?.code);
 const reviewToken=req.body?.reviewRegistration===true?await reviewService.issue(req.body.requestId):undefined;
 return response(res,200,true,{...result,...(reviewToken?{reviewToken}:{})},'Correo confirmado.');
}catch(e){return securityReply(res,e);}};
const reviewTokenFrom=req=>typeof req.headers?.authorization==='string'&&req.headers.authorization.startsWith('Bearer ')?req.headers.authorization.slice(7):'';
const getRegistrationReview=async(req,res)=>{try{return response(res,200,true,await reviewService.getProfile(reviewTokenFrom(req)),'Revisa tus datos de registro.');}catch(e){return securityReply(res,e);}};
const resumeRegistrationReview=async(req,res)=>{try{return response(res,200,true,{reviewToken:await reviewService.resume(req.user.userId)},'Continúa la revisión de tus datos.');}catch(e){return securityReply(res,e);}};
const completeRegistrationReview=async(req,res)=>{try{return response(res,200,true,await reviewService.complete(reviewTokenFrom(req),req.body),'Datos de registro confirmados.');}catch(e){return securityReply(res,e);}};
const requestEmail=async(req,res)=>{try{return response(res,200,true,await security.resendEmail(req.body?.requestId),'Se encoló un nuevo código para tu correo.');}catch(e){return securityReply(res,e);}};
const privacyPolicy=(_req,res)=>{
  res.set?.('Cache-Control', 'no-store');
  return response(res,200,true,getPrivacyPolicy(),'Aviso de privacidad del piloto.');
};
const getMe=async(req,res)=>{try{
  const u=await prisma.user.findUnique({where:{id:req.user.userId},include:{studentProfile:true,adminProfile:true}});
  if(!u)return response(res,401,false,null,'La sesión ya no es válida.');
  const pending=['STUDENT','ALUMNI'].includes(u.role)&&!u.emailVerifiedAt;
  const requiresRegistrationReview=['STUDENT','ALUMNI'].includes(u.role)&&!u.studentProfile?.registrationReviewedAt;
  const challenge=pending?await prisma.emailVerificationChallenge.findUnique({where:{userId:u.id}}):null;
  return response(res,200,true,{id:u.id,email:u.email,role:u.role,mustChangePassword:u.mustChangePassword,approvalStatus:u.approvalStatus,verified:Boolean(u.verifiedAt),emailVerified:Boolean(u.emailVerifiedAt),canApply:!requiresRegistrationReview&&['STUDENT','ALUMNI'].includes(u.role)&&Boolean(u.emailVerifiedAt&&u.verifiedAt)&&u.approvalStatus==='APPROVED',authVersion:u.authVersion,firstName:u.studentProfile?.firstName||u.adminProfile?.firstName||null,lastName:u.studentProfile?.lastName||u.adminProfile?.lastName||null,sharedReviewAccount:pilot.isSharedReviewAccount(u),requiresEmailVerification:pending,requiresRegistrationReview,verificationRequestId:challenge?.id||null},'Sesión vigente.');
}catch(e){return securityReply(res,e);}};

module.exports = {
  institutionalCheck, confirmEmail, requestEmail, privacyPolicy, getMe, getRegistrationReview, completeRegistrationReview, resumeRegistrationReview,
  registerStudent,
  registerCompany,
  login,
  refresh,
  logout,
  changeInitialPassword,
  verifyCurrentPassword,
  updatePassword,
  forgotPassword,
  verifyOtp,
  resetPassword,
};
