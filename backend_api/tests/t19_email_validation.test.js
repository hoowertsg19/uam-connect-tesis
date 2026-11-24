'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');

const {
  MAX_EMAIL_LENGTH,
  INSTITUTIONAL_EMAIL_DOMAIN,
  EMAIL_INVALID_MESSAGE,
  INSTITUTIONAL_EMAIL_INVALID_MESSAGE,
  normalizeEmail,
  isValidEmail,
  isInstitutionalEmail,
} = require('../src/utils/emailValidation');

test('T19 valida sintaxis general y exige dominio institucional exacto @uamv.edu.ni para participantes', () => {
  const generalAccepted = [
    'estudiante@gmail.com',
    'egresado@outlook.com',
    'usuario@yahoo.com',
    'persona@empresa.com',
    'amlopez@uamv.edu.ni',
    '  Estudiante.UAM+pasantias@GMAIL.com  ',
    'nombre.apellido+2026@sub.mi-empresa.com.ni',
    'synthetic@example.invalid',
    'unit@example.test',
    'user@xn--ejemplo-9za.com',
  ];

  for (const email of generalAccepted) {
    assert.equal(isValidEmail(email), true, `Se esperaba válido (sintaxis general): ${email}`);
  }

  const institutionalAccepted = [
    'usuario@uamv.edu.ni',
    '  USUARIO@UAMV.EDU.NI  ',
    'ana.lopez+2026@uamv.edu.ni',
    '  Estudiante.UAM+pasantias@UAMV.EDU.NI  ',
  ];
  for (const email of institutionalAccepted) {
    assert.equal(isInstitutionalEmail(email), true, `Se esperaba válido (@uamv.edu.ni): ${email}`);
  }

  const nonInstitutionalRejected = [
    'usuario@gmail.com',
    'usuario@outlook.com',
    'usuario@yahoo.com',
    'usuario@empresa.com',
    'usuario@uamv.edu.ni.ejemplo.com',
    'usuario@sub.uamv.edu.ni',
    'usuario@uam.edu.ni',
    'usuario@uamv.edu.ni.com',
    'invalido',
    '',
    null,
  ];
  for (const email of nonInstitutionalRejected) {
    assert.equal(isInstitutionalEmail(email), false, `Se esperaba rechazado (@uamv.edu.ni): ${String(email)}`);
  }

  // Conserva alias + y puntos locales al normalizar.
  assert.equal(
    normalizeEmail('  Ana.Maria.Lopez+uam2026@UAMV.EDU.NI  '),
    'ana.maria.lopez+uam2026@uamv.edu.ni',
  );
  assert.notEqual(
    normalizeEmail('ana+uno@uamv.edu.ni'),
    normalizeEmail('ana+dos@uamv.edu.ni'),
  );
  assert.notEqual(
    normalizeEmail('a.na@uamv.edu.ni'),
    normalizeEmail('ana@uamv.edu.ni'),
  );
  assert.equal(INSTITUTIONAL_EMAIL_DOMAIN, 'uamv.edu.ni');
  assert.equal(EMAIL_INVALID_MESSAGE, 'Ingresa un correo electrónico válido al que tengas acceso.');
  assert.equal(INSTITUTIONAL_EMAIL_INVALID_MESSAGE, 'Debes utilizar tu correo institucional @uamv.edu.ni');
});

test('T19 rechaza correos vacíos, inválidos, caracteres peligrosos y longitudes excesivas', () => {
  const localOver64 = `${'a'.repeat(65)}@gmail.com`;
  const totalOver254 = `${'a'.repeat(64)}@${'b'.repeat(60)}.${'c'.repeat(60)}.${'d'.repeat(60)}.${'e'.repeat(10)}.com`;
  assert.ok(totalOver254.length > MAX_EMAIL_LENGTH);

  const rejected = [
    '',
    '   ',
    null,
    undefined,
    12345,
    'sin-arroba',
    '@gmail.com',
    'usuario@',
    'usuario@localhost',
    'usuario@127.0.0.1',
    'usuario@dominio.c',
    'usuario@dominio.123',
    'usuario@dominio..com',
    'usuario@-dominio.com',
    'usuario@dominio-.com',
    '.usuario@gmail.com',
    'usuario.@gmail.com',
    'us..er@gmail.com',
    'usuario nombre@gmail.com',
    'usuario@g mail.com',
    'usuario\n@gmail.com'.replace('\n', '\nin'),
    '<script>@gmail.com',
    'usuario@gmail.com>',
    localOver64,
    totalOver254,
  ];

  for (const email of rejected) {
    assert.equal(isValidEmail(email), false, `Se esperaba inválido: ${String(email)}`);
  }
});
