const express = require('express');
const router = express.Router();
const {
	createJob,
	enhanceDescription,
	extractRequirements,
	formatDescription,
	listJobs,
	getJobApplicants,
	updateJobStatus,
	toggleSaveJob,
} = require('../controllers/jobController');
const authMiddleware = require('../middlewares/authMiddleware');
const { authorizeRoles } = require('../middlewares/roleMiddleware');

// Listar vacantes (Accesible para todos los autenticados/estudiantes)
router.get('/', authMiddleware, authorizeRoles('STUDENT', 'ALUMNI'), listJobs);

// Crear vacante (Solo Empresas)
router.post('/', authMiddleware, authorizeRoles('COMPANY'), createJob);

// Mejorar descripcion de vacante con IA (Solo Empresas)
router.post('/enhance-description', authMiddleware, authorizeRoles('COMPANY'), enhanceDescription);

// Extraer requisitos clave con IA sin modificar la descripcion (Solo Empresas)
router.post('/extract-requirements', authMiddleware, authorizeRoles('COMPANY'), extractRequirements);

// Mejorar formato visual de la descripcion sin alterar la idea original (Solo Empresas)
router.post('/format-description', authMiddleware, authorizeRoles('COMPANY'), formatDescription);

// Ver aplicantes de una vacante (Solo Empresas)
router.get('/:id/applicants', authMiddleware, authorizeRoles('COMPANY'), getJobApplicants);

// Actualizar estado de vacante (Solo Empresas, cancelar/cerrar)
router.put('/:id/status', authMiddleware, authorizeRoles('COMPANY'), updateJobStatus);

// Guardar / Quitar de favoritos (Solo Estudiantes/Egresados)
router.post('/:jobId/save', authMiddleware, authorizeRoles('STUDENT', 'ALUMNI'), toggleSaveJob);

module.exports = router;
