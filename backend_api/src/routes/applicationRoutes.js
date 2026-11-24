const express = require('express');
const router = express.Router();
const { applyToJob, getMyApplications, updateApplicationStatus, getApplicationHistory, downloadApplicationDocument } = require('../controllers/applicationController');
const authMiddleware = require('../middlewares/authMiddleware');
const { authorizeRoles } = require('../middlewares/roleMiddleware');
const { uploadCv, handleUploadError } = require('../middlewares/uploadMiddleware');

// Obtener mis aplicaciones (Estudiantes / Egresados)
router.get('/my-applications', authMiddleware, authorizeRoles('STUDENT', 'ALUMNI'), getMyApplications);

// Aplicar a vacante (Solo Estudiantes y Egresados)
// El interceptor multer.single('cvFile') se ejecuta antes del controlador
router.post('/', authMiddleware, authorizeRoles('STUDENT', 'ALUMNI'), uploadCv.single('cvFile'), handleUploadError, applyToJob);
router.get('/:applicationId/history', authMiddleware, authorizeRoles('STUDENT', 'ALUMNI', 'COMPANY', 'ADMIN'), getApplicationHistory);
router.get('/:applicationId/documents/:documentId', authMiddleware, authorizeRoles('STUDENT', 'ALUMNI', 'COMPANY', 'ADMIN'), downloadApplicationDocument);

// Actualizar estado de aplicación (Solo Empresa dueña)
router.patch('/:applicationId/status', authMiddleware, authorizeRoles('COMPANY'), updateApplicationStatus);

module.exports = router;
