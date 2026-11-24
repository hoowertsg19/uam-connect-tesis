/**
 * src/routes/companyRoutes.js
 * Módulo de Empresas — Bolsa de Trabajo UAM (UAM Connect)
 */

const express = require('express');
const router = express.Router();
const { getApplicationHistory, downloadApplicationDocument } = require('../controllers/applicationController');

const { verifyToken, requireCompany } = require('../middlewares/authMiddleware');
const { uploadImage, handleUploadError } = require('../middlewares/uploadMiddleware');

const {
  createJob,
  saveDraftJob,
  publishDraftJob,
  reviseMyJob,
  discardJobRevision,
  reviewJobQuality,
  getMyJobs,
  updateMyJobStatus,
  deleteMyJob,
  getJobApplications,
  downloadApplicationCv,
  updateApplicationStatus,
  getDashboard,
} = require('../controllers/companyController');

const {
  getProfile,
  updateProfile,
  uploadProfilePicture,
  deleteProfilePicture,
} = require('../controllers/companyProfileController');

router.use(verifyToken, requireCompany);
router.get('/operation-status', require('../services/companyOperations').createCompanyOperationHandlers(require('../config/prisma')).state);

router.get('/dashboard', getDashboard);
router.get(
  '/dashboard/activity',
  require('../services/companyDashboardActivity').createCompanyDashboardActivity(require('../config/prisma')),
);
const insights = require('../services/companyInsightsService').createCompanyInsights(require('../config/prisma'));
router.get('/reports', insights.reports);
router.get('/reports/export', require('../services/companyReportExport').createCompanyReportExport(require('../config/prisma')));
router.get('/notification-preferences', insights.preferences);
router.patch('/notification-preferences', insights.updatePreferences);


const identity = require('../services/companyIdentityChanges').createCompanyIdentityHandlers(require('../config/prisma'));
router.get('/profile/identity-changes', identity.ownList);
router.post('/profile/identity-changes', identity.create);
router.get('/profile/identity-changes/:id', identity.ownRead);
router.post('/profile/identity-changes/:id/cancel', identity.cancel);
router.get('/profile', getProfile);
const gallery = require('../services/companyGallery').createCompanyGallery({ db: require('../config/prisma') });
router.get('/profile/gallery', gallery.list);
router.post('/profile/gallery', uploadImage.single('image'), handleUploadError, gallery.add);
router.delete('/profile/gallery/:photoId', gallery.delete);
router.put('/profile', updateProfile);
router.patch('/profile', updateProfile);
router.post(
  '/profile/picture',
  uploadImage.single('image'),
  handleUploadError,
  uploadProfilePicture,
);
router.delete('/profile/picture', deleteProfilePicture);

// ─── Vacantes y Pasantías (RF-03, RF-04, RN-10, RN-11, RN-12, RN-15) ─────────
router.post('/jobs', createJob);
router.post('/jobs/drafts', saveDraftJob);
router.post('/jobs/quality-review', reviewJobQuality);
router.post('/jobs/:jobId/publish', publishDraftJob);
router.post('/jobs/:jobId/submit', publishDraftJob);
router.post('/jobs/:jobId/revise', reviseMyJob);
router.post('/jobs/:jobId/discard-revision', discardJobRevision);
router.get('/jobs', getMyJobs);
router.patch('/jobs/:jobId/status', updateMyJobStatus);
router.delete('/jobs/:jobId', deleteMyJob);
router.get('/jobs/:jobId/applications', getJobApplications);
router.post('/jobs/:jobId/academic-grades/query', require('../controllers/academicGradeController').queryCompanyGrades);
const internships = require('../controllers/internshipController');
const employment = require('../controllers/internshipEmploymentController');
router.get('/internships', employment.companyList);
router.get('/internships/:applicationId', employment.companyDetail);
router.put('/internships/:applicationId/employment', employment.companyRecord);
router.get('/applications/:applicationId/internship', internships.companyState);
router.post('/applications/:applicationId/internship/cancellation-request', internships.requestCancellation);

// ─── Gestión de Postulaciones (RF-06, RN-05, CA-06) ──────────────────────────
router.get('/applications/:applicationId/cv', downloadApplicationCv);
router.get('/applications/:applicationId/availability', require('../controllers/participantScheduleController').companyAvailability);
router.get('/applications/:applicationId/history', getApplicationHistory);
router.get('/applications/:applicationId/documents/:documentId', downloadApplicationDocument);
router.patch('/applications/:applicationId/status', updateApplicationStatus);

module.exports = router;
