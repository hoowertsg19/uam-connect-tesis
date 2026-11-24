'use strict';
const defaults = { applicationUpdates: true, applicationEmail: true };
function createParticipantNotificationPreferences(db) {
  const handler = update => async (req, res) => {
    if (!['STUDENT', 'ALUMNI'].includes(req.user.role)) return res.status(403).json({ success: false, message: 'Estas preferencias corresponden al participante.' });
    const userId = req.user.userId || req.user.id;
    try {
      const user = await db.user.findUnique({ where: { id: userId }, select: { notificationPreferences: true } });
      if (!user) return res.status(404).json({ success: false, message: 'La cuenta ya no está disponible.' });
      let values = { ...defaults, ...(user.notificationPreferences || {}) };
      if (update) {
        const body = req.body || {};
        if (!Object.keys(body).length || Object.keys(body).some(key => !Object.hasOwn(defaults, key) || typeof body[key] !== 'boolean')) {
          return res.status(400).json({ success: false, message: 'Selecciona únicamente preferencias de aviso válidas.' });
        }
        // jsonb se actualiza por clave para no perder otro cambio concurrente.
        for (const [key, value] of Object.entries(body)) {
          await db.$executeRaw`UPDATE "User" SET "notificationPreferences" = "notificationPreferences" || ${JSON.stringify({ [key]: value })}::jsonb WHERE id = ${userId}`;
        }
        const saved = await db.user.findUnique({ where: { id: userId }, select: { notificationPreferences: true } });
        values = { ...defaults, ...saved.notificationPreferences };
      }
      return res.json({ success: true, data: values, message: update ? 'Se aplicaron tus preferencias para los próximos avisos.' : 'Preferencias de avisos.' });
    } catch (error) {
      console.error('[notification preferences]', error.code || error.name);
      return res.status(503).json({ success: false, message: 'No pudimos consultar tus preferencias. Vuelve a intentarlo.' });
    }
  };
  return { get: handler(false), update: handler(true) };
}
module.exports = { createParticipantNotificationPreferences };
