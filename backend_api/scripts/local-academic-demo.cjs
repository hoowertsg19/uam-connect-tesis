'use strict';

const assert = require('node:assert/strict');
const { spawn, spawnSync } = require('node:child_process');
const { randomBytes } = require('node:crypto');
const { once } = require('node:events');
const fs = require('node:fs');
const path = require('node:path');
const { Client } = require('pg');
const { setTimeout: delay } = require('node:timers/promises');
const { identities, operator, seed } = require('./local-academic-fixtures.cjs');

assert.equal(process.platform, 'win32', 'Este lanzador local requiere Windows.');
const backend = path.resolve(__dirname, '..');
const temp = path.join(process.env.LOCALAPPDATA, 'Temp', 'opencode');
// A fresh run must never take ownership of a previous operator's protected data.
const runId = process.env.UAM_DEMO_RUN_ID;
assert.ok(!runId || /^[a-z0-9-]{1,48}$/.test(runId), 'Identificador de demo inválido.');
const demoPort = (name, fallback) => {
  const raw = process.env[name];
  if (!raw) return fallback;
  assert.match(raw, /^\d{4,5}$/, `Puerto ${name} inválido.`);
  const port = Number(raw);
  assert.ok(port >= 1024 && port <= 65535, `Puerto ${name} fuera de rango.`);
  return port;
};
const webPort = demoPort('UAM_DEMO_WEB_PORT', 3010);
const adminPort = demoPort('UAM_DEMO_ADMIN_PORT', 3011);
const root = runId ? path.join(process.env.LOCALAPPDATA, 'Temp', `uam-campus-validation-${runId}`)
  : path.join(temp, 'uam-campus-pilot');
const data = path.join(root, 'postgres');
const pgBin = process.env.UAM_DEMO_POSTGRES_BIN || 'D:/PostgreSQL/18/bin';
const mailpitExe = process.env.UAM_DEMO_MAILPIT || path.join(temp, 'uam-demo-mailpit-v1.34.1', 'mailpit.exe');
const database = 'uam_campus_local';
const owner = 'uam_campus_owner';
const runtime = 'uam_campus_runtime';
const systemEnv = Object.fromEntries(Object.entries(process.env).filter(([key]) =>
  /^(SYSTEMROOT|WINDIR|PATH|PATHEXT|TEMP|TMP|APPDATA|LOCALAPPDATA|USERPROFILE|COMSPEC|SYSTEMDRIVE)$/i.test(key)));
const secret = (encoding = 'hex') => randomBytes(32).toString(encoding);
let phase = 'configuración';

function run(executable, args, options = {}) {
  const result = spawnSync(executable, args, {
    cwd: backend, env: systemEnv, encoding: 'utf8', windowsHide: true, timeout: 60000, ...options,
  });
  if (result.status !== 0) throw new Error(`${path.basename(executable)} ${args[0]} falló (${result.status ?? result.error?.code}).`);
  return result.stdout;
}

const pg = (tool, args) => run(path.join(pgBin, `${tool}.exe`), args);

function privateSettings() {
  if (!fs.existsSync(root)) fs.mkdirSync(root);
  assert.ok(!fs.lstatSync(root).isSymbolicLink());
  const sid = run('whoami.exe', ['/user', '/fo', 'csv', '/nh']).match(/S-1-[\d-]+/)?.[0];
  assert.ok(sid, 'No se pudo determinar el propietario de la demo.');
  run('icacls.exe', [root, '/inheritance:r', '/grant:r', `*${sid}:(OI)(CI)F`]);
  for (const name of ['runtime.json', 'access.json']) {
    const file = path.join(root, name);
    if (fs.existsSync(file)) assert.ok(fs.lstatSync(file).isFile());
  }
  function persist(name, generate) {
    const file = path.join(root, name);
    if (!fs.existsSync(file)) fs.writeFileSync(file, JSON.stringify(generate(), null, 2), { flag: 'wx' });
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  }
  return {
    ...persist('runtime.json', () => ({
      owner: secret(), runtime: secret(), jwt: secret(), otp: secret(), profile: secret('base64'),
      cutover: new Date().toISOString(),
    })),
    ...persist('access.json', () => ({ password: `${secret('base64url')}!Aa1` })),
  };
}

const url = (role, password, name) => `postgresql://${role}:${password}@127.0.0.1:55461/${name}`;

async function provision(settings) {
  if (!fs.existsSync(path.join(data, 'PG_VERSION'))) {
    const passwordFile = path.join(root, 'initdb-password.tmp');
    fs.writeFileSync(passwordFile, settings.owner + '\n', { flag: 'wx' });
    try {
      pg('initdb', ['-D', data, '-U', owner, '-A', 'scram-sha-256', '--encoding=UTF8', '--locale=C', `--pwfile=${passwordFile}`]);
    } finally {
      fs.unlinkSync(passwordFile);
    }
  }
  try { pg('pg_ctl', ['status', '-D', data]); }
  catch {
    pg('pg_ctl', ['start', '-D', data, '-w', '-o', '-h 127.0.0.1 -p 55461', '-l', path.join(root, 'postgres.log')]);
  }
  const admin = new Client({ connectionString: url(owner, settings.owner, 'postgres') });
  try {
    await admin.connect();
    const actual = (await admin.query('SHOW data_directory')).rows[0].data_directory;
    assert.equal(path.resolve(actual).toLowerCase(), path.resolve(data).toLowerCase(), 'El clúster activo no pertenece a la demo.');
    if (!(await admin.query('SELECT 1 FROM pg_database WHERE datname = $1', [database])).rowCount) {
      await admin.query('CREATE DATABASE uam_campus_local');
    }
    if (!(await admin.query('SELECT 1 FROM pg_roles WHERE rolname = $1', [runtime])).rowCount) {
      assert.match(settings.runtime, /^[a-f0-9]{64}$/);
      await admin.query(`CREATE ROLE uam_campus_runtime LOGIN PASSWORD '${settings.runtime}'`);
    }
  } finally {
    await admin.end();
  }
  const ownerUrl = url(owner, settings.owner, database);
  run(process.execPath, ['node_modules/prisma/build/index.js', 'migrate', 'deploy'], {
    env: { ...systemEnv, NODE_ENV: 'test', DATABASE_URL: ownerUrl, DOTENV_CONFIG_PATH: path.join(root, 'no-dotenv') },
  });
  const grants = new Client({ connectionString: ownerUrl });
  try {
    await grants.connect();
    await grants.query(`GRANT USAGE ON SCHEMA public TO uam_campus_runtime;
      GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO uam_campus_runtime;
      REVOKE ALL ON TABLE "_prisma_migrations" FROM uam_campus_runtime;
      GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO uam_campus_runtime;`);
  } finally {
    await grants.end();
  }
}

async function start() {
  assert.ok(fs.existsSync(mailpitExe), 'Configura UAM_DEMO_MAILPIT con la ruta de Mailpit.');
  const settings = privateSettings();
  phase = 'PostgreSQL y migraciones';
  await provision(settings);
  for (const key of Object.keys(process.env)) delete process.env[key];
  Object.assign(process.env, systemEnv, {
    NODE_ENV: 'test',
    DATABASE_URL: url(runtime, settings.runtime, database),
    JWT_SECRET: settings.jwt, OTP_SECRET: settings.otp, PRIVATE_PERSONAL_PROFILE_KEY: settings.profile,
    UAM_LOCAL_ACADEMIC_DEMO: 'true', UAM_ACADEMIC_PILOT: 'true', UAM_PILOT_REGISTRATION_ENABLED: 'true',
    UAM_PILOT_IDENTITIES: JSON.stringify(identities), UAM_PILOT_OPERATOR_EMAIL: operator,
    UAM_SHARED_REVIEW_ACCOUNTS: operator,
    UAM_PILOT_MAIL_CUTOVER: settings.cutover,
    CORS_ORIGIN: `http://localhost:${webPort},http://127.0.0.1:${webPort},http://localhost:${adminPort},http://127.0.0.1:${adminPort}`,
    FRONTEND_URL: `http://localhost:${webPort}`,
    MAIL_MODE: 'local', SMTP_HOST: '127.0.0.1', SMTP_PORT: '1125',
    AUTH_RATE_LIMIT_MAX: '300',
    PRIVACY_POLICY_APPROVED: 'false', PRIVACY_POLICY_VERSION: 'academic-pilot-campus-local',
    PRIVACY_RESPONSIBLE: 'Operador ficticio del piloto local', PRIVACY_CONTACT_EMAIL: 'privacidad-campus@example.test',
    PRIVACY_RETENTION_DAYS: '30', PRIVACY_PURPOSE: 'Ensayo de reglas y pantallas con información inventada.',
    PRIVACY_NOTICE_TEXT: 'Piloto académico local con datos exclusivamente ficticios. Esta prueba no constituye un aviso institucional aprobado ni autoriza el uso de datos reales.',
    PRIVATE_PERSONAL_PROFILE_ENABLED: 'true',
    PRIVATE_PERSONAL_PROFILE_ETHNICITY_PURPOSE: 'Comprobar una declaración ficticia de etnia en el piloto local.',
    PRIVATE_PERSONAL_PROFILE_DISABILITY_PURPOSE: 'Comprobar una declaración ficticia de discapacidad en el piloto local.',
    PARTICIPANT_CIF_LOGIN: 'true', ACADEMIC_ENROLLMENTS_ENABLED: 'true',
    INTERNSHIP_LIFECYCLE_ENABLED: 'true', INTERNSHIP_EMPLOYMENT_ENABLED: 'true',
    CV_STORAGE_DRIVER: 'local', CV_LOCAL_DIR: path.join(root, 'documents'),
    IMAGE_STORAGE_PROVIDER: 'local', IMAGE_LOCAL_DIR: path.join(root, 'images'),
    INSTITUTIONAL_ROSTER_DIR: path.join(root, 'rosters'), PDF_VALIDATION_MODE: 'auto',
  });
  require('../src/config/academicPilot').assertRuntime();
  phase = 'datos ficticios';
  const db = require('../src/config/prisma');
  assert.ok(await require('../src/services/personalProfile').storageReady(db), 'Almacenamiento privado no disponible.');
  await seed(db, settings.password);
  const { makeCvFixtures } = require('../tests/cvFormatFixtures');
  const cvSamples = await makeCvFixtures();
  cvSamples.push(['CV-invalido-demo.pdf', 'application/pdf', Buffer.from('Muestra sintética sin estructura PDF.')]);
  for (const [name, , bytes] of cvSamples) {
    const file = path.join(root, name);
    if (!fs.existsSync(file)) fs.writeFileSync(file, bytes, { flag: 'wx' });
  }

  phase = 'Mailpit y API';
  const mailpit = spawn(mailpitExe, ['--smtp', '127.0.0.1:1125', '--listen', '127.0.0.1:8125',
    '--database', path.join(root, 'mailpit.db')], { env: systemEnv, windowsHide: true, stdio: 'ignore' });
  const stopMailpit = () => mailpit.kill();
  process.once('exit', stopMailpit);
  try {
    const mailer = require('../src/utils/mailer').getMailer();
    for (let attempt = 1; ; attempt++) {
      try { await mailer.verify(); break; }
      catch (error) {
        if (attempt === 10 || mailpit.exitCode !== null) throw error;
        await delay(250);
      }
    }
    const server = require('../src/index').listen(5010, '127.0.0.1');
    await once(server, 'listening');
    const worker = require('../src/workers/notificationWorker').createNotificationWorker();
    worker.start();
    for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, async () => {
      await worker.stop();
      server.closeAllConnections();
      await new Promise(resolve => server.close(resolve));
      mailer.close();
      await db.$disconnect();
    });
    console.log('Piloto local: API http://127.0.0.1:5010/api | Mailpit http://127.0.0.1:8125 | acceso en archivo privado access.json.');
  } catch (error) {
    stopMailpit();
    await db.$disconnect();
    throw error;
  }
}

start().catch(error => {
  console.error(`No se pudo iniciar el piloto local: ${phase} (${error.code || error.name}).`);
  process.exitCode = 1;
});
