'use strict';
/** Reparación explícita de metadatos legados; nunca cambia archivos ni referencias. */
const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const ZERO_HASH = '0'.repeat(64);
const MAX_BYTES = 5 * 1024 * 1024;
const failure = code => Object.assign(new Error(code), { code });
const publicCode = error => /^[A-Z0-9_]{2,80}$/.test(String(error?.code || '')) ? error.code : 'CV_REQUIRES_MANUAL_REVIEW';

function validateTarget(connectionString, { apply = false, allowProduction = false, confirmation } = {}) {
  let url;
  try { url = new URL(connectionString); } catch { throw failure('EXPLICIT_DATABASE_URL_REQUIRED'); }
  if (!['postgresql:', 'postgres:'].includes(url.protocol)) throw failure('EXPLICIT_DATABASE_URL_REQUIRED');
  const localTest = ['localhost', '127.0.0.1', '::1', '[::1]'].includes(url.hostname) && /^\/uam_test_[a-z0-9_]+$/.test(url.pathname);
  if (apply && !localTest && !(allowProduction && confirmation === 'ACTUALIZAR_HUELLAS_DESDE_BYTES')) throw failure('PRODUCTION_APPLY_CONFIRMATION_REQUIRED');
  return url;
}

async function readKnownCvBytes(reference, {
  localDir = process.env.CV_LOCAL_DIR || path.resolve(__dirname, '../uploads/cvs'),
  supabaseUrl = process.env.SUPABASE_URL,
  serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY,
  bucket = process.env.SUPABASE_CV_BUCKET || 'private-cvs',
  fetchImpl = globalThis.fetch,
} = {}) {
  const value = String(reference || '');
  const source = value.startsWith('supabase_cv:') ? 'supabase' : 'local';
  const object = value.replace(/^(?:local_cv:|supabase_cv:)/, '');
  // URLs históricas, traversal y subrutas requieren revisión humana. Ninguna URL de la BD se visita.
  if (!/^[a-zA-Z0-9._-]+\.pdf$/i.test(object)) throw failure('UNSUPPORTED_STORAGE_REFERENCE');
  if (source === 'local') {
    const root = await fs.realpath(localDir);
    const target = await fs.realpath(path.join(root, object));
    const relative = path.relative(root, target);
    if (relative.startsWith('..') || path.isAbsolute(relative)) throw failure('UNSUPPORTED_STORAGE_REFERENCE');
    const stat = await fs.stat(target);
    if (!stat.isFile() || stat.size < 5 || stat.size > MAX_BYTES) throw failure('INVALID_PDF_SIZE');
    return fs.readFile(target);
  }
  let base;
  try { base = new URL(supabaseUrl); } catch { throw failure('CV_STORAGE_UNAVAILABLE'); }
  if (base.protocol !== 'https:' || base.username || base.password || base.search || base.hash || !serviceKey || typeof fetchImpl !== 'function' || !/^[a-zA-Z0-9_-]+$/.test(bucket)) throw failure('CV_STORAGE_UNAVAILABLE');
  const url = new URL(`/storage/v1/object/authenticated/${bucket}/${encodeURIComponent(object)}`, base.origin);
  const response = await fetchImpl(url.href, {
    redirect: 'error', signal: AbortSignal.timeout(15000),
    headers: { Authorization: `Bearer ${serviceKey}`, apikey: serviceKey },
  });
  if (!response.ok) throw failure(response.status === 404 ? 'CV_OBJECT_MISSING' : 'CV_STORAGE_UNAVAILABLE');
  if (Number(response.headers?.get('content-length')) > MAX_BYTES) throw failure('INVALID_PDF_SIZE');
  if (response.body?.getReader) {
    const reader = response.body.getReader(); const chunks = []; let size = 0;
    try {
      while (true) {
        const { done, value: chunk } = await reader.read(); if (done) break;
        size += chunk.length;
        if (size > MAX_BYTES) { await reader.cancel(); throw failure('INVALID_PDF_SIZE'); }
        chunks.push(Buffer.from(chunk));
      }
      return Buffer.concat(chunks);
    } finally { reader.releaseLock(); }
  }
  const bytes = Buffer.from(await response.arrayBuffer());
  if (bytes.length > MAX_BYTES) throw failure('INVALID_PDF_SIZE');
  return bytes;
}

async function backfillLegacyCvDocuments({ db, readBytes = readKnownCvBytes, validate, dryRun = true, limit = 500 } = {}) {
  if (!db?.cvDocument || typeof validate !== 'function') throw failure('DATABASE_AND_PDF_VALIDATOR_REQUIRED');
  const take = Math.min(5000, Math.max(1, Number.parseInt(limit, 10) || 500));
  const where = { OR: [{ sha256: ZERO_HASH }, { byteSize: 0 }] };
  const total = await db.cvDocument.count({ where });
  const rows = await db.cvDocument.findMany({ where, orderBy: { id: 'asc' }, take, select: { id: true, storageKey: true, sha256: true, byteSize: true } });
  const result = { mode: dryRun ? 'DRY_RUN' : 'APPLY', inspected: rows.length, remaining: Math.max(0, total - rows.length), wouldUpdate: 0, updated: 0, manualReview: 0, conflicts: 0, documents: [] };
  for (const row of rows) {
    let bytes;
    try {
      bytes = await readBytes(row.storageKey);
      if (!Buffer.isBuffer(bytes) || bytes.length < 5 || bytes.length > MAX_BYTES) throw failure('INVALID_PDF_SIZE');
      await validate(bytes);
    } catch (error) {
      result.manualReview++; result.documents.push({ id: row.id, status: 'MANUAL_REVIEW', reason: publicCode(error) }); continue;
    }
    const sha256 = crypto.createHash('sha256').update(bytes).digest('hex');
    if (row.sha256 !== ZERO_HASH && row.sha256 !== sha256) {
      result.manualReview++; result.documents.push({ id: row.id, status: 'MANUAL_REVIEW', reason: 'EXISTING_HASH_MISMATCH' }); continue;
    }
    result.wouldUpdate++;
    if (dryRun) result.documents.push({ id: row.id, status: 'READY', sha256, byteSize: bytes.length });
    else {
      // CAS: ningún dato concurrente ni referencia histórica puede ser sobrescrito por esta reparación.
      const changed = await db.cvDocument.updateMany({ where: { id: row.id, storageKey: row.storageKey, sha256: row.sha256, byteSize: row.byteSize }, data: { sha256, byteSize: bytes.length } });
      if (changed.count === 1) { result.updated++; result.documents.push({ id: row.id, status: 'UPDATED', sha256, byteSize: bytes.length }); }
      else { result.conflicts++; result.documents.push({ id: row.id, status: 'CONFLICT' }); }
    }
  }
  return result;
}

async function main() {
  const args = process.argv.slice(2);
  if (args.includes('--help')) {
    process.stdout.write('Define CV_BACKFILL_DATABASE_URL y CV_LOCAL_DIR o credenciales Storage. Sin flags sólo inspecciona. --apply repara; fuera de uam_test_ local requiere --allow-production y CV_BACKFILL_CONFIRM=ACTUALIZAR_HUELLAS_DESDE_BYTES. --limit=500 (máx.5000). No carga .env. Requiere qpdf.\n');
    return;
  }
  if (args.some(arg => !['--apply', '--allow-production'].includes(arg) && !/^--limit=\d+$/.test(arg))) throw failure('UNKNOWN_ARGUMENT');
  const apply = args.includes('--apply');
  const target = validateTarget(process.env.CV_BACKFILL_DATABASE_URL, { apply, allowProduction: args.includes('--allow-production'), confirmation: process.env.CV_BACKFILL_CONFIRM });
  process.env.DATABASE_URL = target.href;
  process.env.PDF_VALIDATION_MODE = 'qpdf';
  const db = require('../src/config/prisma');
  const { validatePdfStructure } = require('../src/utils/cvStorage');
  try {
    const result = await backfillLegacyCvDocuments({ db, validate: validatePdfStructure, dryRun: !apply, limit: args.find(arg => arg.startsWith('--limit='))?.split('=')[1] });
    process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
    if (result.manualReview || result.conflicts || result.remaining) process.exitCode = 2;
  } finally { await db.$disconnect(); }
}
if (require.main === module) main().catch(error => { process.stderr.write(`No se completó la reparación: ${publicCode(error)}\n`); process.exitCode = 1; });
module.exports = { backfillLegacyCvDocuments, readKnownCvBytes, validateTarget };
