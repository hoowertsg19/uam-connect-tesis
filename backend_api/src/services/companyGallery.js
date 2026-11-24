'use strict';
const crypto = require('node:crypto');
const { photoFields } = require('./companyCommunity');
const imageStorage = require('./imageStorage');
const fail = (message, statusCode) => Object.assign(new Error(message), { statusCode });
function isGalleryImage(buffer) {
  return Buffer.isBuffer(buffer) && buffer.length <= 2 * 1024 * 1024 && (
    (buffer.length >= 8 && buffer.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10]))) ||
    (buffer.length >= 3 && buffer[0] === 255 && buffer[1] === 216 && buffer[2] === 255));
}
function createCompanyGallery({ db, upload, remove } = {}) {
  const send = upload || ((buffer, options) => require('../utils/cloudinaryUploader').uploadToCloudinary(buffer, options));
  const destroy = remove || (publicId => require('../config/cloudinary').uploader.destroy(publicId, { resource_type: 'image', invalidate: true }));
  const owner = async req => {
    const company = await db.companyProfile.findUnique({ where: { userId: req.user.userId || req.user.id }, select: { id: true } });
    if (!company) throw fail('No encontramos el perfil de tu empresa.', 404);
    return company.id;
  };
  const error = (res, err) => res.status(err.statusCode || 503).json({ success: false,
    message: err.statusCode ? err.message : 'No pudimos actualizar la galería. Vuelve a intentarlo.' });
  return {
    list: async (req, res) => {
      try {
        const companyProfileId = await owner(req);
        const photos = await db.companyPhoto.findMany({ where: { companyProfileId }, select: photoFields, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }], take: 8 });
        return res.json({ success: true, data: { photos, limit: 8 } });
      } catch (err) { return error(res, err); }
    },
    add: async (req, res) => {
      let uploaded;
      let insertCompleted = false;
      try {
        const companyProfileId = await owner(req);
        if (!isGalleryImage(req.file?.buffer)) throw fail('Elige una imagen JPG o PNG válida de hasta 2 MB.', 400);
        const caption = req.body?.caption ?? '';
        if (typeof caption !== 'string' || caption.trim().length > 120) throw fail('La descripción de la foto admite hasta 120 caracteres.', 400);
        if (await db.companyPhoto.count({ where: { companyProfileId } }) >= 8) throw fail('Tu galería admite 8 fotos. Quita una para agregar otra.', 409);
        if (imageStorage.enabled() && !upload) {
          const bytes = await imageStorage.prepareImage(req.file.buffer);
          const id = await imageStorage.imageStore.write('public', bytes);
          uploaded = { public_id: 'r2:' + id, secure_url: imageStorage.publicPath(id) };
        } else uploaded = await send(req.file.buffer, { resource_type: 'image', folder: `uam_company_gallery/${companyProfileId}`, public_id: crypto.randomUUID(), allowed_formats: ['jpg', 'jpeg', 'png'], transformation: [{ width: 1600, height: 1200, crop: 'limit' }] });
        if (!uploaded.public_id || (!imageStorage.publicId(uploaded.secure_url) && !String(uploaded.secure_url || '').startsWith('https://'))) {
          throw fail('No pudimos preparar la imagen.', 503);
        }
        const photo = await db.$transaction(async tx => {
          await tx.$queryRaw`SELECT id FROM "CompanyProfile" WHERE id = ${companyProfileId} FOR UPDATE`;
          if (await tx.companyPhoto.count({ where: { companyProfileId } }) >= 8) throw fail('Tu galería admite 8 fotos. Quita una para agregar otra.', 409);
          const created = await tx.companyPhoto.create({ data: { companyProfileId, caption: caption.trim(), url: uploaded.secure_url, publicId: uploaded.public_id }, select: photoFields });
          // Conserva el objeto si el INSERT terminó y el resultado del COMMIT es incierto.
          insertCompleted = true;
          return created;
        });
        return res.status(201).json({ success: true, data: photo, message: 'La foto ya forma parte de la presentación pública de tu empresa.' });
      } catch (err) {
        const objectId = imageStorage.storedPublicId(uploaded?.public_id);
        if (objectId) {
          if (!insertCompleted) await imageStorage.cleanup('public', objectId);
        } else if (uploaded?.public_id && !insertCompleted) {
          try { await destroy(uploaded.public_id); } catch { console.error('[companyGallery] UPLOAD_CLEANUP_PENDING'); }
        }
        return error(res, err);
      }
    },
    delete: async (req, res) => {
      try {
        const companyProfileId = await owner(req);
        const photo = await db.companyPhoto.findFirst({ where: { id: req.params.photoId, companyProfileId } });
        if (!photo) throw fail('La foto ya no está en tu galería.', 404);
        const deleted = await db.companyPhoto.deleteMany({ where: { id: photo.id, companyProfileId, publicId: photo.publicId } });
        if (deleted.count !== 1) throw fail('La foto cambió durante la operación. Vuelve a intentarlo.', 409);
        const objectId = imageStorage.storedPublicId(photo.publicId);
        if (objectId) await imageStorage.cleanupDetached(db, 'public', photo.url);
        else if (!imageStorage.enabled() || remove) {
          try { await destroy(photo.publicId); } catch { console.error('[companyGallery] REMOTE_DELETE_PENDING'); }
        }
        return res.json({ success: true, message: 'La foto dejó de aparecer en la galería de tu empresa.' });
      } catch (err) { return error(res, err); }
    },
  };
}
module.exports = { createCompanyGallery, isGalleryImage };
