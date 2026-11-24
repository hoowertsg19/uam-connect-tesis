'use strict';
const { spawnSync } = require('node:child_process');
const { getPrivacyPolicy } = require('../src/services/privacyPolicy');

function httpsOrigin(value) {
  try { const url = new URL(value); return url.protocol === 'https:' && url.origin === value && !url.username && !url.password && !/\.(?:invalid|test)$/.test(url.hostname) && !['localhost','127.0.0.1','[::1]'].includes(url.hostname); } catch { return false; }
}
function evaluatePilotConfiguration(env, { pdfValidatorAvailable = false, profile = 'pilot' } = {}) {
  const staging = profile === 'staging';
  const stagingPort = env.STAGING_HTTPS_PORT ?? '8443';
  const originAllowed = staging
    ? value => ['8443', '18443'].includes(stagingPort) && value === `https://localhost:${stagingPort}`
    : httpsOrigin;
  const checks = [];
  const add = (code, ok) => checks.push({ code, ok: Boolean(ok) });
  const strong = value => typeof value === 'string' && value.length >= 32 && !/^(?:change|replace|example|test|tu[_ -])/i.test(value);
  add('PROFILE_RECOGNIZED', ['pilot', 'staging'].includes(profile));
  add('PRODUCTION_MODE', env.NODE_ENV === 'production');
  add('JWT_SECRET', strong(env.JWT_SECRET));
  add('OTP_SECRET_INDEPENDENT', strong(env.OTP_SECRET) && env.OTP_SECRET !== env.JWT_SECRET);
  let database = false;
  try { const url = new URL(env.DATABASE_URL); database = ['postgresql:', 'postgres:'].includes(url.protocol) && Boolean(url.hostname && url.username && url.password); } catch { /* cerrado */ }
  add('POSTGRES_CONFIGURATION', database);
  const origins = String(env.CORS_ORIGIN || '').split(',').map(value => value.trim());
  add('CORS_HTTPS_EXPLICIT', origins.length > 0 && origins.every(originAllowed));
  add('PUBLIC_FRONTEND_HTTPS', originAllowed(env.FRONTEND_URL) && origins.includes(env.FRONTEND_URL));
  add('PRIVACY_READY', getPrivacyPolicy(env).registrationAvailable);
  add('EXTERNAL_AI_DISABLED_FOR_PILOT', String(env.AI_EXTERNAL_ENABLED).toLowerCase() !== 'true');
  let supabase = false;
  try { const url = new URL(env.SUPABASE_URL); supabase = url.protocol === 'https:' && !url.username && !url.password && !url.search && !url.hash; } catch { /* cerrado */ }
  add('PRIVATE_CV_CONFIGURATION', staging ? env.CV_STORAGE_DRIVER === 'local' && env.CV_LOCAL_DIR === '/data/cvs' && env.INSTITUTIONAL_ROSTER_DIR === '/data/rosters' : env.CV_STORAGE_DRIVER === 'supabase' && supabase && String(env.SUPABASE_SERVICE_ROLE_KEY || '').length >= 20 && /^[a-zA-Z0-9_-]+$/.test(env.SUPABASE_CV_BUCKET || ''));
  add('PDF_VALIDATOR', env.PDF_VALIDATION_MODE === 'qpdf' && pdfValidatorAvailable);
  add('SMTP_CONFIGURATION', staging ? env.MAIL_MODE === 'local' && env.SMTP_HOST === 'mailpit' && String(env.SMTP_PORT) === '1025' : env.MAIL_MODE === 'smtp' && Boolean(env.SMTP_HOST && env.SMTP_USER && env.SMTP_PASS && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(env.MAIL_FROM || '')) && [465,587].includes(Number(env.SMTP_PORT || 587)));
  if (staging) {
    let privateDatabase = false;
    try { const url = new URL(env.DATABASE_URL); privateDatabase = url.hostname === 'db' && url.port === '5432' && url.pathname === '/uam_staging' && url.username === 'uam_runtime' && !url.search; } catch { /* cerrado */ }
    add('SYNTHETIC_LOCAL_SCOPE', env.STAGING_SYNTHETIC_ONLY === 'true' && privateDatabase);
    add('EXTERNAL_CHANNELS_DISABLED', env.PUSH_ENABLED === 'false' && env.AI_MATCH_ENABLED === 'false' && env.AI_EXTERNAL_ENABLED === 'false');
    add('NO_PROVIDER_CREDENTIALS', !['SUPABASE_SERVICE_ROLE_KEY','SMTP_PASS','GOOGLE_APPLICATION_CREDENTIALS','CLOUDINARY_API_SECRET','GEMINI_API_KEY'].some(key => env[key]));
  }
  return { profile, configurationReady: checks.every(check => check.ok), checks, externalAcceptanceRequired: ['HTTPS/DNS y certificado', 'Permisos reales de base y bucket privado', 'SMTP y entrega autorizada', 'Heartbeat worker', 'Respaldo/restauración', 'Firma y dispositivos'] };
}
if (require.main === module) {
  // No carga .env ni envía datos: ejecutar con configuración suministrada por el operador.
  const pdf = spawnSync('qpdf', ['--version'], { stdio: 'ignore' });
  const result = evaluatePilotConfiguration(process.env, { pdfValidatorAvailable: pdf.status === 0, profile: process.argv.includes('--staging') ? 'staging' : 'pilot' });
  console.log(JSON.stringify(result, null, 2));
  process.exitCode = result.configurationReady ? 0 : 2;
}
module.exports = { evaluatePilotConfiguration };
