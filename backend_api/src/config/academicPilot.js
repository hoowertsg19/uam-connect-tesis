'use strict';

const { normalizeEmail, isValidEmail, isInstitutionalEmail } = require('../utils/emailValidation');

const roles = new Set(['STUDENT', 'ALUMNI', 'COMPANY']);
const participantEmail = /^demo-uam-[a-z0-9-]+@uamv\.edu\.ni$/;
const companyEmail = /^demo-uam-[a-z0-9-]+@example\.test$/;
// El RUC de ejemplo de VUCEN se reserva a la empresa ficticia de PA-01.
const pa01CompanyEmail = 'demo-uam-company-b@example.test';
const pa01ReservedRuc = 'J0000000000000';
const enabled = (env = process.env) => env.UAM_ACADEMIC_PILOT === 'true';
const pilotEmail = email => participantEmail.test(normalizeEmail(email)) || companyEmail.test(normalizeEmail(email));

function resolvePilotRecipient({ email, isDemoIdentity, rawRecipient, mailEnabled }) {
  if (mailEnabled === false) {
    return rawRecipient === undefined || rawRecipient === null ? { valid: true, recipient: null } : { valid: false };
  }
  if (!isDemoIdentity) {
    if (rawRecipient !== undefined && rawRecipient !== null && normalizeEmail(rawRecipient) !== email) {
      return { valid: false };
    }
    return { valid: true, recipient: email };
  }
  const recipient = rawRecipient === undefined ? email : normalizeEmail(rawRecipient);
  return isValidEmail(recipient) ? { valid: true, recipient } : { valid: false };
}

function identities(env = process.env) {
  try {
    const raw = env.UAM_PILOT_IDENTITIES || '';
    if (!raw || raw.length > 32768) return null;
    const rows = JSON.parse(raw);
    if (!Array.isArray(rows) || !rows.length || rows.length > 100) return null;
    const entries = new Map();
    const cifs = new Set();
    const nifs = new Set();
    const allowedKeys = new Set(['role', 'email', 'cif', 'nif', 'recipient', 'shared', 'mailEnabled']);
    for (const value of rows) {
      if (!value || Array.isArray(value) || typeof value !== 'object'
          || Object.keys(value).some(key => !allowedKeys.has(key))) return null;
      if (value.shared !== undefined && typeof value.shared !== 'boolean') return null;
      if (value.mailEnabled !== undefined && typeof value.mailEnabled !== 'boolean') return null;
      const { role, cif, nif } = value;
      const email = normalizeEmail(value.email);
      if (!roles.has(role) || entries.has(email)) return null;
      let resolved;
      if (role === 'COMPANY') {
        const allowedNif = typeof nif === 'string' && (
          /^DEMO-UAM-[A-Z0-9-]+$/.test(nif)
          || (/^[A-Z0-9]\d{13}$/.test(nif) && (nif !== pa01ReservedRuc || email === pa01CompanyEmail))
          || /^[A-Z]{3}\d{7}-[A-Z0-9]$/.test(nif)
        );
        if (!isValidEmail(email) || !allowedNif || nifs.has(nif) || cif !== undefined) return null;
        const isDemoCompany = companyEmail.test(email) || email.endsWith('.example.test') || email.endsWith('.invalid');
        resolved = resolvePilotRecipient({
          email, isDemoIdentity: isDemoCompany, rawRecipient: value.recipient, mailEnabled: value.mailEnabled,
        });
        if (!resolved.valid) return null;
        nifs.add(nif);
      } else {
        if (!isInstitutionalEmail(email) || typeof cif !== 'string' || !/^\d{8}$/.test(cif)
            || cifs.has(cif) || nif !== undefined) return null;
        const isDemoParticipant = participantEmail.test(email);
        resolved = resolvePilotRecipient({
          email, isDemoIdentity: isDemoParticipant, rawRecipient: value.recipient, mailEnabled: value.mailEnabled,
        });
        if (!resolved.valid) return null;
        cifs.add(cif);
      }
      entries.set(email, { role, email, cif, nif, recipient: resolved.recipient, shared: value.shared === true });
    }
    if (new Set(Array.from(entries.values(), value => value.recipient).filter(Boolean)).size > 20) return null;
    return entries;
  } catch {
    return null;
  }
}

function sharedReviewEmails(env = process.env) {
  const configured = String(env.UAM_SHARED_REVIEW_ACCOUNTS || '')
    .split(',')
    .map(normalizeEmail)
    .filter(isValidEmail);
  return new Set(configured);
}

function isSharedReviewAccount(user, env = process.env) {
  if (!user || typeof user.email !== 'string') return false;
  const email = normalizeEmail(user.email);
  if (!email) return false;
  if (sharedReviewEmails(env).has(email)) return true;
  if (!enabled(env)) return false;
  const entry = identities(env)?.get(email);
  return Boolean(entry && entry.role === user.role && entry.shared === true);
}

function isPilotAccount(user, env = process.env) {
  return Boolean(enabled(env) && user && identities(env)?.get(normalizeEmail(user.email))?.role === user.role);
}

function allowsAccount(user, env = process.env) {
  return !pilotEmail(user?.email) || isPilotAccount(user, env);
}

function matchesRegistration({ role, email, cif, nif }, env = process.env) {
  const entry = identities(env)?.get(normalizeEmail(email));
  return Boolean(entry && entry.role === role && entry.cif === cif && entry.nif === nif);
}

function allowsCifLookup(cif, env = process.env) {
  return !enabled(env) || isPilotCif(cif, env);
}

function isPilotCif(cif, env = process.env) {
  return enabled(env) && Array.from(identities(env)?.values() || []).some(entry => entry.cif === cif);
}

function recipientFor(email, env = process.env) {
  if (!enabled(env)) return email;
  if (typeof email !== 'string' || !isValidEmail(email)) return null;
  return identities(env)?.get(normalizeEmail(email))?.recipient || null;
}

function mayOperate(user, env = process.env) {
  return !enabled(env) || (user?.role === 'ADMIN' && Boolean(env.UAM_PILOT_OPERATOR_EMAIL)
    && normalizeEmail(user.email) === normalizeEmail(env.UAM_PILOT_OPERATOR_EMAIL));
}

function accountWhere(roles, env = process.env) {
  if (!enabled(env)) return {};
  return { OR: Array.from(identities(env)?.values() || []).filter(entry => roles.includes(entry.role))
    .map(({ email, role }) => ({ email, role })) };
}

const participantWhere = () => accountWhere(['STUDENT', 'ALUMNI']);
const companyWhere = () => accountWhere(['COMPANY']);

function applicationWhere() {
  return enabled() ? { user: participantWhere(), job: { companyProfile: { user: companyWhere() } } } : {};
}

async function assertApplicationScope(db, userId, companyProfileId, { requirePilot = false, env = process.env } = {}) {
  if (!enabled(env)) return;
  const [user, company] = await Promise.all([
    db.user.findUnique({ where: { id: userId }, select: { email: true, role: true } }),
    db.companyProfile.findUnique({ where: { id: companyProfileId }, select: { user: { select: { email: true, role: true } } } }),
  ]);
  const inPilot = isPilotAccount(user, env);
  const pilotCompany = isPilotAccount(company?.user, env);
  if (inPilot !== pilotCompany || (requirePilot && !inPilot)) {
    throw Object.assign(new Error('La operación está fuera del alcance del piloto académico.'), {
      statusCode: 403, code: 'PILOT_SCOPE_FORBIDDEN',
    });
  }
}

function mailCutover(env = process.env) {
  const value = env.UAM_PILOT_MAIL_CUTOVER || '';
  const time = Date.parse(value);
  return Number.isFinite(time) && new Date(time).toISOString() === value ? time : null;
}

function isLocalDemo(env = process.env) {
  if (env.UAM_LOCAL_ACADEMIC_DEMO !== 'true' || env.NODE_ENV !== 'test' || env.VERCEL || env.UAM_SERVERLESS === '1') return false;
  try {
    const db = new URL(env.DATABASE_URL);
    return db.protocol === 'postgresql:' && db.hostname === '127.0.0.1' &&
      db.port === '55461' && db.pathname === '/uam_campus_local' &&
      db.username === 'uam_campus_runtime' && Boolean(db.password) && !db.search && !db.hash &&
      env.CV_STORAGE_DRIVER === 'local' && env.IMAGE_STORAGE_PROVIDER === 'local' &&
      env.MAIL_MODE === 'local' && env.SMTP_HOST === '127.0.0.1' && env.SMTP_PORT === '1125';
  } catch {
    return false;
  }
}

function registrationReady(env = process.env) {
  return enabled(env) && env.UAM_PILOT_REGISTRATION_ENABLED === 'true'
    && (env.MAIL_MODE === 'smtp' || isLocalDemo(env)) && mailCutover(env) !== null && !!identities(env)?.size;
}

function assertRuntime(env = process.env) {
  let database;
  try { database = new URL(env.DATABASE_URL || ''); } catch { /* A pilot must provide the permitted destination. */ }
  if (database?.pathname === '/uam_academic_pilot') throw new Error('ACADEMIC_PILOT_TARGET_RETIRED');
  if (!enabled(env)) return;
  const loadedIdentities = identities(env);
  const operatorEmail = normalizeEmail(env.UAM_PILOT_OPERATOR_EMAIL);
  if (isLocalDemo(env) && loadedIdentities && isValidEmail(operatorEmail) &&
      !pilotEmail(operatorEmail) && !loadedIdentities.has(operatorEmail) && env.PRIVACY_POLICY_APPROVED === 'false') return;
  if (database?.pathname !== '/postgres'
      || database.username !== 'web01_runtime.yhpazjiaunwhtyvlhgcs'
      || database.hostname !== 'aws-1-us-west-2.pooler.supabase.com'
      || database.port !== '6543'
      || database.searchParams.getAll('sslmode').join() !== 'verify-full'
      || env.R2_ACCOUNT_ID !== '59abcc16821adc10117469dd29b208b5'
      || !loadedIdentities || !isValidEmail(operatorEmail) || pilotEmail(operatorEmail) || loadedIdentities.has(operatorEmail)
      || env.PRIVACY_POLICY_APPROVED?.trim().toLowerCase() !== 'false'
      || env.CV_STORAGE_DRIVER !== 'r2' || env.IMAGE_STORAGE_PROVIDER !== 'r2'
      || env.R2_DOCUMENT_BUCKET !== 'uam-connect-private'
      || env.R2_PRIVATE_BUCKET !== 'uam-connect-private'
      || env.R2_PUBLIC_BUCKET !== 'uam-connect-public') {
    throw new Error('ACADEMIC_PILOT_ISOLATION_REQUIRED');
  }
}

module.exports = { enabled, isPilotAccount, allowsAccount, matchesRegistration, allowsCifLookup, isPilotCif,
  recipientFor, mayOperate, participantWhere, companyWhere, applicationWhere, assertApplicationScope,
  mailCutover, isLocalDemo, registrationReady, assertRuntime, sharedReviewEmails, isSharedReviewAccount };
