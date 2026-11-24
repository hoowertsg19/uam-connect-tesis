"use strict";
const { rateLimit } = require('express-rate-limit');
const { rateStore } = require('./postgresRateStore');
const budgets = Object.freeze({ read: [60000, 240], write: [60000, 90], upload: [900000, 20], expensive: [60000, 12] });
function category(req) {
  const route = String(req.originalUrl || req.url).split('?')[0].replace(/\/+$/, '');
  if (req.method !== 'GET' && (String(req.headers['content-type'] || '').startsWith('multipart/form-data') || /\/(?:cv|picture|gallery|institutional-records\/import|files\/stage)$/.test(route))) return 'upload';
  if (/\/(?:export|assistant|enhance-description|extract-requirements|format-description|quality-review)$/.test(route)) return 'expensive';
  return ['GET', 'HEAD'].includes(req.method) ? 'read' : 'write';
}
function createOperationLimits(limits = budgets, ipMaximum = 1200) {
  const options = { standardHeaders: 'draft-8', legacyHeaders: false, message: { success: false, code: 'RATE_LIMITED', message: 'Has realizado varias solicitudes. Espera e inténtalo nuevamente.' } };
  const ipLimit = rateLimit({ ...options, windowMs: 60000, limit: ipMaximum,
    ...rateStore('ip'), skip: req => req.method === 'OPTIONS' || ['/api/health', '/api/ready'].includes(String(req.originalUrl).split('?')[0]) });
  const perUser = Object.fromEntries(Object.entries(limits).map(([kind, [windowMs, limit]]) => [kind, rateLimit({ ...options, ...rateStore(kind), windowMs, limit, keyGenerator: req => req.user.userId || req.user.id })]));
  return { ipLimit, authenticatedLimit(req, res, next) { return perUser[category(req)](req, res, next); } };
}
module.exports = { ...createOperationLimits(), createOperationLimits, category, budgets };
