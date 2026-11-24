"use strict";

const { createHash } = require('node:crypto');
const { rateLimit, ipKeyGenerator } = require('express-rate-limit');

const isCif = (value) => typeof value === 'string' && /^[0-9]{8}$/.test(value);
const cifLoginEnabled = () => process.env.PARTICIPANT_CIF_LOGIN === 'true';
const usesCif = (body) => Object.hasOwn(body ?? {}, 'cif');

const participantCifLoginLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  skip: (req) => !cifLoginEnabled() || !isCif(req.body?.cif) || Object.hasOwn(req.body, 'email'),
  keyGenerator: (req) => {
    const identifier = createHash('sha256').update(req.body.cif).digest('hex');
    return `${ipKeyGenerator(req.ip)}:${identifier}`;
  },
  message: {
    success: false,
    data: null,
    code: 'RATE_LIMITED',
    message: 'Demasiados intentos. Intenta de nuevo más tarde.',
  },
});

module.exports = { cifLoginEnabled, isCif, usesCif, participantCifLoginLimit };
