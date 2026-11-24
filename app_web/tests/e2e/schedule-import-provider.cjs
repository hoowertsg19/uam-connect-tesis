'use strict';

// Este módulo se precarga en el proceso CommonJS de Express.
/* eslint-disable @typescript-eslint/no-require-imports */

const assert = require('node:assert/strict');
const { row, mockProvider } = require('../../../backend_api/tests/scheduleAiFixture');
assert.equal(process.env.NODE_ENV, 'test');
const database = new URL(process.env.DATABASE_URL);
assert.equal(database.hostname, '127.0.0.1');
assert.equal(database.username, 't13_owner');
assert.ok(database.port && database.port !== '5432');
assert.match(database.pathname, /^\/uam_test_m02a_[a-f0-9]+$/);

const controller = require('../../../backend_api/src/controllers/scheduleExtractionController');
Object.assign(controller, controller.createScheduleExtractionController({
  provider: mockProvider([row({ start: '8:00', end: '9:30', title: 'Asignatura de la propuesta' })]),
}));
