'use strict';
// Pruebas locales en una base nueva y desechable. Nunca imprime la configuración.
const { Client } = require('pg');
const { spawnSync } = require('node:child_process');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
if (!process.env.DATABASE_URL) require('dotenv').config({ path: process.env.DOTENV_CONFIG_PATH, quiet: true });
const root = path.resolve(__dirname, '..');
const redact = text => String(text || '').replace(/postgres(?:ql)?:\/\/[^\s'"<>]+/gi, '[conexión de pruebas]');
async function main() {
  if (!process.env.DATABASE_URL) throw new Error('LOCAL_DATABASE_REQUIRED');
  const target = new URL(process.env.DATABASE_URL);
  if (!['localhost', '127.0.0.1', '[::1]'].includes(target.hostname)) throw new Error('LOCAL_DATABASE_REQUIRED');
  const name = `uam_test_community_${crypto.randomBytes(5).toString('hex')}`;
  if (!/^uam_test_community_[a-f0-9]{10}$/.test(name) || target.pathname === '/' + name) throw new Error('INVALID_TEST_DATABASE');
  const admin = new Client({ connectionString: target.href });
  try {
    await admin.connect();
    const env = { ...process.env, ...require('./test-privacy-env.cjs'), NODE_ENV: 'test', OTP_SECRET: crypto.randomBytes(32).toString('hex'), MAIL_MODE: 'disabled', AI_EXTERNAL_ENABLED: 'false', AI_MATCH_ENABLED: 'false',
      DATABASE_URL: target.href, TEST_DATABASE_URL: target.href, RUN_DATABASE_TESTS: '1', DOTENV_CONFIG_PATH: path.join(root, '.env.test-does-not-exist'), DOTENV_CONFIG_QUIET: 'true', JWT_SECRET: 'isolated-test-only-key-with-at-least-32-characters' };
    for (const key of Object.keys(env)) if (/^(SMTP_|CLOUDINARY_|GEMINI_|OPENAI_|OLLAMA_|R2_|IMAGE_STORAGE_PROVIDER$|FIREBASE_|FCM_|SUPABASE_|PRIVATE_PERSONAL_PROFILE_|AI_API_KEY$|MAIL_FROM$)/.test(key)) delete env[key];
    const available = fs.readdirSync(path.join(root, 'tests')).filter(file => file.endsWith('.test.js'));
    const requested = process.argv.slice(2);
    if (requested.some(file => !available.includes(file))) throw new Error('UNKNOWN_TEST_FILE');
    const files = (requested.length ? requested : available).map(file => path.join('tests', file));
    const benchmarkFlags = env.RUN_CATALOG_BENCHMARK === '1' ? ['--expose-gc'] : [];
    let failures = 0;
    for (let index=0; index<files.length; index++) {
      const isolated = name + '_' + index;
      await admin.query(`CREATE DATABASE "${isolated}"`);
      try {
        target.pathname = '/' + isolated;
        env.DATABASE_URL = target.href; env.TEST_DATABASE_URL = target.href;
        const migration = spawnSync(process.execPath, ['node_modules/prisma/build/index.js','migrate','deploy'], { cwd: root, env, encoding:'utf8' });
        if (migration.status !== 0) throw new Error('TEST_MIGRATIONS_FAILED');
        const result = spawnSync(process.execPath, [...benchmarkFlags,'--test',files[index]], { cwd:root,env,encoding:'utf8',maxBuffer:20*1024*1024 });
        process.stdout.write(redact(result.stdout));process.stderr.write(redact(result.stderr));
        if (result.status !== 0) failures++;
      } finally { await admin.query(`DROP DATABASE "${isolated}" WITH (FORCE)`); }
    }
    console.log(`ISOLATED_FILES=${files.length} FAILED_FILES=${failures}`);
    process.exitCode = failures ? 1 : 0;
  } finally {
    await admin.end();
  }
}
main().catch(() => { console.error('No se completó la prueba PostgreSQL local aislada.'); process.exitCode = 1; });
