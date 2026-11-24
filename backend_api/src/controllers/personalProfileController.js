'use strict';

const prisma = require('../config/prisma');
const personal = require('../services/personalProfile');
const { logFailure } = require('../utils/logFailure');

function action(name, handler, disabledData) {
  return async (req, res) => {
    res.set('Cache-Control', 'private, no-store');
    try {
      if (Object.keys(req.query).length) throw personal.invalid();
      const configured = personal.configuration();
      const config = configured && await personal.storageReady(prisma) ? configured : null;
      if (!config && disabledData) return res.json({ success: true, data: disabledData });
      if (!config) throw personal.failure(404, 'PERSONAL_PROFILE_DISABLED', 'La información personal privada está desactivada.');
      const data = await handler(req, config);
      return res.json({ success: true, data });
    } catch (error) {
      const known = Number.isInteger(error.status) && typeof error.code === 'string' && error.code.startsWith('PERSONAL_PROFILE_');
      if (!known) logFailure(`[personalProfile] ${name}`, error);
      return res.status(known ? error.status : 500).json({
        success: false, data: null, code: known ? error.code : 'PERSONAL_PROFILE_UNAVAILABLE',
        message: known ? error.message : 'No se pudo completar la consulta de información personal.',
        ...(known && error.field ? { field: error.field } : {}),
      });
    }
  };
}

const getOwn = action('getOwn', (req, config) => personal.ownProfile(prisma, config, req.user.userId), { enabled: false });
const patchOwn = action('patchOwn', (req, config) => personal.updateOwnProfile(prisma, config, req.user.userId, req.body));
const registrationAvailability = action('registrationAvailability', (_req, config) => ({ enabled: true, purposes: config.purposes }), { enabled: false });
const adminAvailability = action('adminAvailability', async req => ({ enabled: await personal.canAdminRead(prisma, req.user.userId) }), { enabled: false });
const getAdmin = action('getAdmin', (req, config) => {
  const { id } = req.params;
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(id)) throw personal.invalid();
  return personal.readAdminProfile(prisma, config, req.user.userId, id);
});

module.exports = { getOwn, patchOwn, registrationAvailability, adminAvailability, getAdmin };
