'use strict';

const assert = require('node:assert/strict');
const http = require('node:http');
const { before, after, test } = require('node:test');
const express = require('express');

process.env.PRIVATE_PERSONAL_PROFILE_ENABLED = 'false';
const dbPath = require.resolve('../src/config/prisma');
require.cache[dbPath] = { exports: {} };
const { registrationAvailability } = require('../src/controllers/personalProfileController');
delete require.cache[dbPath];
const app = express();
app.get('/api/auth/register/student/personal-information', registrationAvailability);
app.get('/api/test-search', (req, res) => res.json(req.query));

// Aislamos el arranque y conservamos el enrutador y el controlador reales.
const appPath = require.resolve('../src/index');
require.cache[appPath] = { exports: app };
const entry = require('../api/uam-entry');
delete require.cache[appPath];

function withVercelQuery(req, eager) {
  const original = req.url;
  Object.defineProperty(req, 'query', {
    configurable: true,
    enumerable: true,
    get() {
      const params = new URL(original, 'http://localhost').searchParams;
      const query = Object.fromEntries([...new Set(params.keys())].map(key => {
        const values = params.getAll(key);
        return [key, values.length === 1 ? values[0] : values];
      }));
      Object.defineProperty(req, 'query', { configurable: true, enumerable: true, writable: true, value: query });
      return query;
    },
  });
  if (eager) void req.query;
}

let server;
let origin;
before(async () => {
  server = http.createServer((req, res) => {
    const mode = req.headers['x-test-query'];
    if (mode !== 'express') withVercelQuery(req, mode === 'eager');
    return entry(req, res);
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  origin = 'http://127.0.0.1:' + server.address().port;
});
after(() => server?.close());

const availability = '/api/uam-entry?__uam_path=auth/register/student/personal-information';
test('availability ignores only Vercel routing keys', async () => {
  for (const mode of ['lazy', 'eager', 'express']) {
    const response = await fetch(origin + availability + '&__uam_route=internal', { headers: { 'x-test-query': mode } });
    assert.equal(response.status, 200, mode);
    assert.deepEqual(await response.json(), { success: true, data: { enabled: false } });
  }
});
test('strict routes still reject unknown parameters', async () => {
  const response = await fetch(origin + availability + '&unknown=1');
  assert.equal(response.status, 400);
  assert.equal((await response.json()).code, 'PERSONAL_PROFILE_INVALID');
});
test('search values, filters and duplicate keys survive for direct and rewritten requests', async () => {
  for (const path of ['/api/test-search?', '/api/uam-entry?__uam_path=test-search&']) {
    const response = await fetch(origin + path + 'search=A%2BB+%C3%81&role=STUDENT&role=ALUMNI&page=2&__uam_route=internal');
    assert.deepEqual(await response.json(), { search: 'A+B Á', role: ['STUDENT', 'ALUMNI'], page: '2' });
  }
});
test('ambiguous and normalized traversal mappings remain unavailable', async () => {
  for (const mapping of ['test-search&__uam_path=test-search', '%2E%2E%2Fapi%2Ftest-search', '%252e%252e%2Fapi%2Ftest-search']) {
    assert.equal((await fetch(origin + '/api/uam-entry?__uam_path=' + mapping)).status, 404);
  }
});
