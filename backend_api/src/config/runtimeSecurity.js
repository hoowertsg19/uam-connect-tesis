'use strict';

function isConfiguredSecret(value, env) {
  return typeof value === 'string' && value.trim().length >= 32 &&
    (env.NODE_ENV === 'test' || !/^(?:change|replace|example|test|tu[_ -])/i.test(value.trim()));
}

function readOtpSecret(env = process.env) {
  const secret = env.OTP_SECRET;
  if (!isConfiguredSecret(secret, env) || secret.trim() === env.JWT_SECRET?.trim()) return undefined;
  return secret;
}

// En local se puede iniciar sin OTP, pero los flujos que lo usan quedan bloqueados.
function validateRuntimeSecurity(env = process.env, { requireJwt = true } = {}) {
  if (env.NODE_ENV === 'test') return;
  if (requireJwt && !isConfiguredSecret(env.JWT_SECRET, env)) {
    throw new Error('JWT_SECRET_CONFIGURATION_REQUIRED');
  }
  const otpConfigured = Boolean(env.OTP_SECRET?.trim());
  if (otpConfigured && env.OTP_SECRET.trim() === env.JWT_SECRET?.trim()) {
    throw new Error('OTP_SECRET_MUST_BE_INDEPENDENT');
  }
  if ((env.NODE_ENV === 'production' || otpConfigured) && !readOtpSecret(env)) {
    throw new Error('OTP_SECRET_CONFIGURATION_REQUIRED');
  }
}

module.exports = { readOtpSecret, validateRuntimeSecurity };
