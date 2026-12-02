'use strict';

const { randomUUID, createHash } = require('node:crypto');
const fs = require('node:fs/promises');
const path = require('node:path');
const { S3Client, GetObjectCommand, PutObjectCommand, DeleteObjectCommand } = require('@aws-sdk/client-s3');
const sharp = require('sharp');

const UUID = '[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}';
const publicPath = id => '/api/media/public/' + id;
const publicId = value => new RegExp('^/api/media/public/(' + UUID + ')$').exec(value)?.[1];
const storedPublicId = value => new RegExp('^r2:(' + UUID + ')$').exec(value)?.[1];
const privateId = version => new RegExp('^r2-(' + UUID + ')$').exec(version)?.[1];
const localEnabled = () => process.env.NODE_ENV !== 'production' && process.env.IMAGE_STORAGE_PROVIDER === 'local';
const enabled = () => process.env.IMAGE_STORAGE_PROVIDER === 'r2' || localEnabled();
const fail = (message, statusCode = 503) => Object.assign(new Error(message), { statusCode });
const checksum = bytes => createHash('sha256').update(bytes).digest('hex');
const maxStoredBytes = 5 * 1024 * 1024;
const clients = new Map();

async function prepareImage(input, size = 1600, fit = 'inside', inputLimit = 2 * 1024 * 1024) {
  if (!Buffer.isBuffer(input) || input.length === 0 || input.length > inputLimit) {
    throw fail('Selecciona una imagen JPG o PNG dentro del límite de tamaño.', 400);
  }
  try {
    const image = sharp(input, { failOn: 'warning', limitInputPixels: 20_000_000, sequentialRead: true });
    const info = await image.metadata();
    if (!['jpeg', 'png'].includes(info.format) || !info.width || !info.height ||
        info.width > 6000 || info.height > 6000 || (info.pages || 1) !== 1) {
      throw new Error('UNSUPPORTED_IMAGE');
    }
    const bytes = await image.autoOrient().resize(size, size, { fit, withoutEnlargement: true })
      .flatten({ background: '#ffffff' }).jpeg({ quality: 88 }).toBuffer();
    if (bytes.length > maxStoredBytes) throw new Error('ENCODED_IMAGE_TOO_LARGE');
    return bytes;
  } catch {
    throw fail('Selecciona una imagen JPG o PNG válida, de una sola imagen y dimensiones permitidas.', 400);
  }
}

function bucketFor(visibility) {
  if (!['public', 'private'].includes(visibility)) throw fail('Tipo de almacenamiento inválido.');
  const suffix = visibility.toUpperCase();
  const bucket = process.env['R2_' + suffix + '_BUCKET'];
  if (bucket !== 'uam-connect-' + visibility) throw fail('El almacenamiento de imágenes no está configurado.');
  if (!clients.has(visibility)) {
    const id = process.env.R2_ACCOUNT_ID;
    const endpoint = process.env.R2_ENDPOINT || (id && 'https://' + id + '.r2.cloudflarestorage.com');
    const accessKeyId = process.env['R2_' + suffix + '_ACCESS_KEY_ID'];
    const secretAccessKey = process.env['R2_' + suffix + '_SECRET_ACCESS_KEY'];
    let origin;
    try { origin = new URL(endpoint); } catch { throw fail('El almacenamiento de imágenes no está configurado.'); }
    if (!/^https:\/\/[a-f0-9]{32}(?:\.(?:eu|fedramp))?\.r2\.cloudflarestorage\.com\/$/i.test(origin.href) ||
        (id && origin.hostname.split('.')[0] !== id) || !accessKeyId || !secretAccessKey) {
      throw fail('El almacenamiento de imágenes no está configurado.');
    }
    clients.set(visibility, new S3Client({
      endpoint: origin.origin, region: 'auto', forcePathStyle: true, maxAttempts: 2,
      requestChecksumCalculation: 'WHEN_REQUIRED', responseChecksumValidation: 'WHEN_REQUIRED',
      credentials: { accessKeyId, secretAccessKey },
    }));
  }
  return { client: clients.get(visibility), bucket };
}

function createImageStore(resolveBucket = bucketFor) {
  async function send(visibility, id, Command, args = {}) {
    if (!new RegExp('^' + UUID + '$').test(id)) throw fail('Referencia de imagen inválida.');
    const { client, bucket } = resolveBucket(visibility);
    const directory = visibility === 'private' ? 'participants' : 'companies';
    return client.send(new Command({ Bucket: bucket, Key: directory + '/' + id + '.jpg', ...args }),
      { abortSignal: AbortSignal.timeout(12000) });
  }
  return {
    async write(visibility, bytes, id = randomUUID(), { resume = false } = {}) {
      try {
        await send(visibility, id, PutObjectCommand, {
          Body: bytes, ContentType: 'image/jpeg', CacheControl: 'no-store', IfNoneMatch: '*',
        });
      } catch (error) {
        if (!resume || error.$metadata?.httpStatusCode !== 412) throw fail('No se pudo guardar la imagen.');
        const existing = await this.read(visibility, id);
        if (checksum(existing) !== checksum(bytes)) throw fail('El objeto existente no coincide con la imagen esperada.');
      }
      return id;
    },
    async read(visibility, id) {
      let result;
      try { result = await send(visibility, id, GetObjectCommand); }
      catch { throw fail('No se pudo recuperar la imagen.'); }
      if (!result.Body || result.ContentType !== 'image/jpeg' || !Number.isSafeInteger(result.ContentLength) ||
          result.ContentLength < 3 || result.ContentLength > maxStoredBytes) {
        result.Body?.destroy();
        throw fail('La imagen almacenada no es válida.');
      }
      const chunks = [];
      let size = 0;
      for await (const chunk of result.Body) {
        size += chunk.length;
        if (size > result.ContentLength) throw fail('La imagen almacenada no es válida.');
        chunks.push(Buffer.from(chunk));
      }
      if (size !== result.ContentLength) throw fail('La imagen almacenada no está completa.');
      return Buffer.concat(chunks);
    },
    async remove(visibility, id) {
      await send(visibility, id, DeleteObjectCommand);
    },
  };
}

function localImagePath(visibility, id) {
  if (!['public', 'private'].includes(visibility) || !new RegExp('^' + UUID + '$').test(id)) {
    throw fail('Referencia de imagen inválida.');
  }
  const root = process.env.IMAGE_LOCAL_DIR || path.join(__dirname, '..', '..', 'uploads', 'images');
  return path.resolve(root, visibility, id + '.jpg');
}

const localStore = {
  async write(visibility, bytes, id = randomUUID()) {
    const file = localImagePath(visibility, id);
    let handle;
    try {
      await fs.mkdir(path.dirname(file), { recursive: true, mode: 0o700 });
      handle = await fs.open(file, 'wx', 0o600);
      await handle.writeFile(bytes);
      await handle.close();
    } catch {
      if (handle) {
        await handle.close().catch(() => {});
        await fs.unlink(file).catch(() => {});
      }
      throw fail('No se pudo guardar la imagen.');
    }
    return id;
  },
  async read(visibility, id) {
    const file = localImagePath(visibility, id);
    try {
      const bytes = await fs.readFile(file);
      if (bytes.length >= 3 && bytes.length <= maxStoredBytes) return bytes;
    } catch {
      // No exponer rutas del servidor.
    }
    throw fail('No se pudo recuperar la imagen.');
  },
  async remove(visibility, id) {
    await fs.rm(localImagePath(visibility, id), { force: true });
  },
};

const r2Store = createImageStore();
// El proveedor se elige por entorno; las rutas y reglas de acceso son las mismas.
const activeStore = () => localEnabled() ? localStore : r2Store;
const imageStore = {
  write: (...args) => activeStore().write(...args),
  read: (...args) => activeStore().read(...args),
  remove: (...args) => activeStore().remove(...args),
};

async function cleanup(visibility, id) {
  if (!id) return;
  try { await imageStore.remove(visibility, id); }
  catch { console.error('[imageStorage] CLEANUP_PENDING'); }
}

async function cleanupDetached(db, visibility, reference) {
  const id = visibility === 'private' ? privateId(reference?.split('/').at(-1)) : publicId(reference);
  if (!id) return;
  try {
    const match = visibility === 'private' ? { endsWith: '/r2-' + id } : reference;
    const users = await db.user.count({ where: { profilePictureUrl: match } });
    const gallery = visibility === 'public' && await db.companyPhoto.count({ where: { publicId: 'r2:' + id } });
    if (!users && !gallery) await cleanup(visibility, id);
  } catch { console.error('[imageStorage] CLEANUP_PENDING'); }
}

async function replaceProfileImage(db, userId, visibility, bytes, afterUpdate) {
  const current = await db.user.findUniqueOrThrow({ where: { id: userId }, select: { profilePictureUrl: true } });
  const id = await imageStore.write(visibility, bytes);
  const reference = visibility === 'private' ? '/api/profile/photos/' + userId + '/r2-' + id : publicPath(id);
  // Un error de transporte puede dejar incierto si PostgreSQL confirmó la escritura.
  const persist = async (tx) => {
    const changed = await tx.user.updateMany({
      where: { id: userId, profilePictureUrl: current.profilePictureUrl },
      data: { profilePictureUrl: reference },
    });
    if (changed.count === 1 && afterUpdate) await afterUpdate(tx);
    return changed;
  };
  const changed = afterUpdate ? await db.$transaction(persist) : await persist(db);
  if (changed.count !== 1) {
    await cleanup(visibility, id);
    throw fail('La foto cambió durante la operación. Vuelve a intentarlo.', 409);
  }
  await cleanupDetached(db, visibility, current.profilePictureUrl);
  return reference;
}

module.exports = {
  enabled, imageStore, createImageStore, prepareImage, replaceProfileImage, publicPath, publicId,
  storedPublicId, privateId, checksum, cleanup, cleanupDetached,
};
