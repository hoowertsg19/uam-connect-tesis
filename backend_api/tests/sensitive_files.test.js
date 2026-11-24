'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { sensitivePath } = require('../scripts/check-sensitive-files.cjs');
test('previene datos/documentos/credenciales incluso con mayúsculas y separadores Windows', () => {
  for (const value of ['CV.pdf', 'doc/CURRICULUM.PDF', 'backend_api/.env.production', 'ENV/.env', 'private.env', 'app_movil\\android\\key.properties', 'data/personas.xlsx', 'backend_api/uploads/file.bin', 'keys/release.JKS', 'service-account-prod.json', 'outputs/report.json']) assert.equal(sensitivePath(value), true, value);
  for (const value of ['infra/.env.pilot.example', 'backend_api/.env.example', 'backend_api/prisma/migrations/20261031_fixture/migration.sql', 'src/controller.js', 'app_movil/test/cv_selection_test.dart', 'docs/PRIVACIDAD.md']) assert.equal(sensitivePath(value), false, value);
});
