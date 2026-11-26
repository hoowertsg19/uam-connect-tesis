'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const { editableFields, parseProfilePatch, profileChanges, profileRevision } = require('../src/services/companyProfilePolicy');

test('T15 la política solo admite datos ordinarios y rechaza operaciones mixtas', () => {
  assert.deepEqual(editableFields, ['phone', 'recruiterAcademicLevel', 'recruiterJobTitle', 'corporatePhone', 'phoneExtension', 'sector', 'location', 'officeAddress', 'description', 'website']);
  for (const field of ['companyName', 'nif', 'contactName', 'email', 'approvalStatus', 'userId', 'companyProfileId', 'role', 'profilePictureUrl']) {
    const result = parseProfilePatch({ description: 'No debe aplicarse', [field]: 'fixture' });
    assert.equal(result.error.status, 403);
    assert.deepEqual(result.error.fields, [field]);
    assert.equal(result.changes, undefined);
  }
  assert.equal(parseProfilePatch(JSON.parse('{"__proto__":{"fixture":true},"description":"QA"}')).error.status, 400);
  assert.equal(parseProfilePatch({}).error.status, 400);
  assert.equal(parseProfilePatch(null).error.status, 400);
});

test('T15 valida Unicode, teléfono, texto plano, URL y semántica parcial', () => {
  assert.deepEqual(parseProfilePatch({
    location: ' Leo\u0301n ', phone: '+505 (8888) 7777', description: ' Área técnica\r\nEquipo QA ',
    officeAddress: ' Edificio Ñ ', website: ' https://ejemplo.invalid/acceso ',
  }).changes, {
    location: 'León', phone: '+505 (8888) 7777', description: 'Área técnica\nEquipo QA',
    officeAddress: 'Edificio Ñ', website: 'https://ejemplo.invalid/acceso',
  });
  assert.deepEqual(parseProfilePatch({ website: null, description: '   ' }).changes, { website: null, description: null });
  for (const [key, value] of [['phone', 'ABC99999'], ['officeAddress', ' '], ['location', null], ['sector', null],
    ['description', 'a'.repeat(1001)], ['description', '<script>alert(1)</script>'],
    ['website', 'javascript:alert(1)'], ['website', 'https://user:password@example.invalid/'], ['website', 'https://foo invalid']]) {
    const result = parseProfilePatch({ [key]: value });
    assert.deepEqual(result.error.fields, [key]);
  }
});

test('T15 conserva etiquetas históricas y normaliza únicamente cambios nuevos de T14', () => {
  const old = { sector: 'Construccion e Ingenieria', description: 'Histórico' };
  assert.deepEqual(profileChanges(old, { sector: 'Construcción e Ingeniería' }).changes, {});
  assert.deepEqual(profileChanges(old, { sector: '  ENSEÑANZA ' }).changes, { sector: 'Enseñanza' });
  assert.deepEqual(profileChanges(old, { sector: 'Laboratorio & diseño Ñ' }).changes, { sector: 'Laboratorio & diseño Ñ' });
  assert.equal(profileChanges(old, { sector: 'No labora', description: 'Rechazado' }).error.status, 400);
});

test('T15 la revisión rechaza omisiones, decimales y encabezados múltiples', () => {
  for (const invalid of [undefined, '', '00', '-1', '1.0', '1, 2', '2147483648']) {
    assert.equal(profileRevision(invalid), null);
  }
  assert.equal(profileRevision('0'), 0);
  assert.equal(profileRevision('48'), 48);
});
