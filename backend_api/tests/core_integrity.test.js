'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
// Configuración aislada: no se abre conexión ni se ejecutan migraciones.
process.env.DATABASE_URL = 'postgresql://unused:unused@127.0.0.1:1/unused';
const storage = require('../src/utils/cvStorage');

test('rechaza un PDF truncado que solo contiene la cabecera', () => {
  assert.equal(storage.isValidPdfBuffer(Buffer.from('%PDF-this is not a PDF')), false);
});

test('rechaza contenido después del marcador EOF', () => {
  assert.equal(storage.isValidPdfBuffer(Buffer.from('%PDF-1.4\n1 0 obj <<>> endobj\n%%EOF\nmalware')), false);
});

test('acepta envoltura PDF completa para validación estructural posterior', () => {
  assert.equal(storage.isValidPdfBuffer(Buffer.from('%PDF-1.4\n1 0 obj <<>> endobj\n%%EOF\n')), true);
});
