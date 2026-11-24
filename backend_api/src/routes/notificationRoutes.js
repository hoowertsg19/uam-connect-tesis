/**
 * src/routes/notificationRoutes.js
 * Notificaciones — Bolsa de Trabajo UAM
 *
 * Protegidas solo con `verifyToken` (cualquier rol autenticado puede recibir notificaciones).
 *
 * Rutas disponibles:
 *   GET   /api/notifications               → Mis notificaciones + unreadCount
 *   PATCH /api/notifications/read-all      → Marcar todas como leídas
 *   PATCH /api/notifications/:id/read      → Marcar una notificación como leída
 *   DELETE /api/notifications/clear-all    → Eliminar todas las notificaciones
 *   DELETE /api/notifications/:id          → Eliminar una notificación
 */

const express = require('express');
const router  = express.Router();

// ─── Middlewares ──────────────────────────────────────────────────────────────
const { verifyToken } = require('../middlewares/authMiddleware');

// ─── Controlador ──────────────────────────────────────────────────────────────
const {
  getMyNotifications,
  markAsRead,
  markAllAsRead,
  deleteNotification,
  clearAllNotifications,
} = require('../controllers/notificationController');

// ─── Guard global ─────────────────────────────────────────────────────────────
router.use(verifyToken);

// ─── Rutas ────────────────────────────────────────────────────────────────────
// IMPORTANTE: /read-all debe definirse ANTES de /:notificationId/read
// para evitar que Express interprete "read-all" como un notificationId.
const preferences = require('../services/participantNotificationPreferences').createParticipantNotificationPreferences(require('../config/prisma'));
const devices = require('../services/pushNotifications').createDeviceHandlers(require('../config/prisma'));
router.put('/devices/:installationId', devices.put);
router.delete('/devices/:installationId', devices.remove);
router.get('/preferences', preferences.get);
router.patch('/preferences', preferences.update);
router.get('/:notificationId', devices.getNotification);
router.get ('/',                          getMyNotifications);
router.patch('/read-all',                 markAllAsRead);
router.patch('/:notificationId/read',     markAsRead);
router.delete('/clear-all',               clearAllNotifications);
router.delete('/:notificationId',         deleteNotification);

module.exports = router;
