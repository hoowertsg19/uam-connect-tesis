'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const { sectors, sectorKey, isSectorInput, companySectorLabel, sectorFacet } = require('../src/constants/companySectors');
const { buildCatalog, parseCatalogQuery } = require('../src/services/jobCatalogService');

test('T14 preserva claves únicas y añade las categorías institucionales solicitadas', () => {
  const expected = {
    'administracion-publica': 'Administración pública', comercio: 'Comercio', construccion: 'Construcción',
    ensenanza: 'Enseñanza', 'intermediacion-financiera': 'Intermediación financiera',
    'otros-servicios': 'Otros servicios', salud: 'Salud', 'transporte-y-almacenamiento': 'Transporte y almacenamiento',
  };
  assert.equal(sectors.filter((item) => item.scope === 'company').length, 22);
  assert.equal(new Set(sectors.map((item) => item.id)).size, sectors.length);
  assert.equal(new Set(sectors.map((item) => sectorKey(item.label))).size, sectors.length);
  assert.ok(sectors.every(({ id, label }) => /^[a-z]+(?:-[a-z]+)*$/.test(id) && isSectorInput(label)));
  for (const [id, label] of Object.entries(expected)) {
    assert.deepEqual(sectors.find((item) => item.id === id), { id, label, scope: 'company' });
  }
});

test('T14 normaliza solo ortografía, valida Unicode y excluye la condición laboral', () => {
  assert.equal(companySectorLabel('  INTeRMeDiaCio\u0301n   FINANCIERA  '), 'Intermediación financiera');
  assert.equal(companySectorLabel('  Estudios  & Diseño Ñ  '), 'Estudios & Diseño Ñ');
  assert.deepEqual(sectorFacet('  educación '), sectorFacet('EDUCACION'));
  for (const value of ['', '   ', '  NO  LABORA  ', 'No la\u0301bora', '\u200BEducación', 'Salud\u0000', '<>', 'a'.repeat(81)]) {
    assert.equal(isSectorInput(value), false, value);
  }
  for (const [a, b] of [['Comercio', 'Comercio y Retail'], ['Salud', 'Salud y Medicina'], ['Educación', 'Enseñanza'],
    ['Construcción', 'Construcción e Ingeniería'], ['Finanzas', 'Intermediación financiera'], ['Otros', 'Otros servicios']]) {
    assert.notEqual(sectorFacet(a).key, sectorFacet(b).key);
  }
  assert.throws(() => parseCatalogQuery({ sector: ' No labora ' }), { statusCode: 400 });
});

test('T14 los enlaces Flutter se generan a partir del mismo catálogo', () => {
  const source = readFileSync(path.resolve(__dirname, '../../app_movil/lib/core/constants/company_sector_links.dart'), 'utf8');
  assert.deepEqual([...source.matchAll(/^  '(.+)',$/gm)].map((m) => m[1]), sectors.map((item) => item.label));
});

test('T14 las facetas incluyen el sector de respaldo, mantienen categorías distintas y conservan la vacante original', async () => {
  const now = new Date('2026-11-20T10:00:00Z');
  const jobs = [
    ['one', 'Educacion', 'Industria'], ['two', 'Educación', 'Industria'],
    ['three', null, 'Comercio'], ['four', null, 'Comercio y Retail'],
    ['five', 'Transporte y almacenamiento', 'Salud'], ['six', 'No labora', 'Otros'],
  ].map(([id, sector, companySector]) => ({
    id, sector, status: 'OPEN', title: id, createdAt: now, publishedAt: now,
    companyProfile: { id: 'c-' + id, sector: companySector },
  }));
  const run = (sector) => buildCatalog({ jobs, query: parseCatalogQuery(sector ? { sector } : {}), now });
  assert.deepEqual((await run()).filters.sectors, ['Comercio', 'Comercio y Retail', 'Educación', 'Transporte y almacenamiento']);
  assert.deepEqual((await run('COMERCIO')).jobs.map(({ id }) => id), ['three']);
  assert.deepEqual((await run('comercio y retail')).jobs.map(({ id }) => id), ['four']);
  assert.deepEqual((await run('eduCaCion')).jobs.map(({ sector }) => sector), ['Educacion', 'Educación']);
  assert.deepEqual((await run('transporte y almacenamiento')).jobs.map(({ id }) => id), ['five']);
});
