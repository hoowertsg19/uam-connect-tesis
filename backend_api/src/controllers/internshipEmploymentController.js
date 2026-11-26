'use strict';

const { z } = require('zod');
const prisma = require('../config/prisma');
const employment = require('../services/internshipEmployment');
const { logFailure } = require('../utils/logFailure');

function endpoint(action) {
  return async (req, res) => {
    if (!employment.enabled() || !require('../services/internshipService').enabledFor(req.user)) {
      return res.status(404).json({ success: false, code: 'EMPLOYMENT_DISABLED', message: 'La gestión laboral está desactivada.' });
    }
    try {
      return res.json({ success: true, data: await action(req) });
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ success: false, code: 'INVALID_EMPLOYMENT_INPUT',
          message: 'Revisa el estado, la fecha y los campos solicitados.' });
      }
      const status = error.statusCode ?? 500;
      if (status >= 500) logFailure('[internshipEmployment]', error);
      return res.status(status).json({ success: false, code: status < 500 ? error.code : 'EMPLOYMENT_UNAVAILABLE',
        message: status < 500 ? error.message : 'No se pudo completar la operación. Intenta nuevamente.' });
    }
  };
}

const companyList = endpoint(req => employment.listCompany(prisma, req.user.userId, req.query));
const companyDetail = endpoint(req => employment.detail(prisma, req.params.applicationId, req.user.userId));
const companyRecord = endpoint(req => employment.record(prisma, req.params.applicationId, req.user, req.body));
const adminDetail = endpoint(req => employment.detail(prisma, req.params.applicationId));
const adminCorrect = endpoint(req => employment.record(prisma, req.params.applicationId, req.user, req.body, true));

module.exports = { companyList, companyDetail, companyRecord, adminDetail, adminCorrect };
