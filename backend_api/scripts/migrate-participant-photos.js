'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs/promises');
const path = require('node:path');
const { PROFILE_PICTURE_FOLDER, participantPictureAsset, participantPicturePath } = require('../src/utils/participantPicture');

const roles = ['STUDENT', 'ALUMNI'];
const limit = 5 * 1024 * 1024;
const mime = 'image/jpeg';
const fail = code => Object.assign(new Error(code), { migrationCode: code });
const hash = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const photoUrl = row => participantPicturePath(row.id, 'legacy-' + row.version);

function classify(row, cloudName) {
  let source;
  try { source = new URL(row.profilePictureUrl); } catch { return null; }
  const match = /^\/([^/]+)\/image\/upload\/v([1-9]\d{0,15})\/uam_connect_profiles\/student_([a-zA-Z0-9_-]{1,80})\.jpg$/.exec(source.pathname);
  if (!match || source.origin !== 'https://res.cloudinary.com' || source.username || source.password ||
      source.search || source.hash || match[1] !== cloudName || match[3] !== row.id) return null;
  return { id: row.id, role: row.role, oldUrl: source.href, version: match[2] };
}

function assetIds(row) {
  return {
    original: PROFILE_PICTURE_FOLDER + '/student_' + row.id,
    archive: PROFILE_PICTURE_FOLDER + '/original_student_' + row.id + '_' + row.version,
    replacement: participantPictureAsset(row.id, 'legacy-' + row.version).publicId,
  };
}

function createCloudinaryMedia(cloudinary, fetchImpl = fetch) {
  const options = type => ({ resource_type: 'image', type });
  async function metadata(publicId, type) {
    try { return await cloudinary.api.resource(publicId, options(type)); }
    catch (error) {
      if ((error.http_code || error.error?.http_code) === 404) return null;
      throw fail('CLOUDINARY_METADATA_FAILED');
    }
  }
  async function readPicture(url) {
    const response = await fetchImpl(url, { redirect: 'error', signal: AbortSignal.timeout(12000) });
    if (!response.ok || response.headers.get('content-type')?.split(';')[0] !== mime || !response.body) {
      throw fail('PHOTO_READ_FAILED');
    }
    const chunks = [];
    let length = 0;
    for await (const chunk of response.body) {
      length += chunk.length;
      if (length > limit) throw fail('PHOTO_TOO_LARGE');
      chunks.push(Buffer.from(chunk));
    }
    const bytes = Buffer.concat(chunks);
    if (length < 4 || bytes[0] !== 255 || bytes[1] !== 216 || bytes[2] !== 255) throw fail('PHOTO_NOT_JPEG');
    return bytes;
  }
  return {
    cloudName: cloudinary.config().cloud_name,
    metadata,
    publicPicture: readPicture,
    picture: (publicId, type, version) => readPicture(cloudinary.url(publicId, {
      ...options(type), secure: true, sign_url: true, format: 'jpg', version,
    })),
    upload: (publicId, bytes) => new Promise((resolve, reject) => {
      cloudinary.uploader.upload_stream({
        ...options('authenticated'), public_id: publicId, overwrite: false, backup: false,
      }, (error, result) => error ? reject(fail('PRIVATE_UPLOAD_FAILED')) : resolve(result)).end(bytes);
    }),
    move: (from, to, type, newType) => cloudinary.uploader.rename(from, to, {
      ...options(type), to_type: newType, overwrite: false, invalidate: true,
    }),
    async unsignedBlocked(url) {
      const response = await fetchImpl(url, { redirect: 'error', signal: AbortSignal.timeout(12000) });
      await response.body?.cancel();
      return [401, 403, 404, 410].includes(response.status);
    },
    unsignedUrl(publicId, type, version) {
      return cloudinary.url(publicId, { ...options(type), secure: true, format: 'jpg', version, analytics: false });
    },
  };
}

async function inventory(db, media) {
  const rows = await db.$transaction(async tx => {
    await tx.$executeRaw`SET TRANSACTION READ ONLY`;
    return tx.user.findMany({
      where: { role: { in: roles }, profilePictureUrl: { not: null } },
      select: { id: true, role: true, profilePictureUrl: true },
    });
  });
  const candidates = [];
  const counts = { STUDENT: { private: 0, historical: 0, review: 0 }, ALUMNI: { private: 0, historical: 0, review: 0 } };
  for (const row of rows) {
    const candidate = classify(row, media.cloudName);
    if (candidate) {
      counts[row.role].historical++;
      candidates.push(candidate);
    } else {
      const version = row.profilePictureUrl.split('/').at(-1);
      const isPrivate = participantPictureAsset(row.id, version) && row.profilePictureUrl === participantPicturePath(row.id, version);
      counts[row.role][isPrivate ? 'private' : 'review']++;
    }
  }
  return { candidates, counts };
}

async function assertExclusive(db, row, allowOwner) {
  const { original } = assetIds(row);
  const references = await db.user.count({
    where: { profilePictureUrl: { contains: original }, ...(allowOwner ? { id: { not: row.id } } : {}) },
  });
  const companyReferences = await db.companyPhoto.count({
    where: { OR: [{ publicId: original }, { url: { contains: original } }] },
  });
  if (references || companyReferences) throw fail('ORIGINAL_REFERENCED_ELSEWHERE');
}

async function currentSource(media, row) {
  const { original } = assetIds(row);
  const result = await media.metadata(original, 'upload');
  if (!result?.asset_id || (row.assetId && result.asset_id !== row.assetId)) throw fail('ORIGINAL_METADATA_CHANGED');
  const bytes = await media.picture(original, 'upload', result.version);
  const checksum = hash(bytes);
  if ((row.sha256 && checksum !== row.sha256) ||
      (result.secure_url !== row.oldUrl && checksum !== hash(await media.publicPicture(row.oldUrl)))) {
    throw fail('ORIGINAL_BYTES_CHANGED');
  }
  return { result, bytes };
}

async function buildPlan(db, media, candidates) {
  const rows = [];
  for (const row of candidates) {
    await assertExclusive(db, row, true);
    const { result, bytes } = await currentSource(media, row);
    rows.push({ ...row, assetId: result.asset_id, sha256: hash(bytes) });
  }
  return rows;
}

async function verifyReplacement(media, row) {
  const { replacement } = assetIds(row);
  const bytes = await media.picture(replacement, 'authenticated');
  if (hash(bytes) !== row.sha256) throw fail('PRIVATE_BYTES_DIFFER');
  if (!await media.unsignedBlocked(media.unsignedUrl(replacement, 'authenticated'))) throw fail('PRIVATE_URL_NOT_BLOCKED');
}

async function updateReference(db, row, current, next) {
  const result = await db.user.updateMany({
    where: { id: row.id, role: row.role, profilePictureUrl: current },
    data: { profilePictureUrl: next },
  });
  if (result.count !== 1) throw fail('REFERENCE_CHANGED');
}

async function verifyArchive(media, row) {
  const { archive } = assetIds(row);
  const metadata = await media.metadata(archive, 'authenticated');
  if (metadata?.asset_id !== row.assetId) throw fail('ARCHIVE_ID_DIFFERS');
  if (hash(await media.picture(archive, 'authenticated')) !== row.sha256) throw fail('ARCHIVE_BYTES_DIFFER');
  if (!await media.unsignedBlocked(media.unsignedUrl(archive, 'authenticated'))) throw fail('ARCHIVE_URL_NOT_BLOCKED');
}

async function step(db, media, row, action) {
  const user = await db.user.findUnique({ where: { id: row.id }, select: { role: true, profilePictureUrl: true } });
  const current = user?.profilePictureUrl;
  const next = photoUrl(row);
  const { original, archive, replacement } = assetIds(row);
  if (user?.role !== row.role) throw fail('REFERENCE_CHANGED');
  if (action !== 'rollback' && current !== row.oldUrl && current !== next) throw fail('REFERENCE_CHANGED');

  if (action === 'apply') {
    if (current === row.oldUrl) {
      await assertExclusive(db, row, true);
      const { bytes } = await currentSource(media, row);
      if (!await media.metadata(replacement, 'authenticated')) await media.upload(replacement, bytes);
      await verifyReplacement(media, row);
      await updateReference(db, row, row.oldUrl, next);
    } else await verifyReplacement(media, row);
    return;
  }

  if (action === 'rollback') {
    let source = await media.metadata(original, 'upload');
    if (current !== next && !classify({ id: row.id, profilePictureUrl: current }, media.cloudName)) {
      throw fail('REFERENCE_CHANGED');
    }
    if (!source) {
      await verifyArchive(media, row);
      await media.move(archive, original, 'authenticated', 'upload');
      source = await media.metadata(original, 'upload');
    }
    if (source?.asset_id !== row.assetId ||
        !classify({ id: row.id, role: row.role, profilePictureUrl: source.secure_url }, media.cloudName) ||
        hash(await media.picture(original, 'upload', source.version)) !== row.sha256) throw fail('ORIGINAL_NOT_RESTORED');
    if (current !== next) {
      if (hash(await media.publicPicture(current)) !== row.sha256) throw fail('ORIGINAL_NOT_RESTORED');
      return;
    }
    // Una URL recién invalidada puede seguir devolviendo un error en el CDN.
    const freshVersion = Math.max(Date.now(), Number(row.version) + 1, Number(source.version) + 1);
    const candidates = [source.secure_url, media.unsignedUrl(original, 'upload', freshVersion)];
    for (const url of candidates) {
      const bytes = await media.publicPicture(url).catch(() => null);
      if (bytes && hash(bytes) === row.sha256) {
        await updateReference(db, row, next, url);
        return;
      }
    }
    throw fail('RESTORED_PUBLIC_URL_NOT_VERIFIED');
    return;
  }

  if (current !== next) throw fail('PRIVATE_REFERENCE_NOT_ACTIVE');
  await verifyReplacement(media, row);
  if (action === 'retire') {
    await assertExclusive(db, row, false);
    if (await media.metadata(original, 'upload')) {
      await currentSource(media, row);
      await media.move(original, archive, 'upload', 'authenticated');
    }
  }
  await verifyArchive(media, row);
  if (await media.metadata(original, 'upload')) throw fail('PUBLIC_ASSET_STILL_EXISTS');
  if (!await media.unsignedBlocked(row.oldUrl) || !await media.unsignedBlocked(media.unsignedUrl(original, 'upload'))) {
    throw fail('PUBLIC_CDN_STILL_SERVING');
  }
}

function seal(plan, key) {
  const nonce = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, nonce);
  const encrypted = Buffer.concat([cipher.update(JSON.stringify(plan)), cipher.final()]);
  return Buffer.concat([nonce, cipher.getAuthTag(), encrypted]);
}

function unseal(bytes, key) {
  try {
    const cipher = crypto.createDecipheriv('aes-256-gcm', key, bytes.subarray(0, 12));
    cipher.setAuthTag(bytes.subarray(12, 28));
    return JSON.parse(Buffer.concat([cipher.update(bytes.subarray(28)), cipher.final()]));
  } catch { throw fail('JOURNAL_CANNOT_BE_OPENED'); }
}

async function runSteps(db, media, rows, action) {
  const summary = { completed: 0, failures: {} };
  for (const row of rows) {
    try {
      await step(db, media, row, action);
      summary.completed++;
    } catch (error) {
      const code = error.migrationCode || 'PHOTO_OPERATION_FAILED';
      summary.failures[code] = (summary.failures[code] || 0) + 1;
    }
  }
  return summary;
}

async function main() {
  const [action = 'inventory', journal] = process.argv.slice(2);
  if (action === '--help') {
    console.log('inventory | prepare | apply | retire | verify | rollback. Define PHOTO_MIGRATION_DATABASE_URL. Desde prepare: ruta absoluta al diario y PHOTO_MIGRATION_JOURNAL_KEY (64 dígitos hex). rollback restaura la URL pública. Usa credenciales Cloudinary del entorno normal del backend.');
    return;
  }
  if (!['inventory', 'prepare', 'apply', 'retire', 'verify', 'rollback'].includes(action)) throw fail('UNKNOWN_ACTION');
  let target;
  try { target = new URL(process.env.PHOTO_MIGRATION_DATABASE_URL); } catch { throw fail('EXPLICIT_DATABASE_REQUIRED'); }
  if (!['postgresql:', 'postgres:'].includes(target.protocol) || !['localhost', '127.0.0.1', '[::1]'].includes(target.hostname)) {
    throw fail('LOOPBACK_POSTGRES_REQUIRED');
  }
  const { PHOTO_MIGRATION_JOURNAL_KEY: keyValue } = process.env;
  if (action !== 'inventory' && (!journal || !path.isAbsolute(journal) || !/^[a-f0-9]{64}$/i.test(keyValue || ''))) {
    throw fail('ABSOLUTE_JOURNAL_AND_KEY_REQUIRED');
  }
  process.env.DATABASE_URL = target.href;
  process.env.DOTENV_CONFIG_QUIET = 'true';
  const db = require('../src/config/prisma');
  const media = createCloudinaryMedia(require('../src/config/cloudinary'));
  try {
    if (!media.cloudName) throw fail('CLOUDINARY_CONFIGURATION_REQUIRED');
    if (action === 'inventory' || action === 'prepare') {
      const { counts, candidates } = await inventory(db, media);
      console.log(JSON.stringify(counts));
      if (action === 'prepare') {
        const rows = await buildPlan(db, media, candidates);
        const encrypted = seal({ database: hash(target.host + target.pathname + ':' + (target.searchParams.get('schema') || 'public')), cloud: media.cloudName, rows }, Buffer.from(keyValue, 'hex'));
        const output = await fs.open(journal, 'wx', 0o600);
        try { await output.writeFile(encrypted); await output.sync(); } finally { await output.close(); }
        console.log(JSON.stringify({ prepared: rows.length }));
      }
      if (Object.values(counts).some(role => role.review)) process.exitCode = 2;
    } else {
      const plan = unseal(await fs.readFile(journal), Buffer.from(keyValue, 'hex'));
      if (plan.database !== hash(target.host + target.pathname + ':' + (target.searchParams.get('schema') || 'public')) || plan.cloud !== media.cloudName) throw fail('JOURNAL_TARGET_DIFFERS');
      const summary = await runSteps(db, media, plan.rows, action);
      console.log(JSON.stringify({ action, ...summary }));
      if (Object.keys(summary.failures).length) process.exitCode = 2;
    }
  } finally { await db.$disconnect(); }
}

if (require.main === module) main().catch(error => {
  console.error(error.migrationCode || 'PHOTO_MIGRATION_INCOMPLETE');
  process.exitCode = 1;
});

module.exports = { classify, createCloudinaryMedia, inventory, buildPlan, runSteps, seal, unseal };
