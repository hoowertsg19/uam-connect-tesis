'use strict';
const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const { documentStore } = require('./r2Documents');
const { prepareInstitutionalRoster, InstitutionalRosterError } = require('./institutionalRosterService');
const { academicGradesEnabled, configuredGradeScales, inApprovedScale, verifiedGrade } = require('./academicGradePolicy');
const pilot = require('../config/academicPilot');
const ACTIVE_KEY = 'institutional_roster_active';
const PILOT_KEY = 'institutional_roster_academic_pilot';
const PILOT_BATCH_PREFIX = 'academic-pilot:';
const fail = (message, statusCode = 503, code = 'INSTITUTIONAL_SOURCE_UNAVAILABLE') => Object.assign(new Error(message), { statusCode, code });

async function persistEnrollmentHistory(tx, { records, enrollments }, rosterVersionId, actorUserId, academicPilot) {
  if (!enrollments.length) return;
  const codedCifs = new Set(enrollments.map(({ cif }) => cif));
  const identities = records.filter(({ cif }) => codedCifs.has(cif)).map((record) => ({
    cif: record.cif,
    academicStatus: record.academicStatus,
    institutionalEmail: record.institutionalEmail,
    active: record.active,
    sourceBatch: academicPilot ? PILOT_BATCH_PREFIX + record.sourceBatch : record.sourceBatch,
    importedByUserId: actorUserId,
  }));
  if (academicPilot) {
    const existing = await tx.institutionalRecord.findMany({
      where: { cif: { in: [...codedCifs] } },
      select: { cif: true, institutionalEmail: true, sourceBatch: true },
    });
    const incoming = new Map(identities.map(row => [row.cif, row.institutionalEmail]));
    if (existing.some(row => !row.sourceBatch.startsWith(PILOT_BATCH_PREFIX)
      || row.institutionalEmail?.toLowerCase() !== incoming.get(row.cif)?.toLowerCase())) {
      throw fail('El CIF ya pertenece a una fuente distinta del piloto.', 409, 'PILOT_IDENTITY_CONFLICT');
    }
  }
  // Las filas heredadas conservan sus valores y su ID, incluido el vínculo de ActivityLog.
  await tx.institutionalRecord.createMany({ data: identities, skipDuplicates: true });
  const identityRows = await tx.institutionalRecord.findMany({
    where: { cif: { in: [...codedCifs] } }, select: { cif: true, id: true, institutionalEmail: true },
  });
  const identityByCif = new Map(identityRows.map((identity) => [identity.cif, identity]));
  const incomingEmails = new Map(identities.map(({ cif, institutionalEmail }) => [cif, institutionalEmail]));
  const rejected = [];
  for (const { cif, sourceRow } of enrollments) {
    const existing = identityByCif.get(cif)?.institutionalEmail?.trim().toLowerCase();
    const incoming = incomingEmails.get(cif);
    if (existing && incoming && existing !== incoming) {
      rejected.push({ sheet: 'Matriculas', row: sourceRow,
        message: 'El correo institucional difiere del registro existente. Concilia la identidad antes de activar.' });
    }
  }
  if (rejected.length) throw new InstitutionalRosterError('El padrón requiere conciliación de identidad.', rejected);
  const programs = new Set(enrollments.map(({ programCode }) => programCode));
  await tx.academicProgram.createMany({
    data: [...programs].map((code) => ({ code })), skipDuplicates: true,
  });
  const observations = enrollments.map(({ cif, ...row }) => ({
    ...row, institutionalRecordId: identityByCif.get(cif).id, rosterVersionId,
  }));
  await tx.academicEnrollment.createMany({
    data: observations.map(({ institutionalRecordId, programCode }) => ({ institutionalRecordId, programCode })),
    skipDuplicates: true,
  });
  await tx.academicEnrollmentObservation.createMany({ data: observations, skipDuplicates: true });
}

function createRosterSource({ db, rootDir = process.env.INSTITUTIONAL_ROSTER_DIR || path.resolve(__dirname, '../../data/rosters') } = {}) {
  const client = () => db || require('../config/prisma');
  const parsedCache = new Map();
  const cache = (hash, data) => {
    if (!parsedCache.has(hash) && parsedCache.size >= 4) parsedCache.delete(parsedCache.keys().next().value);
    parsedCache.set(hash, data);
  };
  const sourceInfo = v => ({ id: v.id, sha256: v.sha256, storageKey: v.storageKey, filename: v.filename, activatedAt: v.activatedAt });
  async function activateRoster({ buffer, actorUserId, filename = 'padron.xlsx' }) {
    if (!actorUserId) throw fail('Se requiere un administrador.', 403, 'ADMIN_REQUIRED');
    const parsed = await prepareInstitutionalRoster({ buffer, filename });
    const { records, enrollments } = parsed;
    const academicPilot = pilot.enabled();
    if (academicPilot) {
      const actor = await client().user.findUnique({ where: { id: actorUserId }, select: { email: true, role: true } });
      if (!pilot.mayOperate(actor)) throw fail('La carga del piloto requiere el operador designado.', 403, 'PILOT_SCOPE_FORBIDDEN');
    }
    if (academicPilot && (records.some(row => !pilot.matchesRegistration({
      role: row.academicStatus, email: row.institutionalEmail, cif: row.cif,
    })) || enrollments.some(row => !/^DEMO-UAM-[A-Z0-9-]+$/.test(row.programCode)))) {
      throw new InstitutionalRosterError('El piloto sólo admite identidades autorizadas y códigos de carrera DEMO-.');
    }
    const approvedScales = configuredGradeScales();
    const invalidGrades = enrollments.filter((row) => row.gradeValue !== undefined &&
      (!academicGradesEnabled() || !inApprovedScale(row.gradeScaleCode, row.gradeValue, approvedScales)));
    if (invalidGrades.length) {
      throw new InstitutionalRosterError('El lote contiene promedios sin una escala aprobada o habilitada.',
        invalidGrades.map(({ sourceRow }) => ({ sheet: 'Matriculas', row: sourceRow,
          message: 'El promedio requiere una escala habilitada y un valor dentro del rango aprobado.' })));
    }
    const sha256 = crypto.createHash('sha256').update(buffer).digest('hex');
    const filenameByHash = sha256 + '.xlsx';
    const remote = process.env.CV_STORAGE_DRIVER === 'r2';
    const storageKey = remote ? 'r2_roster:' + filenameByHash : filenameByHash;
    const target = path.join(rootDir, filenameByHash);
    if (remote) await client().fileUploadIntent.upsert({ where: { storageKey },
      create: { userId: actorUserId, storageKey, state: 'PENDING' }, update: { state: 'PENDING' } });
    const counts = { recordCount: records.length, activeStudents: records.filter(r => r.active && r.academicStatus === 'STUDENT').length, activeAlumni: records.filter(r => r.active && r.academicStatus === 'ALUMNI').length };
    const codedCifs = new Set(enrollments.map(({ cif }) => cif));
    const academic = { enrollmentCount: enrollments.length, pendingReconciliation: records.length - codedCifs.size };
    const v = await client().$transaction(async tx => {
      if (remote) {
        const claimed = await tx.fileUploadIntent.updateMany({ where: { storageKey, state: { in: ['PENDING', 'COMMITTED'] } },
          data: { state: 'COMMITTED' } });
        if (claimed.count !== 1) throw fail('El padrón debe cargarse nuevamente.', 409, 'ROSTER_UPLOAD_CLOSED');
      }
      const version = await tx.institutionalRosterVersion.upsert({ where: { sha256 }, update: { sha256, ...(remote && { storageKey }) }, create: { sha256, storageKey, filename: path.basename(filename).slice(0, 180), ...counts, activatedByUserId: actorUserId } });
      const key = academicPilot ? PILOT_KEY : ACTIVE_KEY;
      await tx.systemSetting.upsert({ where: { key }, create: { key, value: version.id }, update: { value: version.id } });
      await persistEnrollmentHistory(tx, parsed, version.id, actorUserId, academicPilot);
      if (remote) {
        const objectKey = 'rosters/' + filenameByHash;
        try { await documentStore.write(objectKey, buffer, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'); }
        catch (error) {
          if (error.code !== 'R2_OBJECT_EXISTS') throw error;
          const existing = await documentStore.read(objectKey, buffer.length);
          if (crypto.createHash('sha256').update(existing).digest('hex') !== sha256) {
            throw fail('El archivo almacenado no conserva su integridad.');
          }
        }
      } else {
        await fs.mkdir(rootDir, { recursive: true, mode: 0o700 });
        try {
          await fs.writeFile(target, buffer, { flag: 'wx', mode: 0o600 });
        } catch (error) {
          if (error.code !== 'EEXIST') throw error;
          if (crypto.createHash('sha256').update(await fs.readFile(target)).digest('hex') !== sha256) {
            throw fail('El archivo almacenado no conserva su integridad.');
          }
        }
      }
      await tx.activityLog.create({ data: { userId: actorUserId, actionType: academicPilot ? 'Activación de padrón sintético del piloto' : 'Activación de fuente institucional Excel', entityName: 'InstitutionalRosterVersion', details: JSON.stringify({ sourceVersionId: version.id, sha256, ...counts, ...academic }) } });
      return version;
    }, { timeout: 20_000 });
    cache(sha256, parsed);
    return { sourceVersionId: v.id, sha256, ...counts, ...academic, ...(academicPilot && { scope: 'academic-pilot' }), rejected: [] };
  }
  async function readActive(tx = client(), key = ACTIVE_KEY) {
    try {
      const setting = await tx.systemSetting.findUnique({ where: { key } });
      const version = setting?.value ? await tx.institutionalRosterVersion.findUnique({ where: { id: setting.value } }) : null;
      if (!version || !/^(?:r2_roster:)?[0-9a-f]{64}\.xlsx$/.test(version.storageKey)) throw fail('El coordinador debe activar un Excel institucional válido.');
      const remote = version.storageKey.startsWith('r2_roster:');
      if (!remote && (process.env.VERCEL === '1' || process.env.UAM_SERVERLESS === '1')) {
        throw fail('Activa una copia del padrón de tesis en el almacén privado.');
      }
      const buffer = remote ? await documentStore.read('rosters/' + version.storageKey.slice('r2_roster:'.length))
        : await fs.readFile(path.join(rootDir, version.storageKey));
      const hash = crypto.createHash('sha256').update(buffer).digest('hex');
      if (hash !== version.sha256) throw fail('El archivo institucional fue alterado; requiere una nueva activación.');
      let parsed = parsedCache.get(hash);
      if (!parsed) {
        parsed = await prepareInstitutionalRoster({ buffer, filename: version.filename });
        cache(hash, parsed);
      }
      return { source: sourceInfo(version), ...parsed };
    } catch (e) {
      if (e.statusCode) throw e;
      throw fail('No se puede comprobar el archivo institucional. Intenta más tarde.');
    }
  }
  async function lookupCif(cif, tx, { includeUnmatched = false } = {}) {
    const { source, records } = await readActive(tx, pilot.isPilotCif(cif) ? PILOT_KEY : ACTIVE_KEY);
    const record = records.find(r => r.cif === String(cif).trim());
    return record || includeUnmatched ? { record: record ?? null, source } : null;
  }
  async function listRecords(query = {}) {
    const key = pilot.enabled() && query.scope === 'academic-pilot' ? PILOT_KEY : ACTIVE_KEY;
    const { source, records, enrollments } = await readActive(undefined, key);
    const term = String(query.search || query.q || '').trim().toLowerCase();
    const academic = String(query.academicStatus || query.status || '').toUpperCase();
    const filtered = records.filter(r => (!['STUDENT', 'ALUMNI'].includes(academic) || r.academicStatus === academic) && (!term || [r.cif, r.fullName, r.institutionalEmail, r.major].some(v => String(v || '').toLowerCase().includes(term))));
    const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
    const limit = Math.min(200, Math.max(1, Number.parseInt(query.limit, 10) || 200));
    const rows = filtered.slice((page - 1) * limit, page * limit).map(r => ({ ...r, id: `${source.id}:${r.cif}`, email: r.institutionalEmail, career: r.major, isActive: r.active, importedAt: source.activatedAt }));
    if (query.includeAcademic === 'true') {
      const byCif = new Map(rows.map((row) => [row.cif, []]));
      for (const { cif, programCode, programName, academicStatus, sourceRow, ...grade } of enrollments) {
        byCif.get(cif)?.push({
          programCode, programName, academicStatus, sourceRow,
          ...(academicGradesEnabled() ? { verifiedGrade: verifiedGrade(grade) } : {}),
        });
      }
      for (const row of rows) {
        row.enrollments = byCif.get(row.cif);
        row.reconciliationRequired = row.enrollments.length === 0;
      }
    }
    return { records: rows, pagination: { page, limit, total: filtered.length, pages: Math.ceil(filtered.length / limit) }, source };
  }
  async function assertParticipantEligibility(user, tx) {
    if (!user || !['STUDENT', 'ALUMNI'].includes(user.role) || !user.emailVerifiedAt || !user.verifiedAt || user.approvalStatus !== 'APPROVED') throw fail('Tu cuenta requiere verificación institucional y autorización antes de postular.', 403, 'PARTICIPANT_NOT_ENABLED');
    const profile = user.studentProfile || await (tx || client()).studentProfile.findUnique({ where: { userId: user.id } });
    if (!profile) throw fail('Perfil institucional no encontrado.', 403, 'PARTICIPANT_NOT_ENABLED');
    const matched = await lookupCif(profile.cif, tx);
    if (!matched && user.role === 'ALUMNI' && user.institutionalExceptionApproved) return { exception: true };
    if (!matched || !matched.record.active || matched.record.academicStatus !== user.role || !matched.record.institutionalEmail || matched.record.institutionalEmail.toLowerCase() !== user.email.toLowerCase()) throw fail('El CIF ya no está habilitado en la fuente institucional vigente.', 403, 'PARTICIPANT_NOT_ENABLED');
    return matched;
  }
  return { activateRoster, lookupCif, readActive, listRecords, assertParticipantEligibility };
}
let instance;
const get = () => instance ||= createRosterSource();
module.exports = { createRosterSource, activateRoster: (...a) => get().activateRoster(...a), lookupCif: (...a) => get().lookupCif(...a), readActive: (...a) => get().readActive(...a), listRecords: (...a) => get().listRecords(...a), assertParticipantEligibility: (...a) => get().assertParticipantEligibility(...a) };
