'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { localPostgres } = require('../src/config/localPostgres');

test('el perfil DPAPI local queda fuera de los procesos con bases sintéticas', () => {
  assert.equal(localPostgres('runtime', { NODE_ENV: 'test' }), null);
  assert.equal(localPostgres('worker', { RUN_DATABASE_TESTS: '1' }), null);
  assert.throws(() => localPostgres('unknown'), /UAM_LOCAL_POSTGRES_PURPOSE_INVALID/);
});

test('un perfil local configurado falla si no puede recuperar la credencial', { skip: process.platform !== 'win32' }, async (t) => {
  const storage = await fs.mkdtemp(path.join(os.tmpdir(), 'uam-local-postgres-test-'));
  t.after(() => fs.rm(storage, { recursive: true, force: true }));
  const root = path.join(storage, 'UAMConnect');
  await fs.mkdir(root);
  const env = { LOCALAPPDATA: storage, SystemRoot: process.env.SystemRoot, DATABASE_URL: 'postgresql://placeholder@127.0.0.1:5432/bolsa_trabajo' };
  assert.equal(localPostgres('runtime', env), null);
  await fs.writeFile(path.join(root, 'postgres-local.json'), JSON.stringify({ vaultDirectory: 'missing-local-vault' }));
  assert.equal(localPostgres('runtime', { ...env, DATABASE_URL: 'postgresql://placeholder@127.0.0.1:5432/uam_test_roles' }), null);
  assert.throws(() => localPostgres('worker', env), /UAM_LOCAL_POSTGRES_CREDENTIAL_UNAVAILABLE/);
});
