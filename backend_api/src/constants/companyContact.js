'use strict';

const { z } = require('zod');

const academicLevels = [
  'SECONDARY', 'HIGHER_TECHNICAL', 'UNIVERSITY_IN_PROGRESS', 'BACHELOR_ENGINEERING',
  'SPECIALIZATION', 'MASTERS', 'DOCTORATE', 'OTHER',
];

const academicLevel = z.enum(academicLevels, { error: 'Selecciona un nivel académico válido.' });

function contactPhone(label) {
  const message = label + ': ingresa de 7 a 15 dígitos con prefijo opcional.';
  return z.string({ error: message }).trim().max(20, message).refine(
    value => /^\+?[0-9 ().-]+$/.test(value) && /^\d{7,15}$/.test(value.replace(/\D/g, '')),
    message,
  );
}

const phoneExtension = z.string({ error: 'La extensión debe ser texto.' }).trim().refine(
  value => value === '' || /^[0-9]{1,10}$/.test(value),
  'La extensión debe contener de 1 a 10 dígitos.',
).transform(value => value || null).nullable();

module.exports = { academicLevel, contactPhone, phoneExtension };
