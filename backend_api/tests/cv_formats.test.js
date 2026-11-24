'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const JSZip = require('jszip');
const { MAX_CV_BYTES, validateCvUpload, safeCvName, publicCvDocument } = require('../src/utils/cvFormats');
const prismaPath = require.resolve('../src/config/prisma');
require.cache[prismaPath] = { id: prismaPath, filename: prismaPath, loaded: true, exports: {} };
const { validatePdfStructure } = require('../src/utils/cvStorage');
const { makeCvFixtures } = require('./cvFormatFixtures');

test('T11 clasifica por contenido y normaliza los cinco nombres admitidos', async () => {
  for (const [name, mimeType, buffer] of await makeCvFixtures()) {
    assert.deepEqual(await validateCvUpload(buffer, name, validatePdfStructure), { extension: name.split('.')[1], mimeType, originalName: name });
  }
});

test('T11 rechaza archivos corruptos, extensiones incompatibles, vacíos y tamaño excesivo', async () => {
  const [pdf, , jpg, , png] = await makeCvFixtures();
  const zip = new JSZip();
  zip.file('document.xml', '<document>Fixture</document>');
  const invalidDocx = await zip.generateAsync({ type: 'nodebuffer' });
  for (const [name, bytes] of [
    ['falso.png', pdf[2]], ['falso.docx', invalidDocx], ['truncado.jpg', jpg[2].subarray(0, -8)],
    ['truncado.png', png[2].subarray(0, 33)], ['vacio.pdf', Buffer.alloc(0)],
  ]) {
    await assert.rejects(validateCvUpload(bytes, name, validatePdfStructure), { statusCode: 400 });
  }
  await assert.rejects(validateCvUpload(Buffer.from('%PDF-1.4\nstartxref\n9\n%%EOF\n'), 'estructura.pdf', validatePdfStructure), { code: 'INVALID_PDF_STRUCTURE' });
  for (const ext of ['doc', 'svg', 'html', 'exe', 'zip']) {
    await assert.rejects(validateCvUpload(pdf[2], `falso.${ext}`, validatePdfStructure), { statusCode: 415 });
  }
  await assert.rejects(validateCvUpload(Buffer.alloc(MAX_CV_BYTES + 1), 'grande.png', validatePdfStructure), { statusCode: 413 });
});

test('T11 limita metadatos visibles y normaliza rutas y caracteres de control', () => {
  assert.equal(safeCvName('C:\\archivo\\A"\r\n raro.jpeg', 'image/jpeg'), 'A raro.jpeg');
  const metadata = publicCvDocument({ originalName: 'CV.pdf', mimeType: 'application/pdf', storageKey: 'private' });
  assert.equal(metadata.originalName, 'CV.pdf');
  assert.equal(metadata.downloadAvailable, true);
  assert.equal(Object.hasOwn(metadata, 'storageKey'), false);
});
