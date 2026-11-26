'use strict';

const { z } = require('zod');
const { academicLevel, contactPhone, phoneExtension, recruiterJobTitle } = require('../constants/companyContact');
const { isSectorInput, companySectorLabel, sectorKey } = require('../constants/companySectors');

const editableLabels = Object.freeze({
  phone: 'Teléfono personal del reclutador',
  recruiterAcademicLevel: 'Nivel académico',
  recruiterJobTitle: 'Cargo del reclutador',
  corporatePhone: 'Teléfono corporativo',
  phoneExtension: 'Extensión',
  sector: 'Sector',
  location: 'Ubicación',
  officeAddress: 'Dirección de oficinas',
  description: 'Descripción',
  website: 'Sitio web',
});
const editableFields = Object.freeze(Object.keys(editableLabels));
const criticalIdentityFields = Object.freeze(['companyName', 'nif', 'contactName']);
const protectedFields = Object.freeze([
  'id', 'userId', 'user', 'companyId', 'companyProfileId', 'ownerId', 'accountId',
  ...criticalIdentityFields, 'ruc', 'email', 'role', 'roles', 'permissions',
  'approvalStatus', 'rejectionReason', 'status', 'profileRevision', 'revision',
  'operationStatus', 'operationRevision', 'lastSuspendedAt', 'canOperate',
  'profilePictureUrl', 'notifyNewApplicants', 'notifyJobApproval', 'jobs', 'decisions',
]);
const allowed = new Set(editableFields);
const protectedNames = new Set(protectedFields);
const normalized = (value) => value.normalize('NFC').trim();
const markup = /<\s*\/?\s*[a-z!?][^>]*>/iu;
const safeText = (value) => !/[\p{Cc}\p{Cf}]/u.test(value) && !markup.test(value);
const unsafe = (message) => z.string().transform(normalized).refine(safeText, message);
const requiredText = (max) => unsafe('Introduce texto sin etiquetas ni caracteres de control.')
  .pipe(z.string().min(2, 'Ingresa al menos 2 caracteres.').max(max, `Máximo ${max} caracteres.`));
const description = z.string().transform((value) => normalized(value.replace(/\r\n?/g, '\n')))
  .pipe(z.string().max(1000, 'Máximo 1000 caracteres.'))
  .refine((value) => safeText(value.replaceAll('\n', '').replaceAll('\t', '')), 'Utiliza texto plano, sin etiquetas.')
  .transform((value) => value || null);
const website = z.string().transform(normalized).pipe(z.string().max(2048, 'Máximo 2048 caracteres.'))
  .refine((value) => {
    if (!value) return true;
    if (!/^https?:\/\//i.test(value) || /[\s\p{Cc}\p{Cf}<>\\]/u.test(value)) return false;
    try {
      const url = new URL(value);
      return Boolean(url.hostname && !url.username && !url.password);
    } catch { return false; }
  }, 'Ingresa una URL completa http o https, sin credenciales.')
  .transform((value) => value || null);

const schema = z.strictObject({
  phone: contactPhone('Teléfono personal del reclutador').optional(),
  recruiterAcademicLevel: academicLevel.optional(),
  recruiterJobTitle: recruiterJobTitle.optional(),
  corporatePhone: contactPhone('Teléfono corporativo').optional(),
  phoneExtension: phoneExtension.optional(),
  sector: unsafe('Introduce una etiqueta de sector válida.').optional(),
  location: requiredText(200).optional(), officeAddress: requiredText(250).optional(),
  description: description.nullable().optional(), website: website.nullable().optional(),
});

function invalid(fields, message) {
  return { status: 400, code: 'COMPANY_PROFILE_INVALID', fields, message };
}

function parseProfilePatch(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { error: invalid([], 'Envía un objeto con los campos del perfil que deseas actualizar.') };
  }
  const keys = Object.keys(body);
  const blocked = keys.filter((key) => protectedNames.has(key)).sort();
  const unknownFieldCount = keys.filter((key) => !allowed.has(key) && !protectedNames.has(key)).length;
  if (blocked.length) {
    return { error: { status: 403, code: 'COMPANY_PROFILE_PROTECTED_FIELDS', fields: blocked, unknownFieldCount,
      message: `Los datos protegidos requieren revisión administrativa (${blocked.join(', ')}).` } };
  }
  if (unknownFieldCount) return { error: invalid([], 'La petición contiene campos ajenos a la edición del perfil.') };
  if (!keys.length) return { error: invalid([], 'Envía al menos un campo editable.') };
  const result = schema.safeParse(body);
  if (result.success) return { changes: result.data };
  const fields = result.error.issues.map((issue) => String(issue.path[0]));
  const message = result.error.issues.map((issue) => `${editableLabels[issue.path[0]]}: ${issue.message}`).join(' ');
  return { error: invalid(fields, message) };
}

function profileChanges(current, input) {
  const changes = { ...input };
  if (changes.phoneExtension && !(changes.corporatePhone ?? current.corporatePhone)) {
    return { error: invalid(['phoneExtension', 'corporatePhone'], 'Agrega el teléfono corporativo antes de registrar la extensión.') };
  }
  if (changes.sector !== undefined) {
    if (changes.sector === current.sector) {
      delete changes.sector; // Conserva el valor histórico literal.
    } else {
      if (!isSectorInput(changes.sector, 2)) {
        return { error: invalid(['sector'], 'Sector: selecciona un sector económico válido.') };
      }
      changes.sector = sectorKey(changes.sector) === sectorKey(current.sector)
        ? current.sector : companySectorLabel(changes.sector);
    }
  }
  for (const field of editableFields) {
    if (changes[field] === current[field]) delete changes[field];
  }
  return { changes };
}

function profileRevision(header) {
  if (typeof header !== 'string' || !/^(?:0|[1-9]\d{0,9})$/.test(header)) return null;
  const revision = Number(header);
  return revision <= 2147483647 ? revision : null;
}

function recordProfileAudit(db, { userId, companyProfileId, action, fields, revision, unknownFieldCount, requestId }) {
  return db.activityLog.create({ data: {
    userId, entityName: 'CompanyProfile', actionType: action,
    details: JSON.stringify({ companyProfileId, fields, revision, unknownFieldCount, requestId }),
  } });
}

module.exports = { editableFields, protectedFields, criticalIdentityFields, requiredText, parseProfilePatch, profileChanges, profileRevision, recordProfileAudit };
