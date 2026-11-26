'use strict';

const pilot = require('../config/academicPilot');

// Única fuente del aviso publicado. No sustituye la aprobación institucional.
function getPrivacyPolicy(env = process.env) {
  const text = key => String(env[key] || '').trim();
  const version = text('PRIVACY_POLICY_VERSION');
  const responsible = text('PRIVACY_RESPONSIBLE');
  const contact = text('PRIVACY_CONTACT_EMAIL');
  const purpose = text('PRIVACY_PURPOSE');
  const content = text('PRIVACY_NOTICE_TEXT');
  const days = text('PRIVACY_RETENTION_DAYS');
  const retentionDays = /^\d+$/.test(days) ? Number(days) : 0;
  let url = null;
  try {
    const base = new URL(text('FRONTEND_URL'));
    if (!base.username && !base.password && (base.protocol === 'https:' || (env.NODE_ENV !== 'production' && base.protocol === 'http:'))) url = new URL('/privacidad', base).href;
  } catch { /* Sin URL pública válida el registro permanece cerrado. */ }
  const academic = pilot.enabled(env);
  const ready = (academic ? pilot.registrationReady(env) : text('PRIVACY_POLICY_APPROVED') === 'true')
    && (!academic || (version.startsWith('academic-pilot-') && /piloto acad[eé]mico/i.test(content)))
    && /^[a-zA-Z0-9._-]{1,80}$/.test(version)
    && responsible.length > 0 && responsible.length <= 500
    && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact)
    && purpose.length > 0 && purpose.length <= 2000
    && content.length >= 100 && content.length <= 30000
    && Number.isSafeInteger(retentionDays) && retentionDays > 0 && retentionDays <= 36500 && Boolean(url);
  return {
    status: ready ? (academic ? 'academic-pilot' : 'approved') : 'pending', registrationAvailable: ready,
    version: ready ? version : null, url,
    responsible: ready ? responsible : '', contact: ready ? contact : '',
    purpose: ready ? purpose : 'Piloto de UAM Connect: configuración institucional pendiente.',
    retention: ready && academic ? 'Conservación prevista para la demostración: ' + retentionDays + ' días.' : ready ? `Plazo aprobado de conservación: ${retentionDays} días. Consulta el aviso completo.` : 'El registro está cerrado mientras se aprueba y configura el aviso para datos reales.',
    retentionDays: ready ? retentionDays : null,
    content: ready ? content : 'El aviso institucional todavía no está disponible. No se permite registrar usuarios hasta completar y aprobar su configuración.',
  };
}

function assertCurrentConsent(payload, env = process.env) {
  const policy = getPrivacyPolicy(env);
  if (!policy.registrationAvailable) throw Object.assign(new Error('El registro está temporalmente cerrado: el aviso de privacidad requiere configuración y aprobación institucional.'), { statusCode: 503, code: 'PRIVACY_NOT_READY' });
  if (payload.consentAccepted !== true) throw Object.assign(new Error('Lee y acepta expresamente el aviso vigente.'), { statusCode: 400, code: 'CONSENT_REQUIRED' });
  if (payload.consentVersion !== policy.version) throw Object.assign(new Error('El aviso de privacidad cambió. Consulta la versión vigente y vuelve a aceptarla.'), { statusCode: 409, code: 'CONSENT_OUTDATED' });
}

module.exports = { getPrivacyPolicy, assertCurrentConsent };
