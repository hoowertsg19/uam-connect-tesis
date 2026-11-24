/**
 * src/routes/participantRoutes.js
 * Módulo de Participantes — Bolsa de Trabajo UAM (UAM Connect)
 */

const express = require('express');
const router = express.Router();

const { verifyToken, requireParticipant } = require('../middlewares/authMiddleware');
const { uploadCv, handleUploadError } = require('../middlewares/uploadMiddleware');

const {
  getOpenJobs,
  getRecommendedJobs,
  getJobById,
  applyToJob,
  withdrawApplication,
  toggleSavedJob,
  getSavedJobs,
  getMyApplications,
  replaceApplicationCv,
  getApplicationCoach,
  downloadApplicationCv,
  getApplicationAttempt,
  reconcileApplicationAttempt,
} = require('../controllers/participantController');
const { getApplicationHistory, downloadApplicationDocument } = require('../controllers/applicationController');

router.use(verifyToken, requireParticipant);

router.get('/companies/:companyId', require('../services/publicCompanyProfile').createPublicCompanyProfile(require('../config/prisma')));
router.put('/companies/:companyId/follow', require('../services/companyCommunity').createCompanyFollow(require('../config/prisma')));

// IMPORTANTE: /jobs/saved y /jobs/recommended van antes de /jobs/:jobId
router.get('/jobs/catalog', require('../services/jobCatalogService').createCatalogHandler(require('../config/prisma')));
router.get('/jobs/saved', getSavedJobs);
router.get('/jobs/recommended', getRecommendedJobs);
router.get('/jobs', getOpenJobs);
router.get('/jobs/:jobId/application-coach', getApplicationCoach);
router.get('/jobs/:jobId', getJobById);

router.post(
  '/jobs/:jobId/apply',
  uploadCv.single('cv'),
  handleUploadError,
  applyToJob,
);

router.post('/jobs/:jobId/save', toggleSavedJob);

router.get('/applications', getMyApplications);
const internships = require('../controllers/internshipController');
router.get('/applications/:applicationId/internship', internships.participantState);
router.put('/applications/:applicationId/internship-enrollment', internships.selectEnrollment);
router.get('/application-attempts/:idempotencyId', getApplicationAttempt);
router.post('/application-attempts/:idempotencyId/reconcile', reconcileApplicationAttempt);
router.get('/applications/:applicationId/history', getApplicationHistory);
router.get('/applications/:applicationId/documents/:documentId', downloadApplicationDocument);
router.get('/applications/:applicationId/cv', downloadApplicationCv);
router.patch('/applications/:applicationId/withdraw', withdrawApplication);
router.patch(
  '/applications/:applicationId/cv',
  uploadCv.single('cv'),
  handleUploadError,
  replaceApplicationCv,
);

module.exports = router;
