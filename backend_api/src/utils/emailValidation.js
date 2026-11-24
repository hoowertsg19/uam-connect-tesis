'use strict';

/**
 * Política centralizada de normalización y validación de correo electrónico.
 * Acepta cualquier dominio sintácticamente válido (Gmail, Outlook, Yahoo,
 * dominios corporativos, subdominios e institucionales) preservando alias `+`
 * y puntos en la parte local.
 */

const MAX_EMAIL_LENGTH = 254;
const INSTITUTIONAL_EMAIL_DOMAIN = 'uamv.edu.ni';
const EMAIL_INVALID_MESSAGE = 'Ingresa un correo electrónico válido al que tengas acceso.';
const INSTITUTIONAL_EMAIL_INVALID_MESSAGE = 'Debes utilizar tu correo institucional @uamv.edu.ni';

const LOCAL_PART_REGEX = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+$/;
const DOMAIN_LABEL_REGEX = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
const DOMAIN_TLD_REGEX = /^(?:[a-z]{2,63}|xn--[a-z0-9-]{2,59})$/;
const DISALLOWED_CHARS_REGEX = /[\s\u0000-\u001f\u007f<>]/;

/**
 * Normaliza un correo electrónico eliminando espacios externos y pasando a minúsculas.
 * Conserva intactos los sufijos `+alias` y los puntos de la parte local.
 *
 * @param {unknown} value
 * @returns {string}
 */
function normalizeEmail(value) {
  return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

/**
 * Valida la sintaxis práctica RFC 5321/5322 de un correo sin restringir proveedor o dominio.
 *
 * @param {unknown} value
 * @returns {boolean}
 */
function isValidEmail(value) {
  if (typeof value !== 'string') return false;
  const email = normalizeEmail(value);
  if (email.length < 3 || email.length > MAX_EMAIL_LENGTH) return false;
  if (DISALLOWED_CHARS_REGEX.test(email)) return false;

  const atIndex = email.indexOf('@');
  if (atIndex <= 0 || atIndex !== email.lastIndexOf('@')) return false;

  const local = email.slice(0, atIndex);
  const domain = email.slice(atIndex + 1);

  if (local.length < 1 || local.length > 64) return false;
  if (local.startsWith('.') || local.endsWith('.') || local.includes('..')) return false;
  if (!LOCAL_PART_REGEX.test(local)) return false;

  if (domain.length < 3 || domain.length > 253) return false;
  const labels = domain.split('.');
  if (labels.length < 2) return false;
  if (labels.some((label) => !DOMAIN_LABEL_REGEX.test(label))) return false;

  const tld = labels[labels.length - 1];
  return DOMAIN_TLD_REGEX.test(tld);
}

/**
 * Valida sintaxis y exige coincidencia exacta con el dominio institucional oficial (`uamv.edu.ni`).
 *
 * @param {unknown} value
 * @returns {boolean}
 */
function isInstitutionalEmail(value) {
  if (!isValidEmail(value)) return false;
  const email = normalizeEmail(value);
  const atIndex = email.indexOf('@');
  return atIndex > 0 && email.slice(atIndex + 1) === INSTITUTIONAL_EMAIL_DOMAIN;
}

module.exports = {
  MAX_EMAIL_LENGTH,
  INSTITUTIONAL_EMAIL_DOMAIN,
  EMAIL_INVALID_MESSAGE,
  INSTITUTIONAL_EMAIL_INVALID_MESSAGE,
  normalizeEmail,
  isValidEmail,
  isInstitutionalEmail,
};
