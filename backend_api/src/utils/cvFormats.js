'use strict';

const { crc32 } = require('node:zlib');
const sharp = require('sharp');
const yauzl = require('yauzl');
const { SaxesParser } = require('saxes');

const MAX_CV_BYTES = 5 * 1024 * 1024;
const MAX_IMAGE_PIXELS = 12_000_000;
const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const cvTypes = Object.freeze({
  pdf: 'application/pdf', docx: DOCX_MIME, jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png',
});
const supportedCvMime = (mime) => Object.values(cvTypes).includes(mime);
const cvError = (code, statusCode, message) => Object.assign(new Error(message), { code, statusCode });

const cvExtension = (name) => {
  const ext = /\.([a-z0-9]+)$/i.exec(name || '')?.[1].toLowerCase();
  return Object.hasOwn(cvTypes, ext) ? ext : null;
};
const safeCvName = (name, mime) => {
  const leaf = String(name || '').split(/[\\/]/).pop();
  const ext = cvExtension(leaf);
  const fallbackExtension = Object.keys(cvTypes).find((key) => cvTypes[key] === mime) || 'pdf';
  const stem = leaf.replace(/\.[^.]*$/, '').normalize('NFKD').replace(/\p{M}/gu, '')
    .replace(/[^a-zA-Z0-9 _-]+/g, ' ').trim().replace(/\s+/g, ' ').slice(0, 110).trim();
  const safeStem = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i.test(stem) ? '' : stem;
  return `${safeStem || 'curriculum'}.${ext && cvTypes[ext] === mime ? ext : fallbackExtension}`;
};

const cvMetadataSelect = { id: true, originalName: true, mimeType: true, byteSize: true, createdAt: true, sha256: true };
const publicCvDocument = (document) => document ? {
  id: document.id,
  originalName: safeCvName(document.originalName, document.mimeType),
  mimeType: document.mimeType,
  byteSize: document.byteSize,
  createdAt: document.createdAt,
  sha256: document.sha256,
  downloadAvailable: supportedCvMime(document.mimeType),
} : null;

const publicApplicationCv = ({ appliedCvUrl, cvDocument, ...application }, audience) => ({
  ...application,
  appliedCvUrl: appliedCvUrl || cvDocument ? `/api/${audience}/applications/${application.id}/cv` : null,
  ...(cvDocument === undefined ? {} : { cvDocument: publicCvDocument(cvDocument) }),
});

const CONTENT_TYPES = '[Content_Types].xml';
const RELATIONSHIPS = '_rels/.rels';
const MAIN_DOCUMENT_TYPE = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml';
const PACKAGE_REL_NS = 'http://schemas.openxmlformats.org/package/2006/relationships';
const CONTENT_TYPES_NS = 'http://schemas.openxmlformats.org/package/2006/content-types';
const OFFICE_REL_TYPES = new Set([
  'http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument',
  'http://purl.oclc.org/ooxml/officeDocument/relationships/officeDocument',
]);
const WORD_NAMESPACES = new Set([
  'http://schemas.openxmlformats.org/wordprocessingml/2006/main',
  'http://purl.oclc.org/ooxml/wordprocessingml/main',
]);
const MAX_ZIP_ENTRIES = 512;
const MAX_ZIP_ENTRY_BYTES = 12 * 1024 * 1024;
const MAX_ZIP_TOTAL_BYTES = 32 * 1024 * 1024;
const MAX_XML_BYTES = 4 * 1024 * 1024;

const invalidDocx = () => new Error('DOCX inválido');

function readXml(buffer, visit) {
  const parser = new SaxesParser({ xmlns: true });
  let depth = 0;
  parser.on('doctype', () => { throw invalidDocx(); });
  parser.on('opentag', (tag) => {
    if (++depth > 128) throw invalidDocx();
    visit(tag, depth);
  });
  parser.on('closetag', () => { depth--; });
  const utf16 = buffer[0] === 0xff && buffer[1] === 0xfe ? 'utf-16le'
    : buffer[0] === 0xfe && buffer[1] === 0xff ? 'utf-16be' : 'utf-8';
  parser.write(new TextDecoder(utf16, { fatal: true }).decode(buffer)).close();
}

async function readZipEntry(zip, entry, capture) {
  const chunks = [];
  let size = 0;
  let crc = 0;
  const stream = await zip.openReadStreamPromise(entry);
  for await (const chunk of stream) {
    size += chunk.length;
    if (size > entry.uncompressedSize || (capture && size > MAX_XML_BYTES)) throw invalidDocx();
    crc = crc32(chunk, crc);
    if (capture) chunks.push(chunk);
  }
  if (size !== entry.uncompressedSize || crc !== entry.crc32) throw invalidDocx();
  return capture ? Buffer.concat(chunks, size) : null;
}

async function validateDocx(buffer) {
  if (buffer[0] !== 0x50 || buffer[1] !== 0x4b || buffer[2] !== 3 || buffer[3] !== 4) throw invalidDocx();
  const zip = await yauzl.fromBufferPromise(buffer, { lazyEntries: true, strictFileNames: true, validateEntrySizes: true });
  try {
    if (zip.entryCount > MAX_ZIP_ENTRIES) throw invalidDocx();
    const entries = new Map();
    let total = 0;
    for await (const entry of zip.eachEntry()) {
      const name = entry.fileName;
      const segments = name.replace(/\/$/, '').split('/');
      const normalized = name.toLowerCase();
      total += entry.uncompressedSize;
      if (segments.some((part) => !part || part === '.' || part === '..' || /[:\\\x00-\x1f]/.test(part)) ||
          entries.has(normalized) || (entry.generalPurposeBitFlag & 1) || ![0, 8].includes(entry.compressionMethod) ||
          entry.uncompressedSize > MAX_ZIP_ENTRY_BYTES || total > MAX_ZIP_TOTAL_BYTES ||
          normalized.includes('vbaproject') || normalized.includes('vbadata')) throw invalidDocx();
      entries.set(normalized, entry);
    }
    const rel = entries.get(RELATIONSHIPS.toLowerCase());
    const types = entries.get(CONTENT_TYPES.toLowerCase());
    if (!rel || !types) throw invalidDocx();
    let mainPath;
    readXml(await readZipEntry(zip, rel, true), ({ uri, local, attributes }, depth) => {
      if (depth === 1 && (uri !== PACKAGE_REL_NS || local !== 'Relationships')) throw invalidDocx();
      if (depth === 2 && uri === PACKAGE_REL_NS && local === 'Relationship' && OFFICE_REL_TYPES.has(attributes.Type?.value)) {
        const target = attributes.Target?.value.replace(/^\//, '');
        if (mainPath || !target || attributes.TargetMode?.value === 'External') throw invalidDocx();
        mainPath = target;
      }
    });
    const main = mainPath && entries.get(mainPath.toLowerCase());
    if (!main || main.fileName !== mainPath || main === rel || main === types || !mainPath.endsWith('.xml')) throw invalidDocx();
    let validMainType = false;
    readXml(await readZipEntry(zip, types, true), ({ uri, local, attributes }, depth) => {
      if (depth === 1 && (uri !== CONTENT_TYPES_NS || local !== 'Types')) throw invalidDocx();
      if (depth === 2 && uri === CONTENT_TYPES_NS && local === 'Override' && attributes.PartName?.value === `/${mainPath}`) {
        if (validMainType || attributes.ContentType?.value !== MAIN_DOCUMENT_TYPE) throw invalidDocx();
        validMainType = true;
      }
    });
    if (!validMainType) throw invalidDocx();
    let body = false;
    readXml(await readZipEntry(zip, main, true), ({ uri, local }, depth) => {
      if (depth === 1 && (!WORD_NAMESPACES.has(uri) || local !== 'document')) throw invalidDocx();
      if (depth === 2 && WORD_NAMESPACES.has(uri) && local === 'body') body = true;
    });
    if (!body) throw invalidDocx();
    for (const entry of entries.values()) {
      if (entry === main || entry === rel || entry === types) continue;
      const isXml = /\.(xml|rels)$/i.test(entry.fileName);
      const contents = await readZipEntry(zip, entry, isXml);
      if (contents) readXml(contents, () => {});
    }
  } finally {
    zip.close();
  }
}

async function validateCvUpload(buffer, originalName, validatePdf) {
  const extension = cvExtension(originalName);
  if (!extension) throw cvError('UNSUPPORTED_CV_FORMAT', 415, 'Selecciona un CV en PDF, DOCX, JPG, JPEG o PNG.');
  if (!Buffer.isBuffer(buffer) || !buffer.length) throw cvError('INVALID_CV', 400, 'El archivo está vacío.');
  if (buffer.length > MAX_CV_BYTES) throw cvError('CV_TOO_LARGE', 413, 'El CV supera el límite de 5 MB.');
  const mimeType = cvTypes[extension];
  if (extension === 'pdf') {
    await validatePdf(buffer);
  } else {
    try {
      if (extension === 'docx') {
        await validateDocx(buffer);
      } else {
        const image = sharp(buffer, { failOn: 'warning', limitInputPixels: MAX_IMAGE_PIXELS });
        const meta = await image.metadata();
        if (meta.format !== (extension === 'png' ? 'png' : 'jpeg') || (meta.pages ?? 1) !== 1) throw new Error();
        await image.stats();
      }
    } catch {
      throw cvError('INVALID_CV', 400, 'El contenido del archivo está dañado o no coincide con el formato del CV.');
    }
  }
  return { extension, mimeType, originalName: safeCvName(originalName, mimeType) };
}

module.exports = { MAX_CV_BYTES, cvError, cvExtension, cvMetadataSelect, publicApplicationCv, publicCvDocument, safeCvName, supportedCvMime, validateCvUpload };
