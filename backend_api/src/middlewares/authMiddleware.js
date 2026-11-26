const prisma = require('../config/prisma');
const { suspendedMessage } = require('../services/companyOperationPolicy');
const { readBearerClaims, isAccessClaims, accessExpired, findAccessSession } = require('../services/authSessionService');

/**
 * verifyToken — Verifica la firma y vigencia del JWT.
 * Inyecta el payload decodificado en req.user (normalizando id y userId) y llama a next().
 */
const verifyToken = async (req, res, next) => {
  const deny=(status,message,code)=>res.status(status).json({success:false,data:null,message,code});
  const header=req.headers.authorization;
  if(typeof header!=='string'||!header.startsWith('Bearer '))return deny(401,'Inicia sesión para continuar.','AUTH_REQUIRED');
  const decoded = readBearerClaims(header);
  if(decoded?.purpose==='REGISTRATION_REVIEW')return deny(401,'Este token sólo permite revisar el registro.','INVALID_TOKEN_PURPOSE');
  if (!isAccessClaims(decoded)) return deny(401, 'La sesión no es válida.', 'INVALID_SESSION');
  if (accessExpired(decoded)) return deny(401, 'El acceso expiró. Renueva la sesión para continuar.', 'TOKEN_EXPIRED');
  try {
    const session = await findAccessSession(prisma, decoded);
    if (!session) return deny(401, 'La sesión fue revocada. Vuelve a iniciar sesión.', 'SESSION_REVOKED');
    const { user } = session;
    const route=String(req.originalUrl||'').split('?')[0];
    const passwordRoutes=['/api/auth/me','/api/auth/change-password','/api/auth/update-password','/api/auth/verify-current-password'];
    if(user.mustChangePassword&&!passwordRoutes.includes(route))return deny(403,'Debes cambiar tu contraseña antes de continuar.','PASSWORD_CHANGE_REQUIRED');
    if(user.role==='COMPANY'&&user.companyProfile?.approvalStatus!=='APPROVED'&&!passwordRoutes.includes(route))return deny(403,'La empresa no está habilitada.','COMPANY_NOT_ENABLED');
    if (user.role === 'COMPANY' && user.companyProfile?.operationStatus === 'SUSPENDED') {
      const normalized = route.toLowerCase().replace(/\/+$/, '');
      const informational = req.method === 'GET' && /^\/api\/company\/(operation-status|profile(?:\/identity-changes(?:\/[^/]+)?)?)$/.test(normalized);
      const notifications = /^(?:\/api\/notifications)(?:\/|$)/.test(normalized);
      if (!passwordRoutes.includes(normalized) && !notifications && !informational) return deny(403, suspendedMessage, 'COMPANY_SUSPENDED');
    }
    req.user={...decoded,id:user.id,userId:user.id,role:user.role,email:user.email,emailVerifiedAt:user.emailVerifiedAt,authVersion:user.authVersion};
    return require('./operationLimits').authenticatedLimit(req, res, next);
  }catch {return deny(503,'No se puede comprobar la sesión en este momento.','AUTH_SERVICE_UNAVAILABLE');}
};

/**
 * requireAdmin — Verifica que el usuario autenticado tenga el rol "ADMIN".
 */
const requireAdmin = (req, res, next) => {
  if (!req.user || req.user.role !== 'ADMIN') {
    return res.status(403).json({
      success: false,
      data: null,
      message: 'Acceso denegado: Se requiere rol de Administrador.',
    });
  }
  next();
};

/**
 * requireParticipant — Verifica que el usuario autenticado sea STUDENT o ALUMNI.
 */
const requireParticipant = (req, res, next) => {
  const PARTICIPANT_ROLES = ['STUDENT', 'ALUMNI'];
  if (!req.user || !PARTICIPANT_ROLES.includes(req.user.role)) {
    return res.status(403).json({
      success: false,
      data: null,
      message: 'Acceso denegado: Solo estudiantes y egresados pueden realizar esta acción.',
    });
  }
  next();
};

/**
 * requireEnabledParticipant — Verifica en BD que el participante esté habilitado (RN-01, CA-01):
 * - STUDENT: approvalStatus === 'APPROVED' y verifiedAt != null
 * - ALUMNI: approvalStatus === 'APPROVED'
 */
const requireEnabledParticipant = async (req, res, next) => {
  try {
    const user=await prisma.user.findUnique({where:{id:req.user?.userId},include:{studentProfile:true}});
    await require('../services/institutionalRosterSource').assertParticipantEligibility(user);
    return next();
  }catch(error){return res.status(error.statusCode||503).json({success:false,data:null,code:error.code||'PARTICIPANT_NOT_ENABLED',message:error.statusCode?error.message:'No se puede comprobar tu habilitación en este momento.'});}
};

/**
 * requireCompany — Verifica que el usuario autenticado tenga el rol "COMPANY".
 */
const requireCompany = (req, res, next) => {
  if (!req.user || req.user.role !== 'COMPANY') {
    return res.status(403).json({
      success: false,
      data: null,
      message: 'Acceso denegado: Solo empresas pueden realizar esta acción.',
    });
  }
  next();
};

/**
 * authorizeRoles — Middleware factory para autorizar múltiples roles.
 */
const authorizeRoles = (...roles) => {
  return (req, res, next) => {
    if (!req.user || !req.user.role) {
      return res.status(401).json({
        success: false,
        data: null,
        message: 'Usuario no autenticado o no se encontró su rol.',
      });
    }

    if (!roles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        data: null,
        message: 'Acceso denegado: No tienes permiso para realizar esta acción.',
      });
    }

    next();
  };
};

module.exports = verifyToken;
module.exports.verifyToken = verifyToken;
module.exports.requireAdmin = requireAdmin;
module.exports.requireParticipant = requireParticipant;
module.exports.requireEnabledParticipant = requireEnabledParticipant;
module.exports.requireCompany = requireCompany;
module.exports.authorizeRoles = authorizeRoles;
