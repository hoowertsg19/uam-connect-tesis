'use strict';

const { randomUUID, randomBytes, createCipheriv, createDecipheriv, createHash } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { imageStore, prepareImage, checksum, privateId, publicId, publicPath } = require('../src/services/imageStorage');
const { participantPicturePath, participantPictureAsset } = require('../src/utils/participantPicture');

const roles = ['STUDENT', 'ALUMNI', 'COMPANY'];
const maxSourceBytes = 5 * 1024 * 1024;
const fail = code => Object.assign(new Error(code), { migrationCode: code });
const reason = error => error.migrationCode || 'IMAGE_OPERATION_FAILED';
const oldVersion = /^\/api\/profile\/photos\/([a-zA-Z0-9_-]{1,80})\/((?:legacy-)?[1-9]\d{0,15})$/;
const idPattern = /^[a-zA-Z0-9_-]{1,80}$/;

function classify(row, cloudName) {
  const { kind, id, owner, old, oldPublicId } = row;
  if (!idPattern.test(owner)) return { state: 'review' };
  if (kind === 'STUDENT' || kind === 'ALUMNI') {
    const version = old.split('/').at(-1);
    if (privateId(version) && old === participantPicturePath(owner, version)) return { state: 'r2' };
    const match = oldVersion.exec(old);
    if (match?.[1] !== owner) return { state: 'review' };
    return { state: 'cloudinary', row: { ...row, visibility: 'private', original: participantPictureAsset(owner, version) } };
  }
  const r2 = publicId(old);
  if (r2 && (kind === 'COMPANY' || oldPublicId === 'r2:' + r2)) return { state: 'r2' };
  try {
    const source = new URL(old);
    if (source.origin !== 'https://res.cloudinary.com' || source.username || source.password ||
        source.search || source.hash || !cloudName) return { state: 'review' };
    const prefix = '/' + cloudName + '/image/upload/';
    if (!source.pathname.startsWith(prefix)) return { state: 'review' };
    const match = /^v[1-9]\d*\/([a-zA-Z0-9_/-]+)\.(?:jpg|jpeg|png)$/.exec(source.pathname.slice(prefix.length));
    const expected = kind === 'COMPANY' ? 'uam_connect_profiles/company_' + id : oldPublicId;
    if (!match || match[1] !== expected || (kind === 'GALLERY' &&
        !new RegExp('^uam_company_gallery/' + owner + '/[a-zA-Z0-9_-]{1,80}$').test(expected))) return { state: 'review' };
    return { state: 'cloudinary', row: { ...row, visibility: 'public' } };
  } catch { return { state: 'review' }; }
}

async function inventory(db, cloudName) {
  const { users, photos, other } = await db.$transaction(async tx => {
    await tx.$executeRaw`SET TRANSACTION READ ONLY`;
    return {
      users: await tx.user.findMany({
        where: { role: { in: roles }, profilePictureUrl: { not: null } },
        select: { id: true, role: true, profilePictureUrl: true },
      }),
      photos: await tx.companyPhoto.findMany({
        select: { id: true, companyProfileId: true, url: true, publicId: true },
      }),
      other: await tx.user.count({ where: { role: { notIn: roles }, profilePictureUrl: { not: null } } }),
    };
  });
  const all = [
    ...users.map(user => ({ kind: user.role, id: user.id, owner: user.id, old: user.profilePictureUrl })),
    ...photos.map(photo => ({ kind: 'GALLERY', id: photo.id, owner: photo.companyProfileId, old: photo.url, oldPublicId: photo.publicId })),
  ];
  const counts = Object.fromEntries([...roles, 'GALLERY'].map(kind => [kind, { cloudinary: 0, r2: 0, review: 0 }]));
  const candidates = [];
  for (const item of all) {
    const result = classify(item, cloudName);
    counts[item.kind][result.state]++;
    if (result.row) candidates.push(result.row);
  }
  return { counts, candidates, other };
}

function cloudinaryReader(cloudinary, fetchImpl = fetch) {
  return async row => {
    try {
      const url = row.original ? cloudinary.url(row.original.publicId, {
        type: 'authenticated', resource_type: 'image', secure: true, sign_url: true,
        format: 'jpg', version: row.original.version,
      }) : row.old;
      const res = await fetchImpl(url, { redirect: 'error', signal: AbortSignal.timeout(15000) });
      if (!res.ok || !['image/jpeg', 'image/png'].includes(res.headers.get('content-type')?.split(';')[0]) || !res.body) {
        await res.body?.cancel();
        throw fail('CLOUDINARY_SOURCE_UNAVAILABLE');
      }
      const chunks = [];
      let size = 0;
      for await (const chunk of res.body) {
        size += chunk.length;
        if (size > maxSourceBytes) throw fail('CLOUDINARY_IMAGE_TOO_LARGE');
        chunks.push(Buffer.from(chunk));
      }
      return Buffer.concat(chunks);
    } catch (error) { throw fail(error.migrationCode || 'CLOUDINARY_SOURCE_UNAVAILABLE'); }
  };
}

async function snapshot(source, row) {
  const original = await source(row);
  // Se conserva el original. La copia se decodifica y guarda como JPEG sin metadatos.
  const bytes = await prepareImage(original, 6000, 'inside', maxSourceBytes);
  return { bytes, sourceHash: checksum(original), targetHash: checksum(bytes) };
}

async function prepare(candidates, source) {
  const rows = [];
  for (const row of candidates) {
    const { sourceHash, targetHash } = await snapshot(source, row);
    rows.push({ ...row, objectId: randomUUID(), sourceHash, targetHash });
  }
  return rows;
}

function reference(row) {
  return row.visibility === 'private' ? participantPicturePath(row.owner, 'r2-' + row.objectId) : publicPath(row.objectId);
}

async function referenceState(db, row) {
  const next = reference(row);
  const current = row.kind === 'GALLERY'
    ? await db.companyPhoto.findFirst({ where: { id: row.id, companyProfileId: row.owner }, select: { url: true, publicId: true } })
    : await db.user.findFirst({ where: { id: row.id, role: row.kind }, select: { profilePictureUrl: true } });
  if (row.kind === 'GALLERY') {
    if (current?.url === row.old && current.publicId === row.oldPublicId) return 'old';
    if (current?.url === next && current.publicId === 'r2:' + row.objectId) return 'new';
  } else {
    if (current?.profilePictureUrl === row.old) return 'old';
    if (current?.profilePictureUrl === next) return 'new';
  }
  return 'changed';
}

async function updateReference(db, row, rollback) {
  const next = reference(row);
  const [from, to] = rollback ? [next, row.old] : [row.old, next];
  const key = 'r2:' + row.objectId;
  const result = row.kind === 'GALLERY' ? await db.companyPhoto.updateMany({
    where: { id: row.id, companyProfileId: row.owner, url: from, publicId: rollback ? key : row.oldPublicId },
    data: { url: to, publicId: rollback ? row.oldPublicId : key },
  }) : await db.user.updateMany({
    where: { id: row.id, role: row.kind, profilePictureUrl: from },
    data: { profilePictureUrl: to },
  });
  if (result.count !== 1) throw fail('REFERENCE_CHANGED');
}

async function execute(db, source, store, rows, action) {
  const result = { completed: 0, failures: {} };
  for (const row of rows) {
    try {
      const current = await referenceState(db, row);
      if (current === 'changed') throw fail('REFERENCE_CHANGED');
      if (action === 'rollback') {
        if (current === 'new') {
          if (checksum(await source(row)) !== row.sourceHash) throw fail('CLOUDINARY_SOURCE_CHANGED');
          await updateReference(db, row, true);
        }
      } else {
        if (action === 'apply' && current === 'old') {
          const image = await snapshot(source, row);
          if (image.sourceHash !== row.sourceHash || image.targetHash !== row.targetHash) throw fail('CLOUDINARY_SOURCE_CHANGED');
          await store.write(row.visibility, image.bytes, row.objectId, { resume: true });
        } else if (current !== 'new') throw fail('REFERENCE_NOT_MIGRATED');
        if (checksum(await store.read(row.visibility, row.objectId)) !== row.targetHash) throw fail('R2_HASH_MISMATCH');
        if (action === 'apply' && current === 'old') await updateReference(db, row, false);
      }
      result.completed++;
    } catch (error) {
      const name = reason(error);
      result.failures[name] = (result.failures[name] ?? 0) + 1;
    }
  }
  return result;
}

function seal(plan, key) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const payload = Buffer.concat([cipher.update(JSON.stringify(plan)), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), payload]);
}

function unseal(bytes, key) {
  try {
    const cipher = createDecipheriv('aes-256-gcm', key, bytes.subarray(0, 12));
    cipher.setAuthTag(bytes.subarray(12, 28));
    return JSON.parse(Buffer.concat([cipher.update(bytes.subarray(28)), cipher.final()]));
  } catch { throw fail('JOURNAL_CANNOT_BE_OPENED'); }
}

async function requireVerifiedBackup(target, approval) {
  if (/^\/uam_test_[a-z0-9_]+$/.test(target.pathname)) return;
  const file = process.env.IMAGE_MIGRATION_VERIFIED_BACKUP;
  const expected = process.env.IMAGE_MIGRATION_VERIFIED_BACKUP_SHA256;
  if (approval !== '--approved-real' || !file || !path.isAbsolute(file) || !/^[a-f0-9]{64}$/.test(expected || '')) {
    throw fail('REAL_DATABASE_REQUIRES_APPROVAL_AND_VERIFIED_BACKUP');
  }
  const hash = createHash('sha256');
  for await (const chunk of fs.createReadStream(file)) hash.update(chunk);
  if (hash.digest('hex') !== expected) throw fail('BACKUP_HASH_MISMATCH');
}

async function main() {
  const [action = 'inventory', journal, approval, ...extra] = process.argv.slice(2);
  if (action === '--help') {
    console.log('inventory | prepare | apply | verify | rollback. Configura IMAGE_MIGRATION_DATABASE_URL. Para las operaciones con diario: ruta absoluta de archivo e IMAGE_MIGRATION_JOURNAL_KEY (64 hex). En bases reales, apply y rollback requieren --approved-real y un respaldo cuya restauración ya se haya verificado, identificado mediante IMAGE_MIGRATION_VERIFIED_BACKUP e IMAGE_MIGRATION_VERIFIED_BACKUP_SHA256.');
    return;
  }
  if (!['inventory', 'prepare', 'apply', 'verify', 'rollback'].includes(action) || extra.length) throw fail('INVALID_OPERATION');
  let target;
  try { target = new URL(process.env.IMAGE_MIGRATION_DATABASE_URL); } catch { throw fail('EXPLICIT_DATABASE_REQUIRED'); }
  if (!['postgresql:', 'postgres:'].includes(target.protocol) || !['127.0.0.1', 'localhost', '[::1]'].includes(target.hostname)) {
    throw fail('LOOPBACK_POSTGRES_REQUIRED');
  }
  const keyValue = process.env.IMAGE_MIGRATION_JOURNAL_KEY;
  if (action !== 'inventory' && (!journal || !path.isAbsolute(journal) || !/^[a-f0-9]{64}$/i.test(keyValue || ''))) {
    throw fail('ABSOLUTE_JOURNAL_AND_KEY_REQUIRED');
  }
  if (action === 'apply' || action === 'rollback') await requireVerifiedBackup(target, approval);
  process.env.DATABASE_URL = target.href;
  process.env.DOTENV_CONFIG_QUIET = 'true';
  const cloudinary = require('../src/config/cloudinary');
  const cloud = cloudinary.config().cloud_name;
  const db = require('../src/config/prisma');
  const source = cloudinaryReader(cloudinary);
  const binding = checksum(target.host + target.pathname + ':' + (target.searchParams.get('schema') || 'public'));
  const key = keyValue && Buffer.from(keyValue, 'hex');
  try {
    if (action === 'inventory' || action === 'prepare') {
      const { counts, candidates, other } = await inventory(db, cloud);
      console.log(JSON.stringify({ counts, other }));
      if (action === 'prepare') {
        if (other || Object.values(counts).some(entry => entry.review)) throw fail('REFERENCES_REQUIRE_REVIEW');
        const rows = await prepare(candidates, source);
        const file = await fs.promises.open(journal, 'wx', 0o600);
        try { await file.writeFile(seal({ binding, cloud, rows }, key)); await file.sync(); } finally { await file.close(); }
        console.log(JSON.stringify({ prepared: rows.length }));
      }
    } else {
      const plan = unseal(await fs.promises.readFile(journal), key);
      if (plan.binding !== binding || plan.cloud !== cloud) throw fail('JOURNAL_TARGET_DIFFERS');
      const result = await execute(db, source, imageStore, plan.rows, action);
      console.log(JSON.stringify({ action, ...result }));
      if (Object.keys(result.failures).length) process.exitCode = 2;
    }
  } finally { await db.$disconnect(); }
}

if (require.main === module) main().catch(error => { console.error(reason(error)); process.exitCode = 1; });
module.exports = { classify, inventory, cloudinaryReader, prepare, execute, reference, seal, unseal };
