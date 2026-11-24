'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const { parse, createSchema, decisionSchema, checkRealChanges, sameProposal, nifKey } = require('../src/services/companyIdentityChanges');

const valid = { requestKey: 'c'.repeat(32), revision: 0, proposed: { companyName: 'Compañía propuesta Ñ' }, reason: 'Corrección institucional' };

test('T16 admite los tres campos críticos y reusa los formatos NIF de los clientes', () => {
  const proposed = { companyName: 'Compañi\u0301a', contactName: ' Persona de prueba ', nif: ' j0310000004340 ' };
  assert.deepEqual(parse(createSchema, { ...valid, proposed }).proposed,
    { companyName: 'Compañía', contactName: 'Persona de prueba', nif: 'J0310000004340' });
  assert.equal(parse(createSchema, { ...valid, proposed: { nif: 'abc1234567-x' } }).proposed.nif, 'ABC1234567-X');
  assert.equal(nifKey('abc1234567-x'), 'ABC1234567X');
});

test('T16 rechaza identidad ajena al trámite, contenido inválido y motivos faltantes', () => {
  for (const field of ['userId', 'ownerId', 'role', 'approvalStatus', 'website', 'sector']) {
    assert.throws(() => parse(createSchema, { ...valid, proposed: { ...valid.proposed, [field]: 'dato sin autorización' } }),
      { status: 400, code: 'IDENTITY_REQUEST_INVALID' });
  }
  for (const proposed of [{}, { nif: '1234' }, { companyName: ' ' }, { contactName: '<em>Texto</em>' }]) {
    assert.throws(() => parse(createSchema, { ...valid, proposed }), { status: 400 });
  }
  assert.throws(() => parse(createSchema, { ...valid, reason: ' ' }), { status: 400 });
  assert.throws(() => parse(decisionSchema, { decision: 'REJECTED' }), { status: 400 });
  assert.throws(() => parse(decisionSchema, { decision: 'PENDING', reason: 'Motivo' }), { status: 400 });
});

test('T16 identifica reintentos sin depender del orden y exige cambios efectivos', () => {
  assert.equal(sameProposal({ nif: 'J0310000004340', contactName: 'Persona QA' },
    { contactName: 'Persona QA', nif: 'J0310000004340' }), true);
  assert.equal(sameProposal({ contactName: 'Persona QA' }, { contactName: 'Otra persona' }), false);
  assert.throws(() => checkRealChanges({ companyName: ' Compañía ', nif: 'abc1234567-x' }, { companyName: 'Compañía' }), { status: 422 });
  assert.throws(() => checkRealChanges({ nif: 'abc1234567-x' }, { nif: 'ABC1234567-X' }), { status: 422 });
});
