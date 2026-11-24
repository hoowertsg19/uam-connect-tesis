'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const { nextStatus } = require('../src/services/internshipService');

test('el ciclo de pasantía libera una reserva solo al completar o cancelar', () => {
  assert.equal(nextStatus('ACCEPTED_PENDING_START', 'START'), 'ACTIVE');
  assert.equal(nextStatus('ACTIVE', 'COMPLETE'), 'COMPLETED');
  assert.equal(nextStatus('ACCEPTED_PENDING_START', 'CANCEL'), 'CANCELLED');
  assert.equal(nextStatus('ACTIVE', 'CANCEL'), 'CANCELLED');
  assert.throws(() => nextStatus('ACCEPTED_PENDING_START', 'COMPLETE'), { statusCode: 409 });
  assert.throws(() => nextStatus('COMPLETED', 'CANCEL'), { statusCode: 409 });
});
