'use strict';

const { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand } = require('@aws-sdk/client-s3');
const { getSignedUrl } = require('@aws-sdk/s3-request-presigner');

const limit = 5 * 1024 * 1024;
const unavailable = (cause) => Object.assign(new Error('El almacén privado de documentos no está disponible.'), {
  code: 'CV_STORAGE_UNAVAILABLE', statusCode: 503, cause,
});
const missing = () => Object.assign(new Error('El objeto privado no está disponible.'), {
  code: 'R2_DOCUMENT_NOT_FOUND', statusCode: 404,
});

let config;
function getBucket() {
  if (config) return config;
  const account = process.env.R2_ACCOUNT_ID;
  const endpoint = process.env.R2_DOCUMENT_ENDPOINT || (account && 'https://' + account + '.r2.cloudflarestorage.com');
  const bucket = process.env.R2_DOCUMENT_BUCKET;
  const accessKeyId = process.env.R2_DOCUMENT_ACCESS_KEY_ID;
  const secretAccessKey = process.env.R2_DOCUMENT_SECRET_ACCESS_KEY;
  let origin;
  try { origin = new URL(endpoint); } catch { throw unavailable(); }
  if (!/^https:\/\/[a-f0-9]{32}(?:\.(?:eu|fedramp))?\.r2\.cloudflarestorage\.com\/$/i.test(origin.href)
      || (account && origin.hostname.split('.')[0] !== account)
      || !/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/.test(bucket || '')
      || bucket === process.env.R2_PUBLIC_BUCKET || bucket === 'uam-connect-public'
      || !accessKeyId || !secretAccessKey) throw unavailable();
  config = { bucket, client: new S3Client({
    endpoint: origin.origin, forcePathStyle: true, region: 'auto', maxAttempts: 2,
    requestChecksumCalculation: 'WHEN_REQUIRED', responseChecksumValidation: 'WHEN_REQUIRED',
    credentials: { accessKeyId, secretAccessKey },
  }) };
  return config;
}

function createDocumentStore(resolve = getBucket, sign = getSignedUrl) {
  function command(Command, key, extra) {
    if (!/^(?:documents\/(?:schedule-)?[0-9a-f-]{36}\.(?:pdf|docx|jpe?g|png)|quarantine\/[0-9a-f-]{36}|rosters\/[0-9a-f]{64}\.xlsx)$/.test(key)) {
      throw unavailable();
    }
    const { client, bucket } = resolve();
    return { client, request: new Command({ Bucket: bucket, Key: key, ...extra }) };
  }
  async function send(Command, key, extra) {
    const { client, request } = command(Command, key, extra);
    try { return await client.send(request, { abortSignal: AbortSignal.timeout(6500) }); }
    catch (error) {
      if (error.$metadata?.httpStatusCode === 404) throw missing();
      if (error.$metadata?.httpStatusCode === 412) throw Object.assign(unavailable(error), { code: 'R2_OBJECT_EXISTS' });
      throw unavailable(error);
    }
  }
  return {
    assertConfigured: resolve,
    async read(key, expectedSize) {
      const object = await send(GetObjectCommand, key);
      const deadline = setTimeout(() => object.Body?.destroy?.(unavailable()), 6500);
      deadline.unref();
      try {
        const length = object.ContentLength;
        if (!object.Body || !Number.isInteger(length) || length <= 0 || length > limit ||
            (expectedSize !== undefined && length !== expectedSize)) {
          throw Object.assign(new Error('El tamaño almacenado difiere del tamaño autorizado.'), {
            code: 'FILE_SIZE_MISMATCH', statusCode: 409,
          });
        }
        const parts = [];
        let size = 0;
        for await (const part of object.Body) {
          size += part.length;
          if (size > length) throw unavailable();
          parts.push(part);
        }
        if (size !== length) throw unavailable();
        return Buffer.concat(parts, size);
      } finally {
        clearTimeout(deadline);
        object.Body?.destroy?.();
      }
    },
    write(key, bytes, type, disposition) {
      if (!Buffer.isBuffer(bytes) || !bytes.length || bytes.length > limit) throw unavailable();
      return send(PutObjectCommand, key, { Body: bytes, ContentType: type, ContentDisposition: disposition,
        CacheControl: 'private, no-store', ContentLength: bytes.length, IfNoneMatch: '*' });
    },
    remove(key) { return send(DeleteObjectCommand, key); },
    async uploadUrl(key, size) {
      if (!Number.isInteger(size) || size < 1 || size > limit) throw unavailable();
      const headers = { 'Content-Type': 'application/octet-stream', 'If-None-Match': '*' };
      const { client, request } = command(PutObjectCommand, key, {
        ContentType: headers['Content-Type'], ContentLength: size, IfNoneMatch: '*',
      });
      const signedHeaders = ['content-type', 'content-length', 'if-none-match'];
      const url = await sign(client, request, { expiresIn: 180, signableHeaders: new Set(signedHeaders) });
      const declared = new URL(url).searchParams.get('X-Amz-SignedHeaders')?.split(';') || [];
      if (!signedHeaders.every((header) => declared.includes(header))) throw unavailable();
      return { url, headers };
    },
    downloadUrl(key) {
      const { client, request } = command(GetObjectCommand, key);
      return sign(client, request, { expiresIn: 45 });
    },
  };
}

module.exports = { createDocumentStore, documentStore: createDocumentStore(), limit };
