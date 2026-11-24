/**
 * src/controllers/notificationController.js
 * Notificaciones — Bolsa de Trabajo UAM
 *
 * Funciones disponibles para cualquier usuario autenticado:
 *  A) getMyNotifications → Lista de notificaciones del usuario (sin marcarlas leídas)
 *  B) markAsRead         → Marcar una notificación específica como leída
 *  C) markAllAsRead      → Marcar TODAS las notificaciones del usuario como leídas
 *  D) deleteNotification  → Eliminar una notificación específica
 *  E) clearAllNotifications → Eliminar TODAS las notificaciones del usuario
 */

const prisma = require('../config/prisma');

// ─── Helper: Respuesta estandarizada ─────────────────────────────────────────
const response = (res, statusCode, success, data, message) =>
  res.status(statusCode).json({ success, data, message });

// ═════════════════════════════════════════════════════════════════════════════
// A) getMyNotifications
// ═════════════════════════════════════════════════════════════════════════════
/**
 * GET /api/notifications
 * Retorna las notificaciones del usuario autenticado ordenadas por fecha descendente.
 * Incluye el conteo de no leídas para que el frontend muestre la burbuja de alertas.
 */
const getMyNotifications = async (req, res) => {
  try {
    const userId = req.user.userId;

    const [notifications, unreadCount] = await Promise.all([
      prisma.notification.findMany({
        where: { userId, channel: 'IN_APP' },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.notification.count({
        where: { userId, channel: 'IN_APP', isRead: false },
      }),
    ]);

    return response(res, 200, true, {
      notifications,
      unreadCount,
    }, `Tienes ${unreadCount} notificación(es) sin leer.`);
  } catch (error) {
    console.error('[notificationController] getMyNotifications:', error);
    return response(res, 500, false, null, 'Error interno al obtener notificaciones.');
  }
};

// ═════════════════════════════════════════════════════════════════════════════
// B) markAsRead
// ═════════════════════════════════════════════════════════════════════════════
/**
 * PATCH /api/notifications/:notificationId/read
 * Marca una notificación específica como leída.
 * Verifica que la notificación pertenezca al usuario autenticado.
 */
const markAsRead = async (req, res) => {
  try {
    const { notificationId } = req.params;
    const userId = req.user.userId;

    const notification = await prisma.notification.findUnique({
      where: { id: notificationId },
    });

    if (!notification || notification.channel !== 'IN_APP') {
      return response(res, 404, false, null, 'Notificación no encontrada.');
    }

    // Verificar propiedad — un usuario no puede marcar notificaciones ajenas
    if (notification.userId !== userId) {
      return response(res, 403, false, null,
        'No tienes permisos para modificar esta notificación.');
    }

    if (notification.isRead) {
      return response(res, 200, true, { id: notification.id, isRead: true },
        'La notificación ya estaba marcada como leída.');
    }

    const updated = await prisma.notification.update({
      where: { id: notificationId },
      data: { isRead: true },
    });

    return response(res, 200, true,
      { id: updated.id, isRead: updated.isRead },
      'Notificación marcada como leída.',
    );
  } catch (error) {
    console.error('[notificationController] markAsRead:', error);
    return response(res, 500, false, null, 'Error interno al actualizar la notificación.');
  }
};

// ═════════════════════════════════════════════════════════════════════════════
// C) markAllAsRead  (bonus — útil para el botón "Marcar todo como leído")
// ═════════════════════════════════════════════════════════════════════════════
/**
 * PATCH /api/notifications/read-all
 * Marca todas las notificaciones no leídas del usuario como leídas.
 */
const markAllAsRead = async (req, res) => {
  try {
    const userId = req.user.userId;

    const { count } = await prisma.notification.updateMany({
      where: { userId, channel: 'IN_APP', isRead: false },
      data: { isRead: true },
    });

    return response(res, 200, true,
      { updatedCount: count },
      `${count} notificación(es) marcada(s) como leídas.`,
    );
  } catch (error) {
    console.error('[notificationController] markAllAsRead:', error);
    return response(res, 500, false, null, 'Error interno al actualizar notificaciones.');
  }
};

// ═════════════════════════════════════════════════════════════════════════════
// D) deleteNotification
// ═════════════════════════════════════════════════════════════════════════════
/**
 * DELETE /api/notifications/:notificationId
 * Elimina una notificación específica del usuario autenticado.
 */
const deleteNotification = async (req, res) => {
  try {
    const { notificationId } = req.params;
    const userId = req.user.userId;

    const notification = await prisma.notification.findUnique({
      where: { id: notificationId },
    });

    if (!notification || notification.channel !== 'IN_APP') {
      return response(res, 404, false, null, 'Notificación no encontrada.');
    }

    if (notification.userId !== userId) {
      return response(
        res,
        403,
        false,
        null,
        'No tienes permisos para eliminar esta notificación.',
      );
    }

    await prisma.notification.delete({ where: { id: notificationId } });

    return response(
      res,
      200,
      true,
      { deletedId: notificationId },
      'Notificación eliminada.',
    );
  } catch (error) {
    console.error('[notificationController] deleteNotification:', error);
    return response(res, 500, false, null, 'Error interno al eliminar la notificación.');
  }
};

// ═════════════════════════════════════════════════════════════════════════════
// E) clearAllNotifications
// ═════════════════════════════════════════════════════════════════════════════
/**
 * DELETE /api/notifications/clear-all
 * Elimina TODAS las notificaciones del usuario autenticado.
 */
const clearAllNotifications = async (req, res) => {
  try {
    const userId = req.user.userId;

    const { count } = await prisma.notification.deleteMany({
      where: { userId, channel: 'IN_APP' },
    });

    return response(
      res,
      200,
      true,
      { deletedCount: count },
      `${count} notificación(es) eliminada(s).`,
    );
  } catch (error) {
    console.error('[notificationController] clearAllNotifications:', error);
    return response(res, 500, false, null, 'Error interno al limpiar notificaciones.');
  }
};

// ─── Exports ──────────────────────────────────────────────────────────────────
module.exports = {
  getMyNotifications,
  markAsRead,
  markAllAsRead,
  deleteNotification,
  clearAllNotifications,
  // Alias para compatibilidad con código existente que importa getNotifications
  getNotifications: getMyNotifications,
};
