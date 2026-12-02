/**
 * src/controllers/companyProfileController.js
 * Módulo de Perfil de Empresa — Bolsa de Trabajo UAM
 *
 * Endpoints:
 *   GET  /api/company/profile              → Obtener perfil completo
 *   PUT  /api/company/profile              → Actualizar datos del perfil
 *   POST /api/company/profile/picture      → Subir/actualizar foto de perfil
 *
 * Seguridad:
 *   Todas las rutas están protegidas con verifyToken + requireCompany (guard global).
 *   Cada handler valida que el CompanyProfile pertenezca al req.user.id del JWT.
 */

'use strict';

const prisma = require('../config/prisma');
const { uploadToCloudinary } = require('../utils/cloudinaryUploader');
const imageStorage = require('../services/imageStorage');
const { logFailure } = require('../utils/logFailure');
const { operationState, suspendedMessage } = require('../services/companyOperationPolicy');
const { editableFields, parseProfilePatch, profileChanges, profileRevision, recordProfileAudit } = require('../services/companyProfilePolicy');
const { readCompanyProfileMetrics } = require('../services/companyCommunity');

// ─── Carpeta destino en Cloudinary ────────────────────────────────────────────
const CLOUDINARY_FOLDER = 'uam_connect_profiles';

// ─── Helpers ──────────────────────────────────────────────────────────────────

/**
 * Obtiene el CompanyProfile del usuario autenticado.
 * Lanza un objeto de respuesta 404 si no existe.
 */
async function _getOwnProfile(userId) {
  const profile = await prisma.companyProfile.findUnique({
    where: { userId },
    include: {
      user: {
        select: {
          email:             true,
          profilePictureUrl: true,
          createdAt:         true,
        },
      },
    },
  });

  if (!profile) {
    const err = new Error('Perfil de empresa no encontrado.');
    err.statusCode = 404;
    throw err;
  }

  return profile;
}

const profileFields = (profile) => ({
  id: profile.id,
  companyName: profile.companyName,
  contactName: profile.contactName,
  nif: profile.nif,
  ...operationState(profile),
  ...Object.fromEntries(editableFields.map((field) => [field, profile[field]])),
  revision: profile.profileRevision,
});

const suspended = { status: 403, code: 'COMPANY_SUSPENDED', message: suspendedMessage };
const sendProfileFailure = (res, { status, code, message, fields }) =>
  res.status(status).json({ success: false, data: null, code, message, ...(fields?.length && { fields }) });

const conflict = {
  status: 409, code: 'COMPANY_PROFILE_REVISION_CONFLICT',
  message: 'El perfil cambió en otra sesión. Recarga los datos vigentes antes de guardar.',
};
const inactive = {
  status: 403, code: 'COMPANY_PROFILE_NOT_EDITABLE',
  message: 'La cuenta o la empresa ya no tiene autorización para editar el perfil.',
};

// ─── Controladores ────────────────────────────────────────────────────────────

/**
 * GET /api/company/profile
 * Devuelve todos los datos del CompanyProfile del usuario logueado.
 */
const getProfile = async (req, res) => {
  try {
    const profile = await _getOwnProfile(req.user.userId);
    const metrics = await readCompanyProfileMetrics(prisma, profile.id);

    return res.status(200).json({
      success: true,
      data: {
        ...profileFields(profile),
        profilePictureUrl: profile.user.profilePictureUrl,
        email:             profile.user.email,
        memberSince:       profile.user.createdAt,
        metrics,
      },
      message: 'Perfil obtenido correctamente.',
    });
  } catch (error) {
    logFailure('[companyProfileController] getProfile', error);
    const status = error.statusCode || 500;
    return res.status(status).json({
      success: false,
      data:    null,
      message: error.statusCode < 500 ? error.message : 'Error interno al obtener el perfil.',
    });
  }
};

/**
 * PATCH /api/company/profile y PUT compatible. Revisión obligatoria para ambas rutas.
 */
const updateProfile = async (req, res) => {
  const actor = req.user;
  const parsed = parseProfilePatch(req.body);
  if (parsed.error) {
    if (parsed.error.code === 'COMPANY_PROFILE_PROTECTED_FIELDS') {
      try {
        const own = await prisma.companyProfile.findUnique({ where: { userId: actor.userId }, select: { id: true } });
        if (own) await recordProfileAudit(prisma, {
          userId: actor.userId, companyProfileId: own.id, action: 'Intento rechazado de editar identidad empresarial',
          fields: parsed.error.fields, unknownFieldCount: parsed.error.unknownFieldCount,
        });
      } catch (error) { logFailure('[companyProfileController] protectedUpdate', error); }
    }
    return sendProfileFailure(res, parsed.error);
  }
  const expected = profileRevision(req.get('X-Company-Profile-Revision'));
  if (expected === null) {
    return sendProfileFailure(res, {
      status: 428, code: 'COMPANY_PROFILE_REVISION_REQUIRED',
      message: 'Carga la versión actual del perfil e incluye su revisión antes de guardar.',
    });
  }

  try {
    const result = await prisma.$transaction(async (tx) => {
      const where = { userId: actor.userId, approvalStatus: 'APPROVED',
        user: { role: 'COMPANY', authVersion: actor.authVersion, mustChangePassword: false } };
      const current = await tx.companyProfile.findFirst({ where });
      if (!current) return { error: inactive };
      if (current.operationStatus === 'SUSPENDED') return { error: suspended };
      if (current.profileRevision !== expected) return { error: conflict };
      const patch = profileChanges(current, parsed.changes);
      if (patch.error) return patch;
      const fields = Object.keys(patch.changes);
      if (!fields.length) return { profile: current };
      const updated = await tx.companyProfile.updateMany({
        where: { ...where, operationStatus: 'ENABLED', id: current.id, profileRevision: expected },
        data: { ...patch.changes, profileRevision: { increment: 1 } },
      });
      if (!updated.count) {
        const latest = await tx.companyProfile.findFirst({ where, select: { operationStatus: true } });
        return { error: latest?.operationStatus === 'SUSPENDED' ? suspended : latest ? conflict : inactive };
      }

      const profile = await tx.companyProfile.findUniqueOrThrow({ where: { id: current.id } });
      await recordProfileAudit(tx, {
        userId: actor.userId, companyProfileId: profile.id, action: 'Perfil empresarial actualizado',
        fields, revision: profile.profileRevision,
      });
      return { profile };
    });
    if (result.error) return sendProfileFailure(res, result.error);
    return res.json({ success: true, data: profileFields(result.profile), message: 'Perfil empresarial actualizado.' });
  } catch (error) {
    logFailure('[companyProfileController] updateProfile', error);
    return sendProfileFailure(res, { status: 500, code: 'COMPANY_PROFILE_UPDATE_FAILED', message: 'No se pudo actualizar el perfil.' });
  }
};

const auditLogo = (tx, profile, action) => recordProfileAudit(tx, {
  userId: profile.userId,
  companyProfileId: profile.id,
  action,
  fields: ['profilePictureUrl'],
});

/**
 * POST /api/company/profile/picture
 * Recibe una imagen (campo "image") a través de multer (memoryStorage),
 * la sube a Cloudinary en la carpeta 'uam_connect_profiles'
 * y actualiza profilePictureUrl en la tabla User.
 */
const uploadProfilePicture = async (req, res) => {
  // multer ya garantiza que solo llegan imágenes válidas (imageFileFilter)
  if (!req.file) {
    return res.status(400).json({
      success: false,
      data:    null,
      message: 'No se recibió ninguna imagen. Envía el archivo en el campo "image".',
    });
  }

  try {
    // ── Verificar que el perfil existe ───────────────────────────────────
    const profile = await _getOwnProfile(req.user.userId);
    if (imageStorage.enabled()) {
      const bytes = await imageStorage.prepareImage(req.file.buffer, 400, 'cover');
      const profilePictureUrl = await imageStorage.replaceProfileImage(prisma, req.user.userId, 'public', bytes,
        (tx) => auditLogo(tx, profile, 'Logotipo empresarial actualizado'));
      return res.json({ success: true, data: { profilePictureUrl }, message: 'Foto de perfil actualizada correctamente.' });
    }

    // ── Subir buffer a Cloudinary ─────────────────────────────────────────
    const cloudinaryResult = await uploadToCloudinary(req.file.buffer, {
      folder:        CLOUDINARY_FOLDER,
      resource_type: 'image',
      // public_id con userId garantiza reemplazo limpio si la empresa
      // sube varias veces (sobreescribe la anterior en Cloudinary)
      public_id:     `company_${req.user.userId}`,
      overwrite:     true,
      // Transformación automática: cuadrado de 400px, calidad optimizada
      transformation: [
        { width: 400, height: 400, crop: 'fill', gravity: 'face' },
        { quality: 'auto', fetch_format: 'auto' },
      ],
    });

    const profilePictureUrl = cloudinaryResult.secure_url;

    // ── Actualizar User.profilePictureUrl ────────────────────────────────
    await prisma.$transaction(async (tx) => {
      await tx.user.update({ where: { id: req.user.userId }, data: { profilePictureUrl } });
      await auditLogo(tx, profile, 'Logotipo empresarial actualizado');
    });

    return res.status(200).json({
      success: true,
      data:    { profilePictureUrl },
      message: 'Foto de perfil actualizada correctamente.',
    });
  } catch (error) {
    logFailure('[companyProfileController] uploadProfilePicture', error);
    const status = error.statusCode || 500;
    const message = status < 500 ? error.message : status === 503
      ? 'El almacenamiento de imágenes no está disponible. Intenta más tarde.'
      : 'Error interno al subir la imagen.';
    return res.status(status).json({
      success: false,
      data:    null,
      message,
    });
  }
};

/**
 * DELETE /api/company/profile/picture
 * Elimina la foto de perfil actual (la retorna a nulo).
 */
const deleteProfilePicture = async (req, res) => {
  try {
    const id = req.user.userId;
    const profile = await _getOwnProfile(id);
    const reference = profile.user.profilePictureUrl;
    const changed = await prisma.$transaction(async (tx) => {
      const result = await tx.user.updateMany({
        where: { id, profilePictureUrl: reference },
        data: { profilePictureUrl: null },
      });
      if (result.count === 1 && reference) await auditLogo(tx, profile, 'Logotipo empresarial retirado');
      return result;
    });
    if (changed.count !== 1) {
      return res.status(409).json({ success: false, message: 'La foto cambió durante la operación. Vuelve a intentarlo.' });
    }
    await imageStorage.cleanupDetached(prisma, 'public', reference);

    return res.status(200).json({
      success: true,
      message: 'Foto de perfil eliminada correctamente.',
    });
  } catch (error) {
    logFailure('[companyProfileController] deleteProfilePicture', error);
    const status = error.statusCode || 500;
    return res.status(status).json({
      success: false,
      data:    null,
      message: error.statusCode < 500 ? error.message : 'Error interno al eliminar la imagen.',
    });
  }
};

module.exports = { getProfile, updateProfile, uploadProfilePicture, deleteProfilePicture };
