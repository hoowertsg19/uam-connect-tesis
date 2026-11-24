/**
 * src/services/imageService.js
 * Servicio de gestión de imágenes — Bolsa de Trabajo UAM
 *
 * Fachada sobre cloudinaryUploader que centraliza la lógica de negocio
 * relacionada con la subida/eliminación de imágenes de la plataforma.
 *
 * Uso:
 *   const { uploadImage } = require('../services/imageService');
 *   const url = await uploadImage(req.file.buffer, 'uam_connect_profiles');
 */

'use strict';

const { uploadToCloudinary, deleteFromCloudinary } = require('../utils/cloudinaryUploader');

/**
 * Sube un buffer de imagen a Cloudinary en la carpeta especificada.
 *
 * @param {Buffer} fileBuffer   - Buffer del archivo (multer.memoryStorage)
 * @param {string} [folder='uam_connect_profiles'] - Carpeta de destino en Cloudinary
 * @param {string} [publicId]   - ID público personalizado (para reemplazar la imagen anterior)
 * @returns {Promise<string>}   - secure_url de Cloudinary lista para guardar en BD
 */
const uploadImage = async (
  fileBuffer,
  folder  = 'uam_connect_profiles',
  publicId = undefined,
) => {
  if (!Buffer.isBuffer(fileBuffer) || fileBuffer.length === 0) {
    throw new Error('El buffer de imagen es inválido o está vacío.');
  }

  const options = {
    folder,
    resource_type: 'image',
    overwrite:     publicId !== undefined, // Solo sobreescribir si se provee un publicId
    // Transformaciones automáticas de calidad/formato para optimizar el CDN
    transformation: [
      { width: 400, height: 400, crop: 'fill', gravity: 'face' },
      { quality: 'auto', fetch_format: 'auto' },
    ],
  };

  if (publicId) {
    options.public_id = publicId;
  }

  const result = await uploadToCloudinary(fileBuffer, options);
  return result.secure_url;
};

/**
 * Elimina una imagen de Cloudinary por su public_id.
 * Usar al reemplazar foto de perfil para evitar acumulación de archivos huérfanos.
 *
 * @param {string} publicId - public_id devuelto por Cloudinary al subir
 * @returns {Promise<void>}
 */
const deleteImage = async (publicId) => {
  if (!publicId) return; // No lanzar error si no hay publicId previo
  await deleteFromCloudinary(publicId, 'image');
};

module.exports = { uploadImage, deleteImage };
