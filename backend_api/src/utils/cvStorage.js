'use strict';

const crypto = require('crypto');
const fsp = require('fs/promises');
const path = require('path');
const os = require('os');
const { promisify } = require('util');
const execFile = promisify(require('child_process').execFile);
const { Worker } = require('node:worker_threads');
const prisma = require('../config/prisma');
const { MAX_CV_BYTES, cvError, safeCvName, supportedCvMime, validateCvUpload } = require('./cvFormats');
const { documentStore } = require('../services/r2Documents');
const { pdfCommand } = require('../config/serverlessRuntime');

const CV_REF_PREFIX = 'local_cv:';
const SUPABASE_REF_PREFIX = 'supabase_cv:';
const R2_REF_PREFIX = 'r2_cv:';
const R2_STAGE_PREFIX = 'r2_stage:';
const R2_ROSTER_PREFIX = 'r2_roster:';
const MAX_PDF_BYTES = MAX_CV_BYTES;

const getLocalUploadDir = () =>
  process.env.CV_LOCAL_DIR
    ? path.resolve(process.env.CV_LOCAL_DIR)
    : path.join(__dirname, '..', '..', 'uploads', 'cvs');

const checkPdfLocally = (buffer) => new Promise((resolve, reject) => {
  const worker = new Worker(path.join(__dirname, 'cvPdfCheck.js'), {
    workerData: buffer, resourceLimits: { maxOldGenerationSizeMb: 64 },
  });
  const timer = setTimeout(() => {
    void worker.terminate();
    resolve(false);
  }, 5000);
  worker.once('message', resolve);
  worker.once('error', reject);
  worker.once('exit', () => { clearTimeout(timer); resolve(false); });
});

/**
 * Filtro de envoltura; la comprobación estructural completa se realiza con qpdf.
 */
const isValidPdfBuffer = (buffer) => {
  if (!Buffer.isBuffer(buffer) || buffer.length < 5 || buffer.length > MAX_PDF_BYTES) {
    return false;
  }
  return /^%PDF-\d\.\d(?:\r\n|\r|\n)/.test(buffer.subarray(0, 12).toString('ascii')) &&
    /%%EOF[\t\r\n ]*$/.test(buffer.subarray(-1024).toString('latin1'));
};

const validatePdfStructure = async (buffer) => {
  if (!isValidPdfBuffer(buffer)) {
    const error = new Error('El PDF está truncado, no tiene cabecera/EOF válidos o supera 5 MB.');
    error.statusCode = 400;
    error.code = 'INVALID_PDF';
    throw error;
  }
  // El despliegue no puede degradar validación estructural mediante una variable.
  const mode = process.env.NODE_ENV === 'production' ? 'qpdf' : (process.env.PDF_VALIDATION_MODE || 'auto');
  const directory = await fsp.mkdtemp(path.join(os.tmpdir(), 'uam-pdf-check-'));
  try {
    const filename = path.join(directory, 'document.pdf');
    await fsp.writeFile(filename, buffer, { flag: 'wx' });
    try {
      const { binary, env } = await pdfCommand();
      await execFile(binary, ['--check', filename], { env, timeout: 15000, maxBuffer: 65536 });
    } catch (cause) {
      if (cause.code === 'ENOENT' && mode !== 'qpdf') {
        if (await checkPdfLocally(buffer).catch(() => false)) return;
        throw cvError('INVALID_PDF_STRUCTURE', 400, 'El archivo no supera la validación estructural PDF.');
      }
      const unavailable = cause.code === 'ENOENT' || cause.code === 'PDF_VALIDATOR_UNAVAILABLE';
      const error = new Error(unavailable
        ? 'La validación estructural PDF no está disponible.'
        : 'El archivo no supera la validación estructural PDF.');
      error.statusCode = unavailable ? 503 : 400;
      error.code = unavailable ? 'PDF_VALIDATOR_UNAVAILABLE' : 'INVALID_PDF_STRUCTURE';
      throw error;
    }
  } finally {
    await fsp.rm(directory, { recursive: true, force: true });
  }
};

/**
 * Calcula huella criptográfica SHA-256 en hexadecimal minúscula (64 caracteres).
 */
const computeSha256Hex = (buffer) =>
  crypto.createHash('sha256').update(buffer).digest('hex').toLowerCase();

const isObjectName = (value) => /^[a-zA-Z0-9_-][a-zA-Z0-9._-]*\.(pdf|docx|jpe?g|png)$/i.test(value);

const fileNameFromCvReference = (reference) => {
  if (typeof reference !== 'string') return null;
  const value = reference.trim();
  if (!value) return null;

  if (value.startsWith(CV_REF_PREFIX)) {
    const name = value.slice(CV_REF_PREFIX.length);
    return isObjectName(name) ? name : null;
  }

  if (/^[a-zA-Z0-9._-]+\.pdf$/i.test(value)) {
    return path.basename(value);
  }

  return null;
};

const storageDriver = () => {
  const driver = String(process.env.CV_STORAGE_DRIVER || 'local').toLowerCase();
  if (!['local', 'supabase', 'r2'].includes(driver) ||
      (driver === 'supabase' && !(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY))) {
    throw Object.assign(new Error('El repositorio privado de CV no está disponible.'), {
      code: 'CV_STORAGE_UNAVAILABLE', statusCode: 503,
    });
  }
  return driver;
};

const referenceForDriver = (fileName, driver) =>
  (driver === 'r2' ? R2_REF_PREFIX : driver === 'supabase' ? SUPABASE_REF_PREFIX : CV_REF_PREFIX) + fileName;

const getSupabaseBucket = () => process.env.SUPABASE_CV_BUCKET || 'private-cvs';

const storageUnavailable = () => cvError('CV_STORAGE_UNAVAILABLE', 503, 'El repositorio privado de CV no está disponible. Intenta nuevamente.');
const storageBase = () => `${process.env.SUPABASE_URL.replace(/\/$/, '')}/storage/v1`;
const objectUrl = (fileName, authenticated = false) =>
  `${storageBase()}/object/${authenticated ? 'authenticated/' : ''}${encodeURIComponent(getSupabaseBucket())}/${encodeURIComponent(fileName)}`;
const storageHeaders = () => ({
  Authorization: `Bearer ${process.env.SUPABASE_SERVICE_ROLE_KEY}`,
  apikey: process.env.SUPABASE_SERVICE_ROLE_KEY,
});

async function verifyPrivateBucket(signal) {
  const response = await fetch(`${storageBase()}/bucket/${encodeURIComponent(getSupabaseBucket())}`, {
    headers: storageHeaders(), signal, redirect: 'error',
  });
  if (!response.ok || (await response.json()).public !== false) throw storageUnavailable();
}

const storeCvBytes = async (buffer, fileName, mimeType, driver, originalName) => {
  try {
    if (driver === 'r2') {
      await documentStore.write('documents/' + fileName, buffer, mimeType,
        'attachment; filename="' + safeCvName(originalName, mimeType) + '"');
    } else if (driver === 'supabase') {
      const signal = AbortSignal.timeout(4500);
      await verifyPrivateBucket(signal);
      const response = await fetch(objectUrl(fileName), {
        method: 'POST', redirect: 'error', signal,
        headers: { ...storageHeaders(), 'Content-Type': mimeType, 'x-upsert': 'false' },
        body: buffer,
      });
      if (!response.ok) throw storageUnavailable();
    } else {
      const dir = getLocalUploadDir();
      await fsp.mkdir(dir, { recursive: true, mode: 0o700 });
      await fsp.writeFile(path.join(dir, fileName), buffer, { flag: 'wx', mode: 0o600 });
    }
  } catch {
    throw storageUnavailable();
  }
};

const validateCvFile = ({ buffer, originalname }) => validateCvUpload(buffer, originalname, validatePdfStructure);

const saveCvBuffer = async (buffer, _baseName, originalname = 'curriculum.pdf') => {
  const { extension, mimeType } = await validateCvFile({ buffer, originalname });
  const fileName = `${crypto.randomUUID()}.${extension}`;
  const driver = storageDriver();
  await storeCvBytes(buffer, fileName, mimeType, driver, originalname);
  return referenceForDriver(fileName, driver);
};

/**
 * Crea un documento CV inmutable en almacenamiento privado y registra su fila en `CvDocument` (RN-09, Tabla D4).
 * Jamás sobrescribe un `CvDocument` existente.
 */
const createImmutablePrivateDocument = async (tx, {
  userId,
  buffer,
  originalName = 'curriculum.pdf',
  format,
  applicationAttemptId = null,
  onStorageKey = null,
}, kind) => {
  const validated = format || await validateCvFile({ buffer, originalname: originalName });
  if (kind === 'schedule' && validated.mimeType !== 'application/pdf') {
    throw cvError('SCHEDULE_PDF_REQUIRED', 415, 'Selecciona un horario en PDF.');
  }
  const intentId = crypto.randomUUID();
  const filename = `${kind === 'schedule' ? 'schedule-' : ''}${intentId}.${validated.extension}`;
  const driver = storageDriver();
  const storageKey = referenceForDriver(filename, driver);
  if (onStorageKey) onStorageKey(storageKey);
  const sha256 = computeSha256Hex(buffer);
  const byteSize = buffer.length;
  let persistenceCompleted = false;
  // El diario se confirma fuera de la transacción antes de escribir el archivo.
  await prisma.fileUploadIntent.create({ data: {
    id: intentId, storageKey, userId, applicationAttemptId, state: 'PENDING',
  } });
  try {
    await storeCvBytes(buffer, filename, validated.mimeType, driver, validated.originalName);
    const stored = await prisma.fileUploadIntent.updateMany({ where: { id: intentId, state: 'PENDING' }, data: { state: 'STORED' } });
    if (stored.count !== 1) throw Object.assign(new Error('La carga fue reclamada por recuperación.'), { code: 'UPLOAD_INTENT_CLOSED', statusCode: 409 });
    const persist = async (db) => {
      // Comparte candado con limpieza antes de crear la referencia al archivo.
      const claimed = await db.fileUploadIntent.updateMany({ where: { id: intentId, state: 'STORED' }, data: { state: 'COMMITTED' } });
      if (claimed.count !== 1) throw Object.assign(new Error('La carga ya no está disponible.'), { code: 'UPLOAD_INTENT_CLOSED', statusCode: 409 });
      const model = kind === 'schedule' ? db.academicScheduleDocument : db.cvDocument;
      const document = await model.create({ data: {
        userId, storageKey, originalName: validated.originalName, mimeType: validated.mimeType, byteSize, sha256,
      } });
      persistenceCompleted = true;
      return document;
    };
    const document = tx ? await persist(tx) : await prisma.$transaction(persist);
    return { document, storageKey };
  } catch (error) {
    error.storageKey = storageKey;
    // Con tx, el llamador espera primero la resolución del rollback. Escribir
    // este diario desde otra conexión aquí podría esperar su propio candado.
    if (!tx && persistenceCompleted) {
      await markUploadOutcomeUnknown(storageKey).catch(() => {});
    } else if (!tx) {
      await prisma.fileUploadIntent.update({ where: { id: intentId }, data: {
        state: 'CLEANUP_PENDING', lastError: String(error.code || 'UPLOAD_FAILED').slice(0, 120),
      } }).catch(() => {});
      await cleanupUnreferencedStorageKey(storageKey).catch(() => {});
    }
    throw error;
  }
};

/**
 * Elimina físicamente un archivo de CV del almacenamiento SOLO si es un archivo huérfano
 * sin referencias en `CvDocument`, `StudentProfile` ni `Application` (ej. tras rollback en CP-14).
 */
const scheduleReference = (key) => /^(local_cv|supabase_cv|r2_cv):schedule-[a-f0-9-]{36}\.pdf$/.test(key);

const cleanupUnreferencedStorageKey = async (storageKey) => {
  if (!storageKey || typeof storageKey !== 'string') return false;

  return prisma.$transaction(async (tx) => {
  const intents = await tx.$queryRaw`SELECT * FROM "FileUploadIntent" WHERE "storageKey" = ${storageKey} FOR UPDATE`;
  if (intents[0]?.state === 'UNKNOWN') return false;
  if (storageKey.startsWith(R2_ROSTER_PREFIX)) {
    if (await tx.institutionalRosterVersion.count({ where: { storageKey } })) return false;
    await documentStore.remove('rosters/' + storageKey.slice(R2_ROSTER_PREFIX.length));
    await tx.fileUploadIntent.updateMany({ where: { storageKey }, data: { state: 'CLEANED', lastError: null } });
    return true;
  }
  const [docCount, profileCount, appCount, scheduleCount] = await Promise.all([
    tx.cvDocument.count({ where: { storageKey } }),
    tx.studentProfile.count({ where: { cvUrl: storageKey } }),
    tx.application.count({ where: { appliedCvUrl: storageKey } }),
    scheduleReference(storageKey) ? tx.academicScheduleDocument.count({ where: { storageKey } }) : 0,
  ]);

  if (docCount > 0 || profileCount > 0 || appCount > 0 || scheduleCount > 0) {
    // Protegido por RN-09: tiene referencias históricas activas, jamás se borra.
    return false;
  }

  if (storageKey.startsWith(R2_REF_PREFIX) || storageKey.startsWith(R2_STAGE_PREFIX)) {
    const staging = storageKey.startsWith(R2_STAGE_PREFIX);
    const name = storageKey.slice((staging ? R2_STAGE_PREFIX : R2_REF_PREFIX).length);
    await documentStore.remove((staging ? 'quarantine/' : 'documents/') + name);
    await tx.fileUploadIntent.updateMany({ where: { storageKey }, data: { state: 'CLEANED', lastError: null } });
    return true;
  }

  if (storageKey.startsWith(SUPABASE_REF_PREFIX) && storageDriver() === 'supabase') {
    const objectName = storageKey.slice(SUPABASE_REF_PREFIX.length);
    if (!isObjectName(objectName)) return false;
    const deletion = await fetch(objectUrl(objectName), {
      method: 'DELETE',
      redirect: 'error',
      signal: AbortSignal.timeout(15000),
      headers: storageHeaders(),
    });
    if (!deletion.ok && deletion.status !== 404) throw new Error('No se pudo limpiar el archivo privado.');
    await tx.fileUploadIntent.updateMany({ where: { storageKey }, data: { state: 'CLEANED', lastError: null } });
    return true;
  }

  const fileName = fileNameFromCvReference(storageKey);
  if (!fileName) return false;

  const dir = getLocalUploadDir();
  const filePath = path.join(dir, fileName);
  if (!filePath.startsWith(dir)) return false;

  try {
    await fsp.unlink(filePath);
    await tx.fileUploadIntent.updateMany({ where: { storageKey }, data: { state: 'CLEANED', lastError: null } });
    return true;
  } catch (error) {
    if (!['ENOENT', 'ENOTDIR'].includes(error.code)) throw error;
    await tx.fileUploadIntent.updateMany({ where: { storageKey }, data: { state: 'CLEANED', lastError: null } });
    return false;
  }
  }, { timeout: 30000, maxWait: 5000 });
};

const markUploadOutcomeUnknown = async (storageKey) => prisma.fileUploadIntent.updateMany({
  where: { storageKey }, data: { state: 'UNKNOWN', lastError: 'COMMIT_OUTCOME_UNKNOWN' },
});

async function reconcileUploadIntents({ limit = 50, olderThanMs = 3600000 } = {}) {
  const rows = await prisma.fileUploadIntent.findMany({
    where: { state: { not: 'CLEANED' }, updatedAt: { lt: new Date(Date.now() - Math.max(3600000, olderThanMs)) } },
    orderBy: { updatedAt: 'asc' }, take: Math.min(100, Math.max(1, limit)),
  });
  const summary = { inspected: rows.length, cleaned: 0, retained: 0, unknown: 0, failed: 0 };
  for (const intent of rows) {
    try {
      const model = intent.storageKey.startsWith(R2_ROSTER_PREFIX) ? prisma.institutionalRosterVersion
        : scheduleReference(intent.storageKey) ? prisma.academicScheduleDocument : prisma.cvDocument;
      const document = await model.findUnique({ where: { storageKey: intent.storageKey }, select: { id: true } });
      if (document) {
        await prisma.fileUploadIntent.update({ where: { id: intent.id }, data: { state: 'COMMITTED', lastError: null } });
        summary.retained++; continue;
      }
      if (intent.applicationAttemptId) {
        const attempt = await prisma.applicationAttempt.findUnique({ where: { id: intent.applicationAttemptId } });
        const application = await prisma.application.findUnique({ where: { idempotencyId: intent.applicationAttemptId } });
        if (application && attempt && application.userId === attempt.userId && application.jobId === attempt.jobId && application.jobVersionId === attempt.jobVersionId && application.requestHash === attempt.requestHash) {
          await prisma.applicationAttempt.update({ where: { id: attempt.id }, data: { state: 'SUCCEEDED', applicationId: application.id, errorCode: null } });
          await prisma.fileUploadIntent.update({ where: { id: intent.id }, data: { state: 'CLEANUP_PENDING', lastError: null } });
        } else if (!attempt || attempt.state !== 'FAILED') {
          await markUploadOutcomeUnknown(intent.storageKey);
          summary.unknown++; continue;
        } else if (intent.state === 'UNKNOWN') {
          await prisma.fileUploadIntent.update({ where: { id: intent.id }, data: { state: 'CLEANUP_PENDING', lastError: null } });
        }
      } else if (intent.state === 'UNKNOWN') {
        summary.unknown++; continue;
      }
      if (await cleanupUnreferencedStorageKey(intent.storageKey)) summary.cleaned++;
      else summary.retained++;
    } catch (error) {
      summary.failed++;
      await prisma.fileUploadIntent.update({ where: { id: intent.id }, data: { lastError: String(error.code || 'RECONCILIATION_FAILED').slice(0, 120) } }).catch(() => {});
    }
  }
  return summary;
}

/**
 * @deprecated Mantenido por compatibilidad; delega en `cleanupUnreferencedStorageKey` para impedir borrado destructivo de CVs históricos (RN-09).
 */
const deleteCvReference = async (reference) => {
  return cleanupUnreferencedStorageKey(reference);
};

const sendCvReference = async (res, reference, document, label = 'CV') => {
  const fail = (status, code, message) => res.status(status).json({ success: false, data: null, code, message });
  res.setHeader('Cache-Control', 'private, no-store');
  const supabase = typeof reference === 'string' && reference.startsWith(SUPABASE_REF_PREFIX);
  const r2 = typeof reference === 'string' && reference.startsWith(R2_REF_PREFIX);
  const fileName = r2 ? reference.slice(R2_REF_PREFIX.length)
    : supabase ? reference.slice(SUPABASE_REF_PREFIX.length) : fileNameFromCvReference(reference);
  if (!fileName || !isObjectName(fileName)) {
    return fail(410, 'CV_REFERENCE_UNAVAILABLE', `Este ${label} debe reemplazarse para poder abrirse.`);
  }
  const mimeType = document?.mimeType || 'application/pdf';
  if (!supportedCvMime(mimeType)) return fail(410, 'CV_REFERENCE_UNAVAILABLE', `Este ${label} debe reemplazarse para poder abrirse.`);
  let bytes;
  try {
    if (r2) {
      const objectKey = 'documents/' + fileName;
      if (res.req?.get('X-UAM-File-Transfer') === 'signed') {
        const url = await documentStore.downloadUrl(objectKey);
        return res.json({ success: true, data: { url, mimeType,
          filename: safeCvName(document?.originalName, mimeType), byteSize: document?.byteSize ?? null,
          sha256: document?.sha256 ?? null } });
      }
      bytes = await documentStore.read(objectKey, document?.byteSize || undefined);
    } else if (supabase) {
      if (storageDriver() !== 'supabase') throw storageUnavailable();
      const signal = AbortSignal.timeout(15000);
      await verifyPrivateBucket(signal);
      const response = await fetch(objectUrl(fileName, true), {
        redirect: 'error', signal, headers: storageHeaders(),
      });
      if (response.status === 404) return fail(404, 'CV_NOT_FOUND', `${label} no encontrado.`);
      if (!response.ok || !response.body) throw storageUnavailable();
      const chunks = [];
      let size = 0;
      for await (const chunk of response.body) {
        size += chunk.length;
        if (size > MAX_CV_BYTES) throw storageUnavailable();
        chunks.push(chunk);
      }
      bytes = Buffer.concat(chunks, size);
    } else {
      const handle = await fsp.open(path.join(getLocalUploadDir(), fileName), 'r');
      try {
        const stat = await handle.stat();
        if (!stat.isFile() || stat.size > MAX_CV_BYTES) throw storageUnavailable();
        bytes = await handle.readFile();
      } finally {
        await handle.close();
      }
    }
  } catch (error) {
    if (error.code === 'ENOENT' || error.code === 'R2_DOCUMENT_NOT_FOUND') return fail(404, 'CV_NOT_FOUND', `${label} no encontrado.`);
    const unavailable = storageUnavailable();
    return fail(unavailable.statusCode, unavailable.code, `No se pudo recuperar el ${label}. Intenta nuevamente.`);
  }
  if (!bytes.length || (document?.byteSize > 0 && bytes.length !== document.byteSize)
      || (r2 && document?.sha256 && document.sha256 !== computeSha256Hex(bytes))) {
    return fail(503, 'CV_STORAGE_UNAVAILABLE', 'No se pudo recuperar el documento completo. Intenta nuevamente.');
  }
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Disposition', `attachment; filename="${safeCvName(document?.originalName, mimeType)}"`);
  res.setHeader('Content-Type', mimeType);
  return res.send(bytes);
};

module.exports = {
  MAX_PDF_BYTES,
  isValidPdfBuffer,
  validatePdfStructure,
  validateCvFile,
  computeSha256Hex,
  createImmutableCvDocument: async (tx, options) => {
    const { document, storageKey } = await createImmutablePrivateDocument(tx, options, 'cv');
    return { cvDocument: document, storageKey };
  },
  createAcademicScheduleDocument: (tx, options) => createImmutablePrivateDocument(tx, options, 'schedule'),
  cleanupUnreferencedStorageKey,
  markUploadOutcomeUnknown,
  reconcileUploadIntents,
  deleteCvReference,
  saveCvBuffer,
  sendCvReference,
};
