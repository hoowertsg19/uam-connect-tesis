'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');
const makePdf = require('./corePdfFixture');
const { backfillLegacyCvDocuments, readKnownCvBytes, validateTarget } = require('../scripts/backfill-cv-hashes');
const zero = '0'.repeat(64);
const validate = async bytes => { assert.ok(bytes.toString().startsWith('%PDF-')); assert.match(bytes.toString(), /%%EOF\s*$/); };
function database(rows) {
  const writes = [];
  return {
    writes,
    cvDocument: {
      count: async () => rows.length,
      findMany: async () => rows,
      updateMany: async value => { writes.push(value); return { count: 1 }; },
    },
  };
}
async function file(t) {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'uam-legacy-cv-'));
  t.after(() => fs.rm(directory, { recursive: true, force: true }));
  const bytes = makePdf(); await fs.writeFile(path.join(directory, 'legacy.pdf'), bytes);
  return { directory, bytes, row: { id: 'legacy', storageKey: 'local_cv:legacy.pdf', sha256: zero, byteSize: 0 } };
}
test('backfill dry-run lee bytes locales reales sin escribir la base', async t => {
  const fixture = await file(t); const db = database([fixture.row]);
  const result = await backfillLegacyCvDocuments({ db, validate, readBytes: reference => readKnownCvBytes(reference, { localDir: fixture.directory }) });
  assert.equal(result.mode, 'DRY_RUN'); assert.equal(result.wouldUpdate, 1); assert.equal(result.updated, 0); assert.equal(db.writes.length, 0);
  assert.equal(result.documents[0].sha256, crypto.createHash('sha256').update(fixture.bytes).digest('hex'));
});
test('backfill --apply sólo repara huella/tamaño con compare-and-swap y conserva referencias', async t => {
  const fixture = await file(t); const db = database([fixture.row]);
  const result = await backfillLegacyCvDocuments({ db, dryRun: false, validate, readBytes: reference => readKnownCvBytes(reference, { localDir: fixture.directory }) });
  assert.equal(result.updated, 1); assert.equal(db.writes.length, 1);
  assert.deepEqual(Object.keys(db.writes[0].data).sort(), ['byteSize', 'sha256']);
  assert.deepEqual(db.writes[0].where, fixture.row);
  assert.equal(db.writes[0].data.byteSize, fixture.bytes.length);
});
test('archivo ausente requiere revisión manual y no inventa huellas', async () => {
  const db = database([{ id: 'missing', storageKey: 'local_cv:missing.pdf', sha256: zero, byteSize: 0 }]);
  const result = await backfillLegacyCvDocuments({ db, dryRun: false, validate, readBytes: async () => { throw Object.assign(new Error('private path'), { code: 'ENOENT' }); } });
  assert.equal(result.manualReview, 1); assert.equal(db.writes.length, 0);
  assert.equal(JSON.stringify(result).includes('private path'), false);
});
test('referencias URL heredadas o traversal no originan solicitudes de red', async () => {
  let requested = 0;
  for (const reference of ['https://169.254.169.254/credentials', 'file:///secret.pdf', 'local_cv:../secret.pdf', 'supabase_cv:../secret.pdf']) {
    await assert.rejects(readKnownCvBytes(reference, { fetchImpl: async () => { requested++; } }), { code: 'UNSUPPORTED_STORAGE_REFERENCE' });
  }
  assert.equal(requested, 0);
});
test('conflicto concurrente del backfill no se declara actualizado', async t => {
  const fixture = await file(t); const db = database([fixture.row]); db.cvDocument.updateMany = async () => ({ count: 0 });
  const result = await backfillLegacyCvDocuments({ db, dryRun: false, validate, readBytes: async () => fixture.bytes });
  assert.equal(result.updated, 0); assert.equal(result.conflicts, 1);
});
test('una huella no ficticia que no coincide con el archivo nunca se sobrescribe', async t => {
  const fixture = await file(t); fixture.row.sha256 = 'a'.repeat(64); const db = database([fixture.row]);
  const result = await backfillLegacyCvDocuments({ db, dryRun: false, validate, readBytes: async () => fixture.bytes });
  assert.equal(result.manualReview, 1); assert.equal(result.documents[0].reason, 'EXISTING_HASH_MISMATCH'); assert.equal(db.writes.length, 0);
});
test('la reparación destructiva sólo habilita test local o doble confirmación de operación', () => {
  assert.doesNotThrow(() => validateTarget('postgresql://test:test@127.0.0.1:5555/uam_test_fixture', { apply: true }));
  assert.throws(() => validateTarget('postgresql://test:test@remote.invalid/uam', { apply: true }));
  assert.throws(() => validateTarget('postgresql://test:test@remote.invalid/uam', { apply: true, allowProduction: true }));
  assert.doesNotThrow(() => validateTarget('postgresql://test:test@remote.invalid/uam', { apply: true, allowProduction: true, confirmation: 'ACTUALIZAR_HUELLAS_DESDE_BYTES' }));
});
