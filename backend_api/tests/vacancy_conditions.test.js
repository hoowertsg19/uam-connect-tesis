'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const prismaPath = require.resolve('../src/config/prisma');
require.cache[prismaPath] = { id: prismaPath, filename: prismaPath, loaded: true, exports: {} };
const { sanitizeVacancyPayload, mergeJobWithPayload } = require('../src/services/vacancyService');
const valid = () => ({title:'Vacante',description:'Descripción',requirements:'Requisitos',opportunityType:'VACANCY',modality:'REMOTE',targetCareers:['Sistemas'],schedule:'Medio tiempo',contactDetails:'rrhh@ejemplo.com',benefitsConditions:'Seguro médico'});
test('rechaza marcadores históricos al enviar a revisión, sin reemplazar contacto con correo privado', () => {
 for (const field of ['schedule','contactDetails','benefitsConditions']) {
  for (const value of ['No especificado','No definido','  no ESPECIFICADO  ']) {
   assert.throws(() => sanitizeVacancyPayload({...valid(), [field]:value}, {companyEmail:'privado@example.com'}), { statusCode:400 });
  }
 }
 assert.throws(() => sanitizeVacancyPayload({...valid(), contactDetails:''}, {companyEmail:'privado@example.com'}), {code:'MISSING_CONTACT_DETAILS'});
});
test('permite borrador incompleto conservando contacto explícito', () => {
 assert.equal(sanitizeVacancyPayload({...valid(),contactDetails:''}, {isDraft:true}).contactDetails, null);
 assert.equal(sanitizeVacancyPayload(valid()).contactDetails,'rrhh@ejemplo.com');
});

test('rechaza capacidad explícita inválida tanto en borrador como en revisión', () => {
  for (const isDraft of [true, false]) {
    for (const field of ['slotsAvailable', 'applicationLimit']) {
      for (const value of [null, 0, -1, 1.6, '2.25', '', 'texto', Infinity, true]) {
        assert.throws(() => sanitizeVacancyPayload({ ...valid(), [field]: value }, { isDraft }), { statusCode: 400 });
      }
    }
    for (const patch of [{ slotsAvailable: 5, applicationLimit: 2 }, { slotsAvailable: 101 }, { applicationLimit: 501 }]) {
      assert.throws(() => sanitizeVacancyPayload({ ...valid(), ...patch }, { isDraft }), { statusCode: 400 });
    }
  }
  assert.equal(sanitizeVacancyPayload({ ...valid(), slotsAvailable: '100' }).applicationLimit, 500);
  assert.equal(sanitizeVacancyPayload({ ...valid(), slotsAvailable: '5', applicationLimit: '5' }).slotsAvailable, 5);
});

test('distingue omisión y borrado de requisitos y ubicación al editar', () => {
  const original = { ...valid(), location: 'Sede opcional', slotsAvailable: 2, applicationLimit: 2 };
  assert.equal(sanitizeVacancyPayload(mergeJobWithPayload(original)).location, 'Sede opcional');
  const edited = mergeJobWithPayload(original, { location: null, requirements: null });
  assert.equal(sanitizeVacancyPayload(edited, { isDraft: true }).requirements, null);
  assert.equal(sanitizeVacancyPayload(edited, { isDraft: true }).location, null);
  assert.throws(() => sanitizeVacancyPayload(edited), { code: 'MISSING_MANDATORY_P2_FIELDS' });
  assert.throws(() => sanitizeVacancyPayload(mergeJobWithPayload(original, { applicationLimit: null }), { isDraft: true }), { statusCode: 400 });
  assert.equal(sanitizeVacancyPayload({ ...valid(), location: null }).location, null);
});
