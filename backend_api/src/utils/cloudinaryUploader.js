/**
 * src/utils/cloudinaryUploader.js
 * Utilitario para subir buffers de Multer directamente a Cloudinary
 * usando `upload_stream` envuelto en una Promise (compatible con async/await).
 *
 * Uso:
 *   const { uploadToCloudinary } = require('../utils/cloudinaryUploader');
 *   const result = await uploadToCloudinary(req.file.buffer, { folder: 'uam_profiles' });
 *   const imageUrl = result.secure_url;
 */

const cloudinary = require('../config/cloudinary');

const uploadFailed = () => Object.assign(new Error('No se pudo subir la imagen al proveedor.'), { statusCode: 503 });

/**
 * Sube un buffer de archivo a Cloudinary.
 *
 * @param {Buffer} buffer             - Buffer del archivo (desde multer.memoryStorage)
 * @param {object} [options={}]       - Opciones de Cloudinary (folder, resource_type, public_id, etc.)
 * @returns {Promise<object>}         - Objeto de respuesta de Cloudinary con `secure_url`, `public_id`, etc.
 * @throws {Error}                    - Si Cloudinary rechaza la subida
 */
const uploadToCloudinary = (buffer, options = {}) => {
  if (process.env.IMAGE_STORAGE_PROVIDER === 'disabled') return Promise.reject(uploadFailed());
  return new Promise((resolve, reject) => {
    // Defaults razonables que el caller puede sobreescribir
    const uploadOptions = {
      resource_type: 'auto', // Detecta imagen/video/raw automáticamente
      use_filename: false,
      unique_filename: true,
      overwrite: false,
      ...options,
    };

    try {
      const uploadStream = cloudinary.uploader.upload_stream(uploadOptions, (error, result) => {
        if (error) return reject(uploadFailed());
        resolve(result);
      });
      uploadStream.once?.('error', () => reject(uploadFailed()));
      uploadStream.end(buffer);
    } catch {
      reject(uploadFailed());
    }
  });
};

/**
 * Elimina un recurso de Cloudinary por su public_id.
 * Útil para limpiar imágenes antiguas al actualizar el perfil.
 *
 * @param {string} publicId           - public_id devuelto por Cloudinary al subir
 * @param {string} [resourceType='image'] - Tipo: 'image' | 'video' | 'raw'
 * @returns {Promise<object>}
 */
const deleteFromCloudinary = (publicId, resourceType = 'image') => {
  return cloudinary.uploader.destroy(publicId, { resource_type: resourceType });
};

module.exports = { uploadToCloudinary, deleteFromCloudinary };
