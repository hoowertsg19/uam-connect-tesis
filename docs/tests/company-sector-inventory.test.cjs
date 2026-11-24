'use strict';

const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { buildCatalog, parseCatalogQuery } = require('../../backend_api/src/services/jobCatalogService');

const read = (file) => readFileSync(path.join(__dirname, '../..', file), 'utf8');
const inventory = read('docs/INVENTARIO_T02_SECTORES_EMPRESARIALES.md');
const fold = (label) => label.trim().replace(/\s+/g, ' ').normalize('NFD')
  .replace(/\p{Diacritic}/gu, '').toLowerCase();

const { sectors } = require('../../backend_api/src/constants/companySectors');

test('el catálogo T14 conserva todas las opciones del inventario histórico T02', () => {
  const rows = inventory.split(/\r?\n/).filter((line) => /^\| (Next\.js|Flutter) · /.test(line));
  const literals = new Set(rows.flatMap((line) => [...line.matchAll(/`([^`]+)`/g)].map((entry) => entry[1])));
  const active = new Set(sectors.map(({ label }) => fold(label)));
  assert.equal(literals.size, 20);
  assert.equal(new Set([...literals].map(fold)).size, 18);
  assert.ok([...literals].every((label) => active.has(fold(label))));
  assert.ok(!active.has('no labora'));
});

test('la comparación incluye los ocho sectores y mantiene No labora como situación', () => {
  const comparison = inventory.split('## Comparación con seguimiento de graduados')[1].split('## ')[0];
  const requested = [...comparison.matchAll(/^\| ([^|]+?) \|/gm)].map((entry) => entry[1]).slice(1);
  assert.deepEqual(requested, [
    'Administración pública', 'Comercio', 'Construcción', 'Enseñanza',
    'Intermediación financiera', 'Otros servicios', 'Salud', 'Transporte y almacenamiento',
  ]);
  assert.match(comparison, /\*\*No labora\*\* pertenece al estado laboral/);
  assert.match(read('app_web/tests/e2e/run-m02a-e2e.mjs'), /sector:\s*"Comercio"/);
});

test('Prisma conserva el sector como texto en empresas, vacantes y versiones', () => {
  const schema = read('backend_api/prisma/schema.prisma');
  for (const [model, type] of [['CompanyProfile', 'String'], ['Job', 'String?'], ['JobVersion', 'String?']]) {
    const body = schema.match(new RegExp(`^model ${model} \\{([\\s\\S]+?)^\\}`, 'm'))?.[1];
    assert.ok(body, model);
    const field = body.match(/^\s+sector\s+(\S+)/m);
    assert.equal(field?.[1], type, model);
  }
});

test('el catálogo vigente conserva facetas normalizadas y filtra variantes sin tilde', async () => {
  const now = new Date('2026-10-25T12:00:00Z');
  function job(id, sector, companySector) {
    return {
      id, status: 'OPEN', createdAt: now, publishedAt: now,
      companyProfile: { id: `company-${id}`, companyName: 'Empresa sintética', sector: companySector },
      currentVersion: {
        id: `version-${id}`, versionNumber: 1, title: 'Oferta sintética', sector,
        opportunityType: 'VACANCY', modality: 'REMOTE', targetCareers: [],
      },
    };
  }

  const jobs = [
    job('one', 'Educación', 'Salud'),
    job('two', 'Educacion', 'Industria'),
    job('three', null, 'Comercio'),
  ];
  const run = (query) => buildCatalog({ jobs, query: parseCatalogQuery(query), now });
  assert.deepEqual((await run({})).filters.sectors, ['Comercio', 'Educación']);
  assert.equal((await run({ sector: 'educacion' })).pagination.total, 2);
  assert.deepEqual((await run({ sector: 'Comercio' })).jobs.map(({ id }) => id), ['three']);
});
