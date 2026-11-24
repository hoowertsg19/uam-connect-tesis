'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const { Writable } = require('node:stream');
const { enhanceJobDescription } = require('../src/services/aiService');
const { uploadToCloudinary } = require('../src/utils/cloudinaryUploader');
const cloudinary = require('../src/config/cloudinary');
const { logFailure } = require('../src/utils/logFailure');
const { replaceCredentials } = require('../scripts/apply-sec01-providers.cjs');

const fixture = 'provider-fixture-must-not-leave-the-service';

test('instalar una credencial conserva los demás campos, comentarios y finales de línea', () => {
  const before = '# Configuración sintética\r\nDATABASE_URL=example\r\nSMTP_PASS="fixture-old"  # ejemplo\r\nGEMINI_API_KEY=fixture-model\r\n';
  assert.equal(replaceCredentials(before, { SMTP_PASS: 'fixture-new' }),
    before.replace('"fixture-old"', 'fixture-new'));
  assert.throws(() => replaceCredentials(before, { SMTP_PASS: 'fixture-old' }), /SEC01_REPLACEMENT_REJECTED/);
  assert.throws(() => replaceCredentials(before + 'SMTP_PASS=fixture-dual\r\n', { SMTP_PASS: 'fixture-new' }),
    /SEC01_CONFIGURATION_AMBIGUOUS/);
});

test('la respuesta de error de Ollama no sale del servicio', async (t) => {
  const previous = { AI_PROVIDER: process.env.AI_PROVIDER, AI_EXTERNAL_ENABLED: process.env.AI_EXTERNAL_ENABLED };
  process.env.AI_PROVIDER = 'ollama';
  process.env.AI_EXTERNAL_ENABLED = 'true';
  t.after(() => {
    for (const [name, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  });
  t.mock.method(globalThis, 'fetch', async () => new Response(fixture, { status: 502 }));

  await assert.rejects(enhanceJobDescription('Descripción sintética de una vacante de pruebas.'), (error) => {
    assert.equal(error.statusCode, 502);
    assert.doesNotMatch(error.message, new RegExp(fixture));
    return true;
  });
});

test('Cloudinary oculta detalles tanto del callback como del stream', async (t) => {
  const failure = new Error(fixture);
  for (const viaStream of [false, true]) {
    const stub = t.mock.method(cloudinary.uploader, 'upload_stream', (_options, callback) => new Writable({
      write(_chunk, _encoding, done) {
        if (viaStream) return done(failure);
        callback(failure);
        done();
      },
    }));
    try {
      await assert.rejects(uploadToCloudinary(Buffer.from('synthetic')), {
        message: 'No se pudo subir la imagen al proveedor.',
      });
    } finally {
      stub.mock.restore();
    }
  }
});

test('los diagnósticos conservan códigos conocidos y excluyen mensajes y códigos arbitrarios', (t) => {
  const log = t.mock.method(console, 'error', () => {});
  logFailure('Prueba', Object.assign(new Error(fixture), { code: fixture }));
  logFailure('Prueba', Object.assign(new Error(fixture), { code: 'P2002' }));

  assert.deepEqual(log.mock.calls.map((call) => call.arguments), [
    ['Prueba', 'OPERATION_FAILED'],
    ['Prueba', 'P2002'],
  ]);
});
