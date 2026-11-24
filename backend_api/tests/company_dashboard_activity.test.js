'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const { createCompanyDashboardActivity } = require('../src/services/companyDashboardActivity');

function response() {
  return {
    statusCode: 200,
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
  };
}

test('la actividad semanal obtiene el perfil autenticado y parametriza solo su ID', async () => {
  const days = [{ date: '2026-11-19', count: 2 }];
  const db = {
    companyProfile: {
      async findUnique(options) {
        assert.deepEqual(options, { where: { userId: 'user-a' }, select: { id: true } });
        return { id: 'company-a' };
      },
    },
    async $queryRaw(_sql, ...params) {
      assert.deepEqual(params, ['company-a']);
      return days;
    },
  };
  const result = response();
  await createCompanyDashboardActivity(db)({
    user: { userId: 'user-a' },
    query: { companyProfileId: 'company-b' },
  }, result);
  assert.equal(result.statusCode, 200);
  assert.deepEqual(result.body, { success: true, data: { days } });
});

test('sin perfil empresarial responde 404 sin consultar postulaciones', async () => {
  const result = response();
  const handler = createCompanyDashboardActivity({
    companyProfile: { async findUnique() { return null; } },
    async $queryRaw() { assert.fail('La consulta requiere un perfil autenticado'); },
  });
  await handler({ user: { id: 'missing-company' } }, result);
  assert.equal(result.statusCode, 404);
  assert.equal(result.body.success, false);
});

test('si PostgreSQL falla, devuelve un error y no fabrica días sin actividad', async (t) => {
  t.mock.method(console, 'error', () => {});
  const result = response();
  const handler = createCompanyDashboardActivity({
    companyProfile: { async findUnique() { return { id: 'company-a' }; } },
    async $queryRaw() { throw new Error('synthetic database error'); },
  });
  await handler({ user: { id: 'user-a' } }, result);
  assert.equal(result.statusCode, 500);
  assert.deepEqual(result.body, { success: false, message: 'No pudimos obtener la actividad semanal.' });
});
