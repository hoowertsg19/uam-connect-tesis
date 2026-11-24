'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const { parseResult, checkHiringDate, publicResult } = require('../src/services/internshipEmployment');

test('distingue resultado pendiente, contratación y no contratación', () => {
  assert.equal(publicResult(null), null);
  assert.deepEqual(parseResult({ status: 'NOT_HIRED' }), { status: 'NOT_HIRED', hiredOn: null, position: null });
  assert.throws(() => parseResult({ status: 'NOT_HIRED', hiredOn: '2026-10-09' }));
  assert.throws(() => parseResult({ status: 'HIRED' }));
  assert.throws(() => parseResult({ status: 'HIRED', hiredOn: '2026-02-30' }));
  assert.deepEqual(parseResult({ status: 'HIRED', hiredOn: '2026-10-10', position: ' Analista ' }), {
    status: 'HIRED', hiredOn: '2026-10-10', position: 'Analista',
  });
});

test('la fecha laboral usa el día de Nicaragua y el intervalo del compromiso finalizado', () => {
  const ended = new Date('2026-10-10T03:00:00Z');
  const now = new Date('2026-10-12T03:00:00Z');
  assert.doesNotThrow(() => checkHiringDate('2026-10-09', ended, now));
  assert.throws(() => checkHiringDate('2026-10-08', ended, now), { code: 'INVALID_HIRING_DATE' });
  assert.throws(() => checkHiringDate('2026-10-12', ended, now), { code: 'INVALID_HIRING_DATE' });
});
