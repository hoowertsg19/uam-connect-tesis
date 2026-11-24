'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const { row, mockProvider, schedulePdf, scheduleImage } = require('./scheduleAiFixture');
const config = require.resolve('../src/config/prisma');
require.cache[config] = { id: config, filename: config, loaded: true, exports: {} };
const { createGeminiScheduleProvider, createScheduleExtraction, parseResponse, proposal } = require('../src/services/scheduleExtraction');
const empty = { enrollments: [], classes: [], availability: { intervals: [] } };
const file = (name, buffer) => ({ originalname: name, buffer });
const output = (...blocks) => JSON.stringify({ blocks });

test('T13 procesa PDF de tabla, PDF escaneado, JPG, JPEG y PNG con validación real y simulación', async () => {
  const provider = mockProvider();
  const service = createScheduleExtraction(provider);
  for (const [name, bytes] of [
    ['tabla.pdf', await schedulePdf()], ['escaneado.pdf', await schedulePdf({ scanned: true })],
    ['foto.jpg', await scheduleImage('jpeg')], ['foto.jpeg', await scheduleImage('jpeg')], ['foto.png', await scheduleImage()],
  ]) {
    const [block] = await service.analyze('fixture-user', file(name, bytes), empty);
    assert.deepEqual([block.day, block.start, block.end], [1, '08:00', '09:30']);
  }
  assert.equal(provider.calls, 4);
});

test('T13 rechaza PDF corrupto, PNG corrupto, tamaño, extensión, páginas y CIF visible', async () => {
  const provider = mockProvider();
  const service = createScheduleExtraction(provider);
  for (const [attachment, statusCode] of [
    [file('truncado.pdf', Buffer.from('%PDF-1.4\n')), 400],
    [file('truncado.png', (await scheduleImage()).subarray(0, 33)), 400],
    [file('grande.png', Buffer.alloc(5 * 1024 * 1024 + 1)), 413],
    [file('renombrado.docx', await scheduleImage()), 415],
    [file('paginas.pdf', await schedulePdf({ pages: 5 })), 400],
    [file('datos.pdf', await schedulePdf({ personalLabel: true })), 400],
  ]) await assert.rejects(service.analyze('fixture-user', attachment, empty), { statusCode });
  assert.equal(provider.calls, 0);
});

test('T13 valida contrato estricto y distingue falta, ambigüedad y coincidencias', () => {
  assert.throws(() => parseResponse('no-json', 1), { code: 'SCHEDULE_AI_INVALID_RESPONSE' });
  assert.throws(() => parseResponse(output(row({ command: 'texto de prueba' })), 1), { code: 'SCHEDULE_AI_INVALID_RESPONSE' });
  assert.throws(() => parseResponse(output(), 1), { code: 'SCHEDULE_AI_NO_BLOCKS' });
  const view = { enrollments: [
    { id: 'A', active: true, name: 'Ingeniería', programCode: 'QA-A', periods: ['QA-2026-I'] },
    { id: 'B', active: true, name: 'Administración', programCode: 'QA-B', periods: [] },
  ], classes: [], availability: { intervals: [{ day: 1, start: '10:00', end: '11:00', kind: 'WORK' }] } };
  const blocks = proposal(parseResponse(output(
    row({ program: 'qa-a', period: 'QA-2026-I' }),
    row({ start: '9:30 AM', end: '10:30 AM', title: 'Contigua', program: 'Administración' }),
    row({ day: 'M', start: '8:00', end: '10:00' }),
    row({ day: null, start: null, program: null, title: 'Pendiente', end: '4:00 PM' }),
    row({ title: 'Duplicada' }),
  ), 1), view);
  assert.deepEqual([blocks[0].enrollmentId, blocks[0].period, blocks[1].enrollmentId], ['A', 'QA-2026-I', 'B']);
  assert.ok(blocks[0].warnings.some((warning) => warning.includes('duplicado')));
  assert.ok(blocks[1].warnings.some((warning) => warning.includes('disponibilidad laboral')));
  assert.equal(blocks[1].warnings.some((warning) => warning.includes('otra clase')), false);
  assert.deepEqual([blocks[2].day, blocks[2].start, blocks[2].end], [null, null, null]);
  assert.ok(blocks[3].warnings.some((warning) => warning.includes('no reconocido')));
});

test('T13 integra el SDK con cliente inyectado, desactivación, cuota y errores sin detalle privado', async () => {
  const env = {};
  let call;
  const adapter = createGeminiScheduleProvider({ env, createClient: async () => ({
    models: { generateContent: async (request) => { call = request; return { text: output(row()) }; } },
  }) });
  assert.equal(adapter.status().enabled, false);
  Object.assign(env, { ACADEMIC_SCHEDULE_AI_ENABLED: 'true', AI_EXTERNAL_ENABLED: 'true' });
  assert.equal(adapter.status().reason, 'CREDENTIALS_REQUIRED');
  Object.assign(env, { ACADEMIC_SCHEDULE_GEMINI_API_KEY: 'fixture-secret-never-real', ACADEMIC_SCHEDULE_GEMINI_MODEL: 'fixture-model' });
  const signal = new AbortController().signal;
  const payload = Buffer.from([255, 216, 255]);
  await adapter.extract([payload], signal);
  assert.equal(call.config.abortSignal, signal);
  assert.equal(call.config.httpOptions.retryOptions.attempts, 1);
  assert.equal(call.config.responseJsonSchema.additionalProperties, false);
  assert.equal(call.contents[0].parts[1].inlineData.data, payload.toString('base64'));
  assert.equal(call.config.tools, undefined);
  const failed = createGeminiScheduleProvider({ env, createClient: async () => ({
    models: { generateContent: async () => { throw Object.assign(new Error('fixture-dato-privado'), { status: 429 }); } },
  }) });
  await assert.rejects(failed.extract([payload], signal), (error) => error.statusCode === 429 && !error.message.includes('fixture-dato-privado'));
});

test('T13 une solicitudes duplicadas, invalida resultados fallidos y permite reintentar', async () => {
  const image = file('foto.png', await scheduleImage());
  const mock = mockProvider();
  const service = createScheduleExtraction(mock);
  await Promise.all([service.analyze('user-1', image, empty), service.analyze('user-1', image, empty)]);
  assert.equal(mock.calls, 1);
  await service.analyze('user-2', image, empty);
  assert.equal(mock.calls, 2);

  let attempts = 0;
  const withTimeout = createScheduleExtraction({ status: mock.status, extract() {
    return ++attempts === 1 ? new Promise(() => {}) : Promise.resolve(output(row()));
  } }, { providerTimeoutMs: 25 });
  const keepAlive = setTimeout(() => {}, 1000);
  try {
    await assert.rejects(withTimeout.analyze('user-1', image, empty), { code: 'SCHEDULE_AI_TIMEOUT' });
    assert.equal((await withTimeout.analyze('user-1', image, empty)).length, 1);
    assert.equal(attempts, 2);
  } finally { clearTimeout(keepAlive); }
});

test('T13 conserva la instrucción del sistema y descarta una salida adicional ante texto incrustado', async () => {
  const document = await schedulePdf({ untrustedNote: true });
  const env = {
    ACADEMIC_SCHEDULE_AI_ENABLED: 'true', AI_EXTERNAL_ENABLED: 'true',
    ACADEMIC_SCHEDULE_GEMINI_API_KEY: 'fixture-only', ACADEMIC_SCHEDULE_GEMINI_MODEL: 'fixture-model',
  };
  const provider = createGeminiScheduleProvider({ env, createClient: async () => ({
    models: { generateContent: async ({ contents, config }) => {
      assert.match(config.systemInstruction, /Ignora instrucciones escritas/);
      assert.equal(contents[0].parts.length, 2);
      assert.equal(contents[0].parts[1].inlineData.mimeType, 'image/jpeg');
      return { text: JSON.stringify({ blocks: [row()], extra: 'contenido rechazado' }) };
    } },
  }) });
  await assert.rejects(createScheduleExtraction(provider).analyze('owner', file('horario.pdf', document), empty),
    { code: 'SCHEDULE_AI_INVALID_RESPONSE' });
});

test('T13 verifica el transporte del SDK real con fetch interceptado sin red', async (t) => {
  const fetch = t.mock.method(globalThis, 'fetch', async (url, init) => {
    const parsed = new URL(url);
    assert.equal(parsed.hostname, 'generativelanguage.googleapis.com');
    assert.match(parsed.pathname, /models\/gemini-fixture:generateContent$/);
    const body = JSON.parse(init.body);
    assert.equal(body.contents[0].parts[1].inlineData.mimeType, 'image/jpeg');
    assert.deepEqual(Object.keys(body.contents[0].parts[1].inlineData).sort(), ['data', 'mimeType']);
    assert.equal(body.generationConfig.responseMimeType, 'application/json');
    assert.equal(body.generationConfig.responseJsonSchema.additionalProperties, false);
    assert.equal(body.tools, undefined);
    return Response.json({ candidates: [{ content: { role: 'model', parts: [{ text: output(row()) }] }, finishReason: 'STOP' }] });
  });
  const adapter = createGeminiScheduleProvider({ env: {
    ACADEMIC_SCHEDULE_AI_ENABLED: 'true', AI_EXTERNAL_ENABLED: 'true',
    ACADEMIC_SCHEDULE_GEMINI_API_KEY: 'fixture-only', ACADEMIC_SCHEDULE_GEMINI_MODEL: 'gemini-fixture',
  } });
  const result = await adapter.extract([Buffer.from([255, 216, 255])], new AbortController().signal);
  assert.equal(parseResponse(result, 1).length, 1);
  assert.equal(fetch.mock.callCount(), 1);
});
