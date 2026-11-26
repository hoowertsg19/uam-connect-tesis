'use strict';

const { createCipheriv, createDecipheriv, randomBytes } = require('node:crypto');
const { z } = require('zod');
const { countries, departments, maritalStatuses } = require('../data/personalProfileCatalog');

const entityName = 'StudentPersonalInformation';
const countryNames = new Map(countries.map(({ code, name }) => [code, name]));
const departmentByCode = new Map(departments.map(department => [department.code, department]));
const country = z.string().refine(code => countryNames.has(code));
const doc = z.string().trim().min(3).max(40).regex(/^[A-Za-z0-9][A-Za-z0-9. /-]*$/);
const disclosure = z.discriminatedUnion('state', [
  z.strictObject({ state: z.literal('DECLINED') }),
  z.strictObject({ state: z.literal('DECLARED'), value: z.string().trim().min(1).max(120).refine(value => !/[\p{Cc}]/u.test(value)) }),
]);
const valuesSchema = z.strictObject({
  identityNumber: doc.nullable(),
  passportNumber: doc.nullable(),
  originCountry: country.nullable(),
  nationality: country.nullable(),
  departmentCode: z.string().regex(/^\d{2}$/).nullable(),
  municipalityCode: z.string().regex(/^\d{4}$/).nullable(),
  maritalStatus: z.enum(maritalStatuses.map(({ code }) => code)).nullable(),
  ethnicity: disclosure.nullable(),
  disability: disclosure.nullable(),
});
const registrationDisclosures = valuesSchema.pick({ ethnicity: true, disability: true }).partial();
const editableKeys = Object.keys(valuesSchema.shape);
const empty = Object.freeze(Object.fromEntries(editableKeys.map(key => [key, null])));
const patchSchema = z.strictObject({
  revision: z.number().int().min(0).max(2147483646),
  changes: valuesSchema.partial().refine(value => Object.keys(value).length > 0),
});
const labels = {
  identityNumber: 'cédula', passportNumber: 'pasaporte', originCountry: 'país de procedencia',
  nationality: 'nacionalidad', departmentCode: 'departamento o región', municipalityCode: 'municipio',
  maritalStatus: 'estado civil', ethnicity: 'etnicidad', disability: 'discapacidad',
};

function configuration(env = process.env) {
  const secret = env.PRIVATE_PERSONAL_PROFILE_KEY;
  if (env.PRIVATE_PERSONAL_PROFILE_ENABLED !== 'true' || typeof secret !== 'string' ||
      !/^[A-Za-z0-9+/]{43}=$/.test(secret) || [env.JWT_SECRET, env.OTP_SECRET].includes(secret)) return null;
  const key = Buffer.from(secret, 'base64');
  if (key.length !== 32 || key.toString('base64') !== secret) return null;
  const purpose = (value) => value?.trim() || null;
  return { key, purposes: {
    ethnicity: purpose(env.PRIVATE_PERSONAL_PROFILE_ETHNICITY_PURPOSE),
    disability: purpose(env.PRIVATE_PERSONAL_PROFILE_DISABILITY_PURPOSE),
  } };
}

function failure(status, code, message, field) {
  return Object.assign(new Error(message), { status, code, field });
}

function invalid(field, message) {
  return failure(400, 'PERSONAL_PROFILE_INVALID', message || (labels[field]
    ? `Revisa el formato de ${labels[field]}.`
    : 'Revisa los campos de la solicitud de información personal.'), field);
}

function parsePatch(body) {
  const result = patchSchema.safeParse(body);
  if (result.success) return result.data;
  const [, field] = result.error.issues[0].path;
  throw invalid(editableKeys.includes(field) ? field : undefined);
}

function validateValues(values, changes, purposes) {
  const department = departmentByCode.get(values.departmentCode);
  if (values.departmentCode && (!department || values.originCountry !== 'NI')) {
    throw invalid('departmentCode', 'Selecciona un departamento de Nicaragua o retira el departamento guardado si cambias el país de procedencia.');
  }
  if (values.municipalityCode && !department?.municipalities.some(option => option.code === values.municipalityCode)) {
    throw invalid('municipalityCode', 'Selecciona un municipio del departamento o región indicados, o retira el municipio anterior.');
  }
  if (values.nationality && values.nationality !== 'NI') {
    if (!values.passportNumber) throw invalid('passportNumber', 'Indica tu pasaporte para la nacionalidad extranjera declarada.');
  } else if (values.passportNumber) {
    throw invalid('passportNumber', 'Retira el pasaporte guardado o indica una nacionalidad extranjera.');
  }
  for (const field of ['ethnicity', 'disability']) {
    if (changes[field]?.state === 'DECLARED' && !purposes[field]) {
      throw invalid(field, 'La declaración de este dato está deshabilitada hasta que exista una finalidad aprobada.');
    }
  }
}

const aad = (userId, revision) => Buffer.from(`uam:private-personal-profile:v1:${userId}:${revision}`);
function seal(values, key, userId, revision) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(aad(userId, revision));
  const payload = Buffer.concat([cipher.update(JSON.stringify(values), 'utf8'), cipher.final()]);
  return Buffer.concat([Buffer.from([1]), iv, cipher.getAuthTag(), payload]);
}

function read(row, key, userId) {
  if (!row) return { revision: 0, values: { ...empty } };
  const sealed = Buffer.from(row.payload);
  if (sealed[0] !== 1 || sealed.length <= 29) throw new Error('Invalid private profile envelope');
  const decipher = createDecipheriv('aes-256-gcm', key, sealed.subarray(1, 13), { authTagLength: 16 });
  decipher.setAAD(aad(userId, row.revision));
  decipher.setAuthTag(sealed.subarray(13, 29));
  const json = Buffer.concat([decipher.update(sealed.subarray(29)), decipher.final()]).toString('utf8');
  const parsed = valuesSchema.safeParse(JSON.parse(json));
  if (!parsed.success) throw new Error('Invalid private profile record');
  return { revision: row.revision, values: parsed.data };
}

const rowSelect = { revision: true, payload: true };
const notFound = () => failure(404, 'PERSONAL_PROFILE_NOT_FOUND', 'Perfil de participante no encontrado.');

async function ownProfile(db, config, userId) {
  const profile = await db.studentProfile.findUnique({
    where: { userId }, select: { personalInformation: { select: rowSelect } },
  });
  if (!profile) throw notFound();
  return { enabled: true, ...read(profile.personalInformation, config.key, userId),
    purposes: config.purposes, catalogs: { countries, departments, maritalStatuses } };
}

async function storageReady(db) {
  const [result] = await db.$queryRaw`
    WITH target AS (SELECT to_regclass('"StudentPersonalInformation"') AS oid)
    SELECT COALESCE(has_table_privilege(oid, 'SELECT') AND has_table_privilege(oid, 'INSERT'), false) AS ready FROM target
  `;
  return result.ready;
}

function audit(db, userId, subjectUserId, actionType) {
  return db.activityLog.create({ data: { userId, subjectUserId, actionType, entityName }, select: { id: true } });
}

async function createRegistrationDisclosures(tx, userId, input) {
  const selected = Object.entries(input ?? {}).filter(([, value]) => value != null);
  if (!selected.length) return undefined;
  const config = configuration();
  if (!config || !await storageReady(tx)) return 'DEFERRED';
  const accepted = selected.filter(([key, value]) => value.state === 'DECLINED' || config.purposes[key]);
  if (accepted.length) {
    const values = { ...empty, ...Object.fromEntries(accepted) };
    await tx.studentPersonalInformation.create({ data: {
      userId, revision: 1, payload: seal(values, config.key, userId, 1),
    }, select: { userId: true } });
    await audit(tx, userId, userId, 'UPDATE');
  }
  return accepted.length === selected.length ? 'SAVED' : 'DEFERRED';
}

async function updateOwnProfile(db, config, userId, body) {
  const { revision, changes } = parsePatch(body);
  return db.$transaction(async tx => {
    // Bloquear el perfil padre incluye el primer guardado, cuando aún no existe el registro privado.
    const [profile] = await tx.$queryRaw`SELECT "userId" FROM "StudentProfile" WHERE "userId" = ${userId} FOR UPDATE`;
    if (!profile) throw notFound();
    const previous = read(await tx.studentPersonalInformation.findUnique({ where: { userId }, select: rowSelect }), config.key, userId);
    if (previous.revision !== revision) {
      throw failure(409, 'PERSONAL_PROFILE_CONFLICT', 'Hay una versión más reciente. Revisa los datos actuales antes de volver a guardar.');
    }
    const values = { ...previous.values, ...changes };
    validateValues(values, changes, config.purposes);
    if (editableKeys.every(key => JSON.stringify(previous.values[key]) === JSON.stringify(values[key]))) return previous;
    const next = revision + 1;
    const data = { revision: next, payload: seal(values, config.key, userId, next) };
    await tx.studentPersonalInformation.upsert({ where: { userId }, create: { userId, ...data }, update: data });
    await audit(tx, userId, userId, 'UPDATE');
    return { revision: next, values };
  });
}

async function canAdminRead(db, userId) {
  const permittedIds = (process.env.PRIVATE_PERSONAL_PROFILE_ADMIN_READERS || '').split(',').map(id => id.trim());
  if (!permittedIds.includes(userId)) return false;
  return Boolean(await db.adminProfile.findFirst({ where: { userId, isActive: true, user: { role: 'ADMIN' } }, select: { id: true } }));
}

async function readAdminProfile(db, config, adminId, userId) {
  return db.$transaction(async tx => {
    if (!await canAdminRead(tx, adminId)) {
      throw failure(403, 'PERSONAL_PROFILE_PERMISSION_REQUIRED', 'Esta consulta requiere autorización institucional de información personal.');
    }
    const profile = await tx.studentProfile.findFirst({
      where: { userId, user: { role: { in: ['STUDENT', 'ALUMNI'] }, ...require('../config/academicPilot').participantWhere() } },
      select: { personalInformation: { select: rowSelect }, user: { select: { emailVerifiedAt: true } } },
    });
    if (!profile) throw notFound();
    const { values } = read(profile.personalInformation, config.key, userId);
    const department = departmentByCode.get(values.departmentCode);
    await audit(tx, adminId, userId, 'READ_PERSONAL_INFORMATION');
    return {
      originCountry: countryNames.get(values.originCountry) ?? null,
      nationality: countryNames.get(values.nationality) ?? null,
      department: department?.name ?? null,
      municipality: department?.municipalities.find(option => option.code === values.municipalityCode)?.name ?? null,
      ...(config.purposes.ethnicity ? { ethnicity: profile.user.emailVerifiedAt ? values.ethnicity : null } : {}),
      ...(config.purposes.disability ? { disability: profile.user.emailVerifiedAt ? values.disability : null } : {}),
    };
  });
}

module.exports = { configuration, storageReady, registrationDisclosures, createRegistrationDisclosures,
  ownProfile, updateOwnProfile, canAdminRead, readAdminProfile, invalid, failure };
