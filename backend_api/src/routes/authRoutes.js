/**
 * src/routes/authRoutes.js
 * Rutas de Autenticación — Bolsa de Trabajo UAM
 *
 * Rutas públicas (sin JWT):
 *   POST  /api/auth/register/student   → Registro de estudiante/alumni
 *   POST  /api/auth/register/company   → Solicitud de registro de empresa
 *   POST  /api/auth/login              → Login universal
 *   POST  /api/auth/refresh            → Rotar la sesión con su credencial de renovación
 *   POST  /api/auth/logout             → Revocar la sesión con acceso o renovación vigente
 *   POST  /api/auth/forgot-password    → Solicitar reseteo de contraseña
 *   POST  /api/auth/reset-password     → Confirmar reseteo con token
 *
 * Rutas protegidas (requieren JWT válido):
 *   PATCH /api/auth/change-password    → Cambio forzado de contraseña inicial
 *   POST  /api/auth/verify-current-password → Verifica contraseña actual
 *   PATCH /api/auth/update-password    → Cambio de contraseña desde sesión activa
 */

const express = require('express');
const router = express.Router();
const { participantCifLoginLimit } = require('../middlewares/participantCifLogin');

const {
  institutionalCheck, confirmEmail, requestEmail, privacyPolicy, getMe, getRegistrationReview, completeRegistrationReview, resumeRegistrationReview,
  registerStudent,
  registerCompany,
  login,
  refresh,
  logout,
  changeInitialPassword,
  verifyCurrentPassword,
  updatePassword,
  forgotPassword,
  verifyOtp,
  resetPassword,
} = require('../controllers/authController');

// verifyToken: inyectado como named export desde authMiddleware
const { verifyToken } = require('../middlewares/authMiddleware');

// ─── Rutas Públicas ────────────────────────────────────────────────────────────
router.post('/institutional-check', institutionalCheck);
router.get('/privacy-policy', privacyPolicy);
router.post('/email-verification/confirm', confirmEmail);
router.get('/registration-review', getRegistrationReview);
router.put('/registration-review', completeRegistrationReview);
router.post('/registration-review/resume', verifyToken, resumeRegistrationReview);
router.post('/email-verification/request', requestEmail);
router.get('/me', verifyToken, getMe);
router.get('/register/student/personal-information', require('../controllers/personalProfileController').registrationAvailability);
router.post('/register/student', registerStudent);
router.get('/register/company/sectors', require('../constants/companySectors').listCompanySectors);
router.post('/register/company', registerCompany);
router.post('/login', participantCifLoginLimit, login);
router.post('/refresh', refresh);
router.post('/logout', logout);
router.post('/forgot-password', forgotPassword);
router.post('/verify-otp', verifyOtp);
router.post('/reset-password', resetPassword);

// ─── Rutas Protegidas ─────────────────────────────────────────────────────────
// PATCH en lugar de POST: modifica parcialmente el recurso User
router.patch('/change-password', verifyToken, changeInitialPassword);
router.post('/verify-current-password', verifyToken, verifyCurrentPassword);
router.patch('/update-password', verifyToken, updatePassword);

module.exports = router;
