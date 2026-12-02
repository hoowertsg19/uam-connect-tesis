'use strict';

const prisma = require('../config/prisma');
const {
  formatStudentLanguages,
  normalizeStudentLanguages,
} = require('../constants/studentLanguages');
const {
  STUDENT_EXPERIENCE_PROJECT_ORDER_BY,
  formatStudentExperienceProject,
  validateStudentExperienceProjectPayload,
} = require('../constants/studentExperienceProjects');
const { uploadToCloudinary } = require('../utils/cloudinaryUploader');
const cloudinary = require('../config/cloudinary');
const { logFailure } = require('../utils/logFailure');
const { academicEnrollmentsEnabled } = require('./academicEnrollmentsController');
const { configuration: personalProfileConfiguration } = require('../services/personalProfile');
const { cvMetadataSelect, publicCvDocument } = require('../utils/cvFormats');
const imageStorage = require('../services/imageStorage');
const { PROFILE_PICTURE_FOLDER, participantPicturePath, participantPictureAsset } = require('../utils/participantPicture');
const {
  createImmutableCvDocument,
  cleanupUnreferencedStorageKey,
  markUploadOutcomeUnknown,
  sendCvReference,
} = require('../utils/cvStorage');

const response = (res, statusCode, success, data, message) =>
  res.status(statusCode).json({ success, data, message });

const STUDENT_PROFILE_INCLUDE = {
  currentCvDocument: { select: cvMetadataSelect },
  user: {
    select: {
      email: true,
      role: true,
      approvalStatus: true,
      profilePictureUrl: true,
      createdAt: true,
    },
  },
  experienceProjects: {
    orderBy: STUDENT_EXPERIENCE_PROJECT_ORDER_BY,
  },
};

const getUserId = (req) => req.user?.userId || req.user?.id;

// La identidad académica se establece en el registro y se verifica por las rutas autorizadas.
const EDITABLE_STUDENT_PROFILE_FIELDS = new Set([
  'experience',
  'preferredCity',
  'availability',
  'skills',
  'preferredTracks',
  'preferredModalities',
  'languages',
]);

const PNG_SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const JPEG_SIGNATURE = Buffer.from([255, 216, 255]);

function hasProfilePictureSignature(buffer) {
  // Flutter puede etiquetar como JPEG una imagen PNG seleccionada por el usuario.
  return Buffer.isBuffer(buffer) && [PNG_SIGNATURE, JPEG_SIGNATURE].some((signature) =>
    buffer.length > signature.length && buffer.subarray(0, signature.length).equals(signature));
}

const parseStringArray = (value) => {
  if (Array.isArray(value)) {
    return value
      .map((item) => (typeof item === 'string' ? item.trim() : String(item).trim()))
      .filter(Boolean);
  }

  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  if (!trimmed) return [];

  try {
    const parsed = JSON.parse(trimmed);
    if (Array.isArray(parsed)) return parseStringArray(parsed);
  } catch (_) {
    // CSV fallback below.
  }

  return trimmed
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
};

const formatStudentProfile = (profile) => ({
  ...(academicEnrollmentsEnabled() ? { academicEnrollmentsEnabled: true } : {}),
  ...(personalProfileConfiguration() ? { personalInformationEnabled: true } : {}),
  id: profile.id,
  userId: profile.userId,
  cif: profile.cif,
  role: profile.user?.role || null,
  approvalStatus: profile.user?.approvalStatus || null,
  firstName: profile.firstName,
  lastName: profile.lastName,
  gender: profile.gender,
  major: profile.major,
  graduationYear: profile.graduationYear,
  experience: profile.experience,
  cvUrl: profile.cvUrl || profile.currentCvDocument ? '/api/profile/student/cv/download' : null,
  cvDocument: publicCvDocument(profile.currentCvDocument),
  currentCvDocumentId: profile.currentCvDocumentId || null,
  skills: profile.skills || [],
  preferredTracks: profile.preferredTracks || [],
  preferredModalities: profile.preferredModalities || [],
  preferredCity: profile.preferredCity,
  availability: profile.availability,
  languages: formatStudentLanguages(profile.languages),
  experienceProjects: (profile.experienceProjects || []).map(
    formatStudentExperienceProject,
  ),
  profileCompletedAt: profile.profileCompletedAt || null,
  profileCompletionAnimationShownAt:
    profile.profileCompletionAnimationShownAt || null,
  email: profile.user?.email || '',
  profilePictureUrl: profile.user?.profilePictureUrl || null,
  memberSince: profile.user?.createdAt || null,
});

const getOwnStudentProfile = async (userId, include = STUDENT_PROFILE_INCLUDE) => {
  const profile = await prisma.studentProfile.findUnique({
    where: { userId },
    include,
  });

  if (!profile) {
    const error = new Error('Perfil de estudiante no encontrado.');
    error.statusCode = 404;
    throw error;
  }

  return profile;
};

const getStudentProfile = async (req, res) => {
  try {
    const profile = await getOwnStudentProfile(getUserId(req));
    return response(
      res,
      200,
      true,
      formatStudentProfile(profile),
      'Perfil obtenido correctamente.',
    );
  } catch (error) {
    logFailure('[profileController] getStudentProfile', error);
    return response(
      res,
      error.statusCode || 500,
      false,
      null,
      error.statusCode < 500 ? error.message : 'Error interno al obtener el perfil.',
    );
  }
};

const updateStudentProfile = async (req, res) => {
  try {
    const payload = req.body;
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      return response(res, 400, false, null, 'Envía un objeto con los campos del perfil que deseas actualizar.');
    }
    if (Object.keys(payload).some((field) => !EDITABLE_STUDENT_PROFILE_FIELDS.has(field))) {
      return response(res, 403, false, null, 'La solicitud contiene campos que no puedes actualizar en tu perfil.');
    }

    const dataToUpdate = {};
    const { experience, preferredCity, availability } = payload;
    if (typeof experience === 'string') dataToUpdate.experience = experience.trim() || null;
    if (typeof preferredCity === 'string') dataToUpdate.preferredCity = preferredCity.trim() || null;
    if (typeof availability === 'string') dataToUpdate.availability = availability.trim() || null;

    const skills = parseStringArray(payload.skills);
    if (skills) dataToUpdate.skills = skills;

    const preferredTracks = parseStringArray(payload.preferredTracks);
    if (preferredTracks) dataToUpdate.preferredTracks = preferredTracks;

    const preferredModalities = parseStringArray(payload.preferredModalities);
    if (preferredModalities) dataToUpdate.preferredModalities = preferredModalities;

    if (Object.hasOwn(payload, 'languages')) {
      dataToUpdate.languages = normalizeStudentLanguages(payload.languages);
    }

    if (Object.keys(dataToUpdate).length === 0) {
      return response(res, 400, false, null, 'Debes enviar al menos un campo para actualizar.');
    }

    const userId = getUserId(req);
    await getOwnStudentProfile(userId);
    const updatedProfile = await prisma.studentProfile.update({
      where: { userId },
      data: dataToUpdate,
      include: STUDENT_PROFILE_INCLUDE,
    });

    return response(
      res,
      200,
      true,
      formatStudentProfile(updatedProfile),
      'Perfil actualizado correctamente.',
    );
  } catch (error) {
    logFailure('[profileController] updateStudentProfile', error);
    return response(
      res,
      error.statusCode || 500,
      false,
      null,
      error.statusCode < 500 ? error.message : 'Error interno al actualizar el perfil.',
    );
  }
};

const uploadStudentProfilePicture = async (req, res) => {
  if (!req.file) {
    return response(res, 400, false, null, 'No se recibió ninguna imagen.');
  }
  if (!hasProfilePictureSignature(req.file.buffer)) {
    return response(res, 400, false, null, 'Selecciona una imagen PNG o JPEG válida.');
  }

  try {
    const userId = getUserId(req);
    await getOwnStudentProfile(userId);
    if (imageStorage.enabled()) {
      const bytes = await imageStorage.prepareImage(req.file.buffer, 400, 'cover');
      const profilePictureUrl = await imageStorage.replaceProfileImage(prisma, userId, 'private', bytes);
      return response(res, 200, true, { profilePictureUrl }, 'Foto de perfil actualizada correctamente.');
    }

    const cloudinaryResult = await uploadToCloudinary(req.file.buffer, {
      folder: PROFILE_PICTURE_FOLDER,
      resource_type: 'image',
      type: 'authenticated',
      public_id: `student_${userId}`,
      overwrite: true,
      invalidate: true,
      backup: false,
      format: 'jpg',
      transformation: [
        { width: 400, height: 400, crop: 'fill', gravity: 'face' },
        { quality: 'auto' },
      ],
    });
    if (!Number.isSafeInteger(cloudinaryResult.version) || cloudinaryResult.version < 1) {
      return response(res, 502, false, null, 'El proveedor no confirmó la foto de perfil.');
    }
    const profilePictureUrl = participantPicturePath(userId, cloudinaryResult.version);

    await prisma.user.update({
      where: { id: userId },
      data: { profilePictureUrl },
    });

    return response(
      res,
      200,
      true,
      { profilePictureUrl },
      'Foto de perfil actualizada correctamente.',
    );
  } catch (error) {
    logFailure('[profileController] uploadStudentProfilePicture', error);
    const status = error.statusCode || 500;
    const message = status < 500 ? error.message : status === 503
      ? 'El almacenamiento de imágenes no está disponible. Intenta más tarde.'
      : 'Error interno al subir la foto.';
    return response(res, status, false, null, message);
  }
};

const getStudentProfilePicture = async (req, res) => {
  const { userId, version } = req.params;
  const viewerId = getUserId(req);
  const unavailable = () => response(res, 404, false, null, 'Foto de perfil no disponible.');
  const asset = participantPictureAsset(userId, version);
  const objectId = imageStorage.privateId(version);
  if ((!asset && !objectId) || !/^[a-zA-Z0-9_-]{1,80}$/.test(userId)) return unavailable();
  if (viewerId !== userId && req.user.role !== 'COMPANY') return unavailable();

  try {
    const owner = await prisma.user.findFirst({
      where: {
        id: userId,
        role: { in: ['STUDENT', 'ALUMNI'] },
        profilePictureUrl: participantPicturePath(userId, version),
        ...(viewerId === userId ? {} : {
          applications: {
            some: { status: { not: 'WITHDRAWN' }, job: { companyProfile: { userId: viewerId } } },
          },
        }),
      },
      select: { id: true },
    });
    if (!owner) return unavailable();

    if (objectId) {
      const bytes = await imageStorage.imageStore.read('private', objectId);
      res.set('Cache-Control', 'private, no-store');
      res.vary('Authorization');
      return res.type('image/jpeg').send(bytes);
    }
    const url = cloudinary.url(asset.publicId, {
      type: 'authenticated', resource_type: 'image', secure: true, sign_url: true, format: 'jpg', version: asset.version,
    });
    const picture = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(10000) });
    if (!picture.ok || picture.headers.get('content-type')?.split(';')[0] !== 'image/jpeg') {
      return response(res, 502, false, null, 'No se pudo recuperar la foto de perfil.');
    }
    const bytes = Buffer.from(await picture.arrayBuffer());
    res.set('Cache-Control', 'private, no-store');
    res.set('Vary', 'Authorization');
    return res.type('image/jpeg').send(bytes);
  } catch {
    return response(res, 502, false, null, 'No se pudo recuperar la foto de perfil.');
  }
};

const uploadStudentCv = async (req, res) => {
  if (!req.file || !req.file.buffer) {
    return response(res, 400, false, null, 'No se recibió ningún CV.');
  }

  let newlyCreatedStorageKey = null;
  let transactionCallbackCompleted = false;
  try {
    const userId = getUserId(req);
    await getOwnStudentProfile(userId);

    const updatedProfile = await prisma.$transaction(async (tx) => {
      const { cvDocument, storageKey } = await createImmutableCvDocument(tx, {
        userId,
        buffer: req.file.buffer,
        originalName: req.file.originalname,
        format: req.file.cvFormat,
        onStorageKey: (key) => { newlyCreatedStorageKey = key; },
      });
      newlyCreatedStorageKey = storageKey;

      // RN-09: Solo actualiza el CV activo del perfil. Las postulaciones históricas conservan su CvDocument original inmutable.
      const profile = await tx.studentProfile.update({
        where: { userId },
        data: {
          cvUrl: storageKey,
          currentCvDocumentId: cvDocument.id,
        },
        include: STUDENT_PROFILE_INCLUDE,
      });
      // El callback terminó; un error posterior puede ser pérdida de ACK del commit.
      transactionCallbackCompleted = true;
      return profile;
    });

    return response(
      res,
      200,
      true,
      formatStudentProfile(updatedProfile),
      'Este CV se usará en tus próximas postulaciones. Los envíos anteriores conservan su documento.',
    );
  } catch (error) {
    const storageKey = newlyCreatedStorageKey || error.storageKey;
    if (storageKey) {
      if (transactionCallbackCompleted) {
        // No inferir rollback por un error de conexión después de COMMIT.
        await markUploadOutcomeUnknown(storageKey).catch(() => {});
      } else {
        await cleanupUnreferencedStorageKey(storageKey).catch(() => {});
      }
    }
    logFailure('[profileController] uploadStudentCv', error);
    return res.status(error.statusCode || 500).json({ success: false, data: null, code: error.statusCode ? error.code : undefined, message: error.statusCode ? error.message : 'Error interno al subir el CV.' });
  }
};

const downloadStudentCv = async (req, res) => {
  try {
    const profile = await getOwnStudentProfile(getUserId(req), { ...STUDENT_PROFILE_INCLUDE, currentCvDocument: true });
    const reference = profile.currentCvDocument?.storageKey || profile.cvUrl;
    if (!reference) {
      return response(res, 404, false, null, 'No hay CV disponible.');
    }
    return sendCvReference(res, reference, profile.currentCvDocument);
  } catch (error) {
    logFailure('[profileController] downloadStudentCv', error);
    return response(
      res,
      error.statusCode || 500,
      false,
      null,
      error.statusCode < 500 ? error.message : 'Error interno al descargar el CV.',
    );
  }
};

const deleteStudentCv = async (req, res) => {
  try {
    const userId = getUserId(req);
    await getOwnStudentProfile(userId);

    // RN-09: Desvincula el CV actual del perfil sin borrar los documentos históricos asociados a postulaciones previas.
    const updatedProfile = await prisma.studentProfile.update({
      where: { userId },
      data: {
        cvUrl: null,
        currentCvDocumentId: null,
      },
      include: STUDENT_PROFILE_INCLUDE,
    });

    return response(
      res,
      200,
      true,
      formatStudentProfile(updatedProfile),
      'CV desvinculado de tu perfil. Las postulaciones previas conservan su documento original.',
    );
  } catch (error) {
    logFailure('[profileController] deleteStudentCv', error);
    return response(
      res,
      error.statusCode || 500,
      false,
      null,
      error.statusCode < 500 ? error.message : 'Error interno al eliminar el CV.',
    );
  }
};

const createStudentExperienceProject = async (req, res) => {
  try {
    const userId = getUserId(req);
    const profile = await getOwnStudentProfile(userId);
    const validation = validateStudentExperienceProjectPayload(req.body);

    if (validation.error) {
      return response(res, 400, false, null, validation.error);
    }

    const dataToCreate = { ...validation.data };
    if (dataToCreate.sortOrder === undefined) {
      const maxSortOrder = await prisma.studentExperienceProject.aggregate({
        where: { studentProfileId: profile.id },
        _max: { sortOrder: true },
      });
      dataToCreate.sortOrder = (maxSortOrder._max.sortOrder ?? -1) + 1;
    }

    const experienceProject = await prisma.studentExperienceProject.create({
      data: {
        ...dataToCreate,
        studentProfileId: profile.id,
      },
    });

    return response(
      res,
      201,
      true,
      { experienceProject: formatStudentExperienceProject(experienceProject) },
      'Experiencia o proyecto agregado correctamente.',
    );
  } catch (error) {
    logFailure('[profileController] createStudentExperienceProject', error);
    return response(
      res,
      error.statusCode || 500,
      false,
      null,
      error.statusCode < 500 ? error.message : 'Error interno al agregar la experiencia o proyecto.',
    );
  }
};

const updateStudentExperienceProject = async (req, res) => {
  try {
    const userId = getUserId(req);
    const profile = await getOwnStudentProfile(userId);
    const experienceProject = await prisma.studentExperienceProject.findFirst({
      where: {
        id: req.params.id,
        studentProfileId: profile.id,
      },
    });

    if (!experienceProject) {
      return response(res, 404, false, null, 'Experiencia o proyecto no encontrado.');
    }

    const validation = validateStudentExperienceProjectPayload(req.body);
    if (validation.error) {
      return response(res, 400, false, null, validation.error);
    }

    const dataToUpdate = { ...validation.data };
    if (dataToUpdate.sortOrder === undefined) delete dataToUpdate.sortOrder;

    const updatedExperienceProject = await prisma.studentExperienceProject.update({
      where: { id: experienceProject.id },
      data: dataToUpdate,
    });

    return response(
      res,
      200,
      true,
      {
        experienceProject: formatStudentExperienceProject(
          updatedExperienceProject,
        ),
      },
      'Experiencia o proyecto actualizado correctamente.',
    );
  } catch (error) {
    logFailure('[profileController] updateStudentExperienceProject', error);
    return response(
      res,
      error.statusCode || 500,
      false,
      null,
      error.statusCode < 500 ? error.message : 'Error interno al actualizar la experiencia o proyecto.',
    );
  }
};

const deleteStudentExperienceProject = async (req, res) => {
  try {
    const userId = getUserId(req);
    const profile = await getOwnStudentProfile(userId);
    const experienceProject = await prisma.studentExperienceProject.findFirst({
      where: {
        id: req.params.id,
        studentProfileId: profile.id,
      },
      select: { id: true },
    });

    if (!experienceProject) {
      return response(res, 404, false, null, 'Experiencia o proyecto no encontrado.');
    }

    await prisma.studentExperienceProject.delete({
      where: { id: experienceProject.id },
    });

    return response(
      res,
      200,
      true,
      { id: experienceProject.id },
      'Experiencia o proyecto eliminado correctamente.',
    );
  } catch (error) {
    logFailure('[profileController] deleteStudentExperienceProject', error);
    return response(
      res,
      error.statusCode || 500,
      false,
      null,
      error.statusCode < 500 ? error.message : 'Error interno al eliminar la experiencia o proyecto.',
    );
  }
};

const markStudentProfileCompletionAnimationShown = async (req, res) => {
  try {
    const userId = getUserId(req);
    const profile = await getOwnStudentProfile(userId);
    const now = new Date();
    const dataToUpdate = {};

    if (!profile.profileCompletedAt) {
      dataToUpdate.profileCompletedAt = now;
    }

    if (!profile.profileCompletionAnimationShownAt) {
      dataToUpdate.profileCompletionAnimationShownAt = now;
    }

    const updatedProfile = Object.keys(dataToUpdate).length
      ? await prisma.studentProfile.update({
          where: { userId },
          data: dataToUpdate,
          include: STUDENT_PROFILE_INCLUDE,
        })
      : profile;

    return response(
      res,
      200,
      true,
      formatStudentProfile(updatedProfile),
      'Estado de animación actualizado correctamente.',
    );
  } catch (error) {
    logFailure('[profileController] markStudentProfileCompletionAnimationShown', error);
    return response(
      res,
      error.statusCode || 500,
      false,
      null,
      error.statusCode < 500 ? error.message : 'Error interno al actualizar el estado de animación.',
    );
  }
};

module.exports = {
  getStudentProfile,
  updateStudentProfile,
  uploadStudentProfilePicture,
  getStudentProfilePicture,
  uploadStudentCv,
  downloadStudentCv,
  deleteStudentCv,
  createStudentExperienceProject,
  updateStudentExperienceProject,
  deleteStudentExperienceProject,
  markStudentProfileCompletionAnimationShown,
};
