/**
 * src/routes/adminRoutes.js
 * Rutas del Panel de Administrador — Bolsa de Trabajo UAM (UAM Connect)
 *
 * Todas las rutas están protegidas por verifyToken + requireAdmin.
 */

const express = require('express');
const router = express.Router();

const { verifyToken, requireAdmin } = require('../middlewares/authMiddleware');
const { uploadInstitutionalRoster } = require('../middlewares/rosterUploadMiddleware');

const {
  getDashboardStats,
  importInstitutionalRecords,
  listInstitutionalRecords,
  listParticipants,
  deactivateParticipant,
  verifyStudent,
  decideAlumni,
  approveAlumniBatch,
  getPendingCompanies,
  listAllCompanies,
  approveCompany,
  rejectCompany,
  getPendingJobs,
  listAllJobs,
  updateJobStatus,
  getActiveCompanies,
  getReports,
  exportReports,
  generateReport,
  getAuditLogs,
  getSettings,
  updateSettings,
  triggerPeriodicAlerts,
} = require('../controllers/adminController');

router.use(verifyToken, requireAdmin);
const internships = require('../controllers/internshipController');
const employment = require('../controllers/internshipEmploymentController');
router.get('/internships/availability', (_req, res) => res.json({ success: true, data: { enabled: require('../services/internshipService').enabled() } }));
router.get('/internships', internships.adminQueue);
router.get('/internships/:applicationId', internships.adminCase);
router.get('/internships/:applicationId/employment', employment.adminDetail);
router.put('/internships/:applicationId/employment', employment.adminCorrect);
router.post('/internships/:applicationId/decision', internships.adminDecision);
router.put('/internship-classifications/:versionId', internships.classify);

const management = require('../services/adminManagement').createAdminManagement(require('../config/prisma'));
const {rateLimit} = require('express-rate-limit');
const assistantLimit = rateLimit({windowMs:60000,limit:6,keyGenerator:req=>req.user.userId||req.user.id,standardHeaders:'draft-8',legacyHeaders:false,message:{success:false,message:'Has realizado varias consultas. Espera un minuto antes de volver a consultar la IA.'}});
const identity = require('../services/companyIdentityChanges').createCompanyIdentityHandlers(require('../config/prisma'));
router.get('/workspace/companies/identity-changes', identity.adminList);
router.get('/workspace/companies/identity-changes/:id', identity.adminRead);
router.post('/workspace/companies/identity-changes/:id/decision', identity.resolve);
router.get('/workspace/companies', management.list('companies'));
router.get('/workspace/jobs', management.list('jobs'));
const operations = require('../services/companyOperations').createCompanyOperationHandlers(require('../config/prisma'));
router.get('/workspace/companies/:id/operation-status', operations.dossier);
router.patch('/workspace/companies/:id/operation-status', operations.change);
router.get('/workspace/companies/:id', management.company);
router.get('/workspace/jobs/:id', management.job);
router.get('/workspace/participants/:id', management.participant);
const personalProfile = require('../controllers/personalProfileController');
router.get('/workspace/participants/:id/personal-information/availability', personalProfile.adminAvailability);
router.get('/workspace/participants/:id/personal-information', personalProfile.getAdmin);
router.post('/workspace/jobs/:id/assistant', assistantLimit, management.assistant);
router.get('/workspace/operations', management.operations);
router.get('/workspace/queue', management.queue);

// ─── Dashboard ────────────────────────────────────────────────────────────────
router.get('/dashboard-stats', getDashboardStats);

// ─── Padrón Institucional y Verificación de Participantes (P6 — EV_ID_01, EV_ID_02)
router.post('/institutional-records/import', uploadInstitutionalRoster, importInstitutionalRecords);
router.get('/institutional-records', listInstitutionalRecords);
router.get('/participants', listParticipants);
router.post('/participants/:userId/deactivate', deactivateParticipant);
router.patch('/students/:userId/verify', verifyStudent);
router.patch('/alumni/:userId/decision', decideAlumni);
router.post('/alumni/batch-approve', approveAlumniBatch);

// ─── Gestión de Empresas (P6 — EV_CO_01) ──────────────────────────────────────
router.get('/companies', listAllCompanies);
router.get('/companies/pending', getPendingCompanies);
router.get('/companies/active', getActiveCompanies);
router.patch('/companies/:companyProfileId/approve', approveCompany);
router.patch('/companies/:companyProfileId/reject', rejectCompany);

// ─── Moderación y Versionado de Oportunidades (P7 — EV_JOB_03, EV_JOB_04, EV_JOB_07)
router.get('/jobs', listAllJobs);
router.get('/jobs/pending', getPendingJobs);
router.patch('/jobs/:jobId/status', updateJobStatus);

// ─── Reportes Operativos P8 (RF-10, Tabla 9, CA-10) ───────────────────────────
router.get('/reports', getReports);
router.get('/reports/internships/availability', (_req, res) => res.json({
  success: true,
  data: { enabled: require('../services/institutionalInternshipReport').enabled() },
}));
router.get('/reports/export', exportReports);
router.get('/reports/jobs', generateReport);

// ─── Bitácora de Auditoría, Alertas y Configuración ───────────────────────────
router.get('/audit', require('../services/adminWorkspace').createAdminActivity(require('../config/prisma')));
router.get('/audit-logs', getAuditLogs);
router.get('/settings', getSettings);
router.put('/settings', updateSettings);
router.post('/alerts/run', triggerPeriodicAlerts);

module.exports = router;
