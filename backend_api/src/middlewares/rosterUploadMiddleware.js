const multer = require('multer');
const { MAX_ROSTER_FILE_BYTES } = require('../services/institutionalRosterService');

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_ROSTER_FILE_BYTES, files: 1, fields: 5, fieldSize: 4096 },
  fileFilter: (req, file, done) => {
    if (!/\.xlsx$/i.test(file.originalname || '')) {
      return done(new Error('Selecciona un archivo Excel con extensión .xlsx.'));
    }
    return done(null, true);
  },
}).single('file');

// Multer omite los cuerpos JSON y conserva la compatibilidad del endpoint actual.
const uploadInstitutionalRoster = (req, res, next) => {
  require('../services/fileStaging').stagedOrMultipart(upload, 'file')(req, res, (error) => {
    if (error?.statusCode && error?.code) {
      return res.status(error.statusCode).json({ success: false, data: null, code: error.code, message: error.message });
    }
    if (error) {
      return res.status(400).json({
        success: false, data: null, code: 'INVALID_ROSTER_UPLOAD',
        message: error.code === 'LIMIT_FILE_SIZE'
          ? 'El archivo del padrón supera los 5 MB permitidos.'
          : error.message || 'No se pudo recibir el archivo del padrón.',
      });
    }
    if (req.file && !/\.xlsx$/i.test(req.file.originalname || '')) {
      return res.status(400).json({ success: false, data: null, code: 'INVALID_ROSTER_UPLOAD', message: 'Selecciona un archivo Excel con extensión .xlsx.' });
    }
    return next();
  });
};

module.exports = { uploadInstitutionalRoster };
