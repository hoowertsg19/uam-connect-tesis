const multer = require('multer');
const { validateCvFile } = require('../utils/cvStorage');
const { MAX_CV_BYTES } = require('../utils/cvFormats');

const memStorage = multer.memoryStorage();

/** Solo acepta imágenes PNG/JPG/JPEG */
const imageFileFilter = (req, file, cb) => {
  const allowedMimes = ['image/png', 'image/jpg', 'image/jpeg'];
  if (allowedMimes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(
      new multer.MulterError(
        'LIMIT_UNEXPECTED_FILE',
        'Solo se permiten imágenes PNG, JPG o JPEG.',
      ),
      false,
    );
  }
};

const uploadImage = multer({
  storage: memStorage,
  fileFilter: imageFileFilter,
  limits: { fileSize: 2 * 1024 * 1024 }, // 2 MB
});

const rawUploadCv = multer({
  storage: memStorage,
  limits: { fileSize: MAX_CV_BYTES + 1, files: 1, fields: 16, parts: 18 },
});

const uploadCv = {
  single(fieldName, { pdfOnly = false } = {}) {
    const read = require('../services/fileStaging').stagedOrMultipart(rawUploadCv.single(fieldName), fieldName);
    return (req, res, next) => {
      req.isCvUpload = true;
      req.isScheduleUpload = pdfOnly;
      read(req, res, (error) => {
        if (error || !req.file) return next(error);
        if (pdfOnly && !/\.pdf$/i.test(req.file.originalname)) {
          return next(Object.assign(new Error('Selecciona un horario en PDF.'), { statusCode: 415, code: 'SCHEDULE_PDF_REQUIRED' }));
        }
        validateCvFile(req.file).then((format) => {
          req.file.cvFormat = format;
          next();
        }, next);
      });
    };
  },
};

const handleUploadError = (err, req, res, next) => {
  if (req.isCvUpload && err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
    if (req.isScheduleUpload) {
      return res.status(413).json({ success: false, data: null, code: 'SCHEDULE_PDF_TOO_LARGE', message: 'El PDF del horario supera el límite de 5 MB.' });
    }
    return res.status(413).json({ success: false, data: null, code: 'CV_TOO_LARGE', message: 'El CV supera el límite de 5 MB.' });
  }
  if (req.isCvUpload && err.statusCode && err.code) {
    return res.status(err.statusCode).json({ success: false, data: null, code: err.code, message: err.message });
  }
  if (err instanceof multer.MulterError) {
    const messages = {
      LIMIT_FILE_SIZE: 'El archivo supera el tamaño máximo permitido (2 MB para imagen).',
      LIMIT_UNEXPECTED_FILE: err.message || 'Tipo de archivo no permitido.',
    };
    return res.status(400).json({
      success: false,
      data: null,
      message: messages[err.code] || `Error de subida: ${err.message}`,
    });
  }
  next(err);
};

module.exports = { uploadImage, uploadCv, handleUploadError };
