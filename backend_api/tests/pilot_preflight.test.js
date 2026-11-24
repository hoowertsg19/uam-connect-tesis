'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { evaluatePilotConfiguration } = require('../scripts/pilot-preflight.cjs');
test('preflight falla cerrado con faltantes y no revela valores', () => {
  const result = evaluatePilotConfiguration({ JWT_SECRET: 'do-not-show-private-key', SMTP_PASS: 'do-not-show-password' });
  assert.equal(result.configurationReady, false);
  assert.ok(!JSON.stringify(result).includes('do-not-show'));
});
test('configuración completa sólo acredita configuración; aprobación/OTP/CORS/IA inseguros fallan', () => {
  const env = { ...require('../scripts/test-privacy-env.cjs'), NODE_ENV: 'production', JWT_SECRET: 'a'.repeat(40), OTP_SECRET: 'b'.repeat(40), DATABASE_URL: 'postgresql://synthetic:synthetic@db.invalid/uam_test', CORS_ORIGIN: 'https://pilot.example.edu.ni', FRONTEND_URL: 'https://pilot.example.edu.ni', CV_STORAGE_DRIVER: 'supabase', SUPABASE_URL: 'https://storage.example.invalid', SUPABASE_SERVICE_ROLE_KEY: 'synthetic'.repeat(5), SUPABASE_CV_BUCKET: 'private-cvs', PDF_VALIDATION_MODE: 'qpdf', MAIL_MODE: 'smtp', MAIL_FROM: 'synthetic@example.invalid', SMTP_HOST: 'smtp.example.invalid', SMTP_USER: 'synthetic', SMTP_PASS: 'synthetic', SMTP_PORT: '587' };
  assert.equal(evaluatePilotConfiguration(env, { pdfValidatorAvailable: true }).configurationReady, true);
  for (const overrides of [{ PRIVACY_POLICY_APPROVED: 'false' }, { OTP_SECRET: env.JWT_SECRET }, { CORS_ORIGIN: '*' }, { FRONTEND_URL: 'http://localhost:3001' }, { AI_EXTERNAL_ENABLED: 'true' }]) assert.equal(evaluatePilotConfiguration({ ...env, ...overrides }, { pdfValidatorAvailable: true }).configurationReady, false);
  assert.equal(evaluatePilotConfiguration(env).configurationReady, false);
});
