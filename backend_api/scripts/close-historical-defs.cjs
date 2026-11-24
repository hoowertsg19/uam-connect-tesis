'use strict';

const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { pathToFileURL } = require('node:url');
const { Client } = require('pg');
const { localPostgres, windowsCommand } = require('../src/config/localPostgres');

const backend = path.resolve(__dirname, '..');
const evidenceDir = path.join(backend, '../app_web/output/def0305');
const migrationDir = path.join(backend, 'prisma/migrations');
const target = { host: '127.0.0.1', port: 5432, database: 'bolsa_trabajo' };
// Ruta física del perfil y respaldo aprobados. La sesión empaquetada de Codex
// redirige su ruta lógica de AppData a LocalCache, que PowerShell externo no redirige.
const approvedLocalAppData = String.raw`C:\Users\hower\AppData\Local\Packages\OpenAI.Codex_2p2nqsd0c76g0\LocalCache\Local`;
const approvedBackupName = 'portable-local-def-final-OjeSLN';
const approved = new Map([
  ['20261119000000_def03_nullable_job_requirements', '37150a88db3aa5d0d6df4f9aeebfa8d078ac98b77380ca46d6f2585d158bd264'],
  ['20261119010000_def01_activity_log_institutional_record', '594e605166e4c8835fb8778e3ec4010b2909888ca64cff5c8468cbc31122e9a7'],
]);
const archiveHash = '0f43a13c09969f90627f7a46b14565d58214775bf7c12854f6d084b72201a3d2';
const snapshotHash = '0ff48da1507ee9382a7b073d15b4dd7a2a1dca42f54153302dfb496756a46992';
const rehearsalHash = '8ba108fcca80b52140cc349cdc569ba35f98e394bfb702a966f67432620aac77';
const recoveryHash = '49f1442cec889c28592309b5de8efe5169a1eddaf2547a2393be2bbeddf1ee65';
const fkName = 'ActivityLog_institutionalRecordId_fkey';
const validationSql = 'ALTER TABLE public."ActivityLog" VALIDATE CONSTRAINT "ActivityLog_institutionalRecordId_fkey"';
const sha = (value) => crypto.createHash('sha256').update(value).digest('hex');
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const invariant = (ok, code) => { if (!ok) throw new Error(code); };
const normalizedHash = (buffer) => sha(buffer.toString('utf8').replace(/\r\n/g, '\n'));
const safeEnvironment = () => Object.fromEntries(Object.entries(process.env).filter(([key]) =>
  /^(SYSTEMROOT|WINDIR|PATH|TEMP|TMP|APPDATA|LOCALAPPDATA|USERPROFILE|COMSPEC)$/i.test(key)));

function approvedBackup(evidence) {
  const expectedParent = path.join(approvedLocalAppData, 'UAMConnect', 'Backups');
  evidence.backupDirectory = path.join(expectedParent, approvedBackupName);
  evidence.backupStep = 'backup_parent';
  const parent = fs.realpathSync.native(expectedParent);
  evidence.backupStep = 'backup_directory';
  const directory = fs.realpathSync.native(evidence.backupDirectory);
  invariant(path.dirname(directory) === parent, 'BACKUP_PATH_CHANGED');
  evidence.backupStep = 'windows_identity_and_acl';
  const windowsRoot = process.env.SystemRoot || process.env.SYSTEMROOT;
  invariant(windowsRoot && path.isAbsolute(windowsRoot), 'WINDOWS_ROOT_UNAVAILABLE');
  const access = windowsCommand(`$ErrorActionPreference='Stop'
$acl=Get-Acl -LiteralPath $env:UAM_QA_BACKUP
$identity=[System.Security.Principal.WindowsIdentity]::GetCurrent()
if($acl.GetOwner([System.Security.Principal.SecurityIdentifier]).Value -ne $identity.User.Value){
  [Console]::Write('BACKUP_WINDOWS_IDENTITY_MISMATCH')
} elseif(!$acl.AreAccessRulesProtected){
  [Console]::Write('ACL_NOT_PROTECTED')
} else {
  [Console]::Write('OK')
}`, {
    env: process.env, variables: { UAM_QA_BACKUP: directory },
  }).toString('ascii').trim();
  invariant(access !== 'BACKUP_WINDOWS_IDENTITY_MISMATCH', 'BACKUP_WINDOWS_IDENTITY_MISMATCH');
  invariant(access === 'OK', 'ACL_NOT_PROTECTED');
  evidence.backupStep = 'encrypted_archive';
  const archive = fs.readFileSync(path.join(directory, 'database.pgcustom.scrypt-gcm'));
  invariant(sha(archive) === archiveHash, 'BACKUP_ARCHIVE_HASH_CHANGED');
  evidence.backupStep = 'backup_manifest';
  const manifest = JSON.parse(fs.readFileSync(path.join(directory, 'snapshot.json'), 'utf8'));
  invariant(manifest?.archiveSha256 === archiveHash && sha(JSON.stringify(manifest.source ?? null)) === snapshotHash,
    'BACKUP_MANIFEST_CHANGED');
  evidence.backupStep = 'isolated_restore_evidence';
  const rehearsal = fs.readFileSync(path.join(evidenceDir, 'def-final-migration-rehearsal.json'));
  invariant(sha(rehearsal) === rehearsalHash, 'ISOLATED_PROOF_HASH_CHANGED');
  const result = JSON.parse(rehearsal);
  invariant(result.result === 'PASS' && result.archiveSha256 === archiveHash && result.fingerprint === snapshotHash &&
    result.rehearsal?.result === 'PASS' && result.rehearsal.validated === true &&
    result.rehearsal.orphans === 0 && same(result.rehearsal.applied, [...approved.keys()]), 'ISOLATED_PROOF_REQUIRED');
  evidence.backupStep = 'recovery_codec';
  const codecPath = path.join(directory, 'recover.cjs');
  invariant(sha(fs.readFileSync(codecPath)) === recoveryHash, 'RECOVERY_TOOL_CHANGED');
  evidence.backupStep = 'dpapi_current_user';
  const key = windowsCommand("$ErrorActionPreference='Stop'; $s=ConvertTo-SecureString -String ([Console]::In.ReadToEnd()); [Console]::Write([System.Net.NetworkCredential]::new('', $s).Password)", {
    env: process.env, input: fs.readFileSync(path.join(directory, 'archive-key.dpapi')),
  });
  let dump;
  try {
    invariant(/^[a-f0-9]{64}$/.test(key.toString('ascii')), 'DPAPI_BACKUP_KEY_INVALID');
    evidence.backupStep = 'authenticated_decryption';
    dump = require(codecPath).decode(archive, key);
    invariant(dump.subarray(0, 5).toString() === 'PGDMP' && sha(dump) === manifest.pgDumpSha256, 'BACKUP_DECRYPTION_FAILED');
    return manifest.source;
  } finally {
    key.fill(0);
    dump?.fill(0);
  }
}

function collectFiles() {
  const files = new Map();
  for (const name of fs.readdirSync(migrationDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory()).map((entry) => entry.name).sort()) {
    files.set(name, fs.readFileSync(path.join(migrationDir, name, 'migration.sql')));
  }
  invariant(approved.size === 2 && [...approved].every(([name, checksum]) =>
    files.has(name) && normalizedHash(files.get(name)) === checksum), 'APPROVED_SQL_CHANGED');
  invariant(files.size === 26, 'UNEXPECTED_MIGRATION_FILES');
  return files;
}

const relationFilter = "c.relnamespace='public'::regnamespace AND c.relkind IN ('r','p','S','v','m','f')";
const snapshotQueries = {
  objects: `SELECT c.relname AS name,c.relkind AS kind,pg_get_userbyid(c.relowner) AS owner,
    ARRAY(SELECT acl::text FROM unnest(c.relacl) acl ORDER BY acl::text) AS acl
    FROM pg_class c WHERE ${relationFilter} ORDER BY 1`,
  columns: `SELECT c.relname AS relation,a.attname AS name,format_type(a.atttypid,a.atttypmod) AS type,
    a.attnotnull AS required,pg_get_expr(d.adbin,d.adrelid) AS default_value
    FROM pg_attribute a JOIN pg_class c ON c.oid=a.attrelid
    LEFT JOIN pg_attrdef d ON d.adrelid=c.oid AND d.adnum=a.attnum
    WHERE ${relationFilter} AND a.attnum>0 AND NOT a.attisdropped ORDER BY c.relname,a.attnum`,
  constraints: `SELECT c.relname AS relation,k.conname AS name,k.contype AS kind,
    k.convalidated AS validated,pg_get_constraintdef(k.oid) AS definition
    FROM pg_constraint k JOIN pg_class c ON c.oid=k.conrelid
    WHERE ${relationFilter} AND k.contype<>'n' ORDER BY 1,2`,
  indexes: "SELECT tablename,indexname,indexdef FROM pg_indexes WHERE schemaname='public' ORDER BY 1,2",
  enums: `SELECT t.typname AS name,array_agg(e.enumlabel ORDER BY e.enumsortorder) AS labels
    FROM pg_type t JOIN pg_enum e ON e.enumtypid=t.oid
    WHERE t.typnamespace='public'::regnamespace GROUP BY t.typname ORDER BY 1`,
  extensions: "SELECT extname AS name,extversion AS version FROM pg_extension ORDER BY 1",
  locale: `SELECT datcollate AS collate,datctype AS ctype,datlocprovider AS provider,datlocale AS locale,
    pg_encoding_to_char(encoding) AS encoding FROM pg_database WHERE datname=current_database()`,
};
const readRows = async (client, sql) =>
  (await client.query(`SELECT coalesce(json_agg(item),'[]'::json) AS result FROM (${sql}) item`)).rows[0].result;

async function snapshot(client) {
  const current = {};
  for (const [name, sql] of Object.entries(snapshotQueries)) current[name] = await readRows(client, sql);
  const tables = current.objects.filter(({ kind }) => kind === 'r' || kind === 'p').map(({ name }) => name);
  invariant(tables.length === 27 && tables.includes('_prisma_migrations') &&
    tables.every((name) => /^[A-Za-z0-9_]+$/.test(name)), 'UNEXPECTED_DATABASE_TABLES');
  current.rows = await readRows(client, tables.map((name) => `SELECT '${name}' AS table_name,count(*)::int AS count,
    encode(sha256(convert_to(coalesce(string_agg(digest,'' ORDER BY digest COLLATE "C"),''),'UTF8')),'hex') AS sha256
    FROM (SELECT encode(sha256(convert_to(to_jsonb(source)::text,'UTF8')),'hex') AS digest
      FROM public."${name}" source) hashes`).join(' UNION ALL ') + ' ORDER BY 1');
  return current;
}

function connectionUrl(endpoint, role, password) {
  const url = new URL(`postgresql://${endpoint.host}:${endpoint.port}/${endpoint.database}`);
  url.username = role;
  url.password = encodeURIComponent(password);
  return url;
}

async function databaseSession(url, endpoint, role, readOnly, work) {
  const client = new Client({
    connectionString: url.href, connectionTimeoutMillis: 6000,
    options: `-c default_transaction_read_only=${readOnly ? 'on' : 'off'} -c search_path=public -c lock_timeout=5000 -c statement_timeout=60000 -c timezone=UTC`,
  });
  try {
    await client.connect();
    const [identity] = await readRows(client, `SELECT host(inet_server_addr()) AS host,inet_server_port() AS port,
      current_database() AS database,current_user AS role,session_user AS login,current_setting('server_version') AS version,
      current_setting('transaction_read_only') AS readonly`);
    invariant(identity.host === endpoint.host && identity.port === endpoint.port && identity.database === endpoint.database &&
      identity.role === role && identity.login === role && identity.version === '18.3' &&
      identity.readonly === (readOnly ? 'on' : 'off'), 'UNEXPECTED_CONNECTION_IDENTITY');
    return await work(client);
  } finally {
    await client.end().catch(() => {});
  }
}

async function history(client, files, after) {
  const rows = await readRows(client, `SELECT migration_name AS name,checksum,finished_at IS NOT NULL AS finished,
     rolled_back_at IS NOT NULL AS rolled_back FROM public."_prisma_migrations" ORDER BY started_at,migration_name`);
  invariant(rows.length === (after ? 26 : 24) && rows.every(({ name, checksum, finished, rolled_back }) =>
    files.has(name) && (sha(files.get(name)) === checksum || normalizedHash(files.get(name)) === checksum) &&
    finished && !rolled_back) && new Set(rows.map(({ name }) => name)).size === rows.length, 'MIGRATION_HISTORY_CHANGED');
  if (after) {
    invariant(same(rows.slice(-2).map(({ name }) => name), [...approved.keys()]), 'APPLIED_MIGRATIONS_UNEXPECTED');
  } else {
    invariant(same([...files.keys()].filter((name) => !rows.some((row) => row.name === name)), [...approved.keys()]), 'PENDING_MIGRATIONS_CHANGED');
  }
  return rows.map(({ name }) => name);
}

async function noClients(client) {
  const [{ count }] = await readRows(client, `SELECT count(*)::int AS count FROM pg_stat_activity
    WHERE datname=current_database() AND backend_type='client backend' AND pid<>pg_backend_pid()`);
  invariant(count === 0, 'UAM_WINDOW_HAS_OTHER_CLIENTS');
}

async function noOrphans(client) {
  const [{ count }] = await readRows(client, `SELECT count(*)::int AS count FROM public."ActivityLog" a
    LEFT JOIN public."InstitutionalRecord" i ON i.id=a."institutionalRecordId"
    WHERE a."institutionalRecordId" IS NOT NULL AND i.id IS NULL`);
  invariant(count === 0, 'INSTITUTIONAL_ORPHANS');
}

async function preflight(url, endpoint, role, expected, files) {
  return databaseSession(url, endpoint, role, true, async (client) => {
    await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
    const applied = await history(client, files, false);
    invariant(same(await snapshot(client), expected), 'SOURCE_DIFFERS_FROM_APPROVED_BACKUP');
    await noOrphans(client);
    if (role === 'postgres') {
      const permissions = await readRows(client, `SELECT c.relname,pg_get_userbyid(c.relowner) AS owner,
        has_table_privilege(current_user,c.oid,'REFERENCES') AS can_reference
        FROM pg_class c WHERE c.relnamespace='public'::regnamespace
        AND c.relname IN ('Job','JobVersion','ActivityLog','InstitutionalRecord','_prisma_migrations') ORDER BY 1`);
      invariant(permissions.length === 5 && permissions.every(({ owner }) => owner === 'postgres') &&
        permissions.find(({ relname }) => relname === 'InstitutionalRecord').can_reference, 'OWNER_PERMISSIONS_MISMATCH');
    }
    await client.query('COMMIT');
    await noClients(client);
    return applied;
  });
}

function prismaStage(files) {
  const root = fs.realpathSync(os.tmpdir());
  const stage = fs.mkdtempSync(path.join(root, 'uam-def-prisma-'));
  const migrations = path.join(stage, 'migrations');
  fs.mkdirSync(migrations);
  for (const [name, contents] of files) {
    invariant(/^[0-9]+_[a-z0-9_]+$/.test(name), 'INVALID_MIGRATION_FOLDER');
    fs.mkdirSync(path.join(migrations, name));
    fs.writeFileSync(path.join(migrations, name, 'migration.sql'), contents, { flag: 'wx' });
  }
  fs.copyFileSync(path.join(migrationDir, 'migration_lock.toml'), path.join(migrations, 'migration_lock.toml'));
  fs.copyFileSync(path.join(backend, 'prisma/schema.prisma'), path.join(stage, 'schema.prisma'));
  fs.writeFileSync(path.join(stage, 'prisma.config.mjs'), `import { defineConfig } from ${JSON.stringify(pathToFileURL(require.resolve('prisma/config')).href)};
export default defineConfig({schema:'schema.prisma',migrations:{path:'migrations'},datasource:{url:process.env.DATABASE_URL}});`, { flag: 'wx' });
  return stage;
}

function prismaCommand(statement, stage, owner, evidence) {
  invariant(require('prisma/package.json').version === '7.10.1', 'PRISMA_VERSION_CHANGED');
  const url = new URL(owner.href);
  url.searchParams.set('schema', 'public');
  const readonly = statement === 'status' ? ' -c default_transaction_read_only=on' : '';
  url.searchParams.set('options', '-c search_path=public -c lock_timeout=5000 -c statement_timeout=60000' + readonly);
  const result = spawnSync(process.execPath, [path.join(backend, 'node_modules/prisma/build/index.js'),
    'migrate', statement, '--config', path.join(stage, 'prisma.config.mjs')], {
    // Prisma resuelve las rutas desde el archivo de configuración. Mantén su directorio de trabajo fuera de la copia temporal.
    cwd: path.dirname(stage), env: { ...safeEnvironment(), DATABASE_URL: url.href, NO_COLOR: '1' },
    encoding: 'utf8', timeout: 150000, windowsHide: true,
  });
  const output = (result.stdout || '') + '\n' + (result.stderr || '');
  const seen = [...output.matchAll(/Applying migration `([A-Za-z0-9_]+)`/g)].map((match) => match[1]);
  evidence['prisma_' + statement] = { exitCode: result.status, seen, codes: [...new Set(output.match(/\bP[0-9]{4}\b/g) || [])] };
  invariant(result.status === 0, 'PRISMA_' + statement.toUpperCase() + '_FAILED');
  if (statement === 'deploy') invariant(same(seen, [...approved.keys()]), 'PRISMA_APPLY_ORDER_UNEXPECTED');
}

function cleanupPrismaStage(stage, evidence) {
  let operation = 'resolve_temp_directory';
  try {
    const resolved = fs.realpathSync.native(stage);
    invariant(path.dirname(resolved) === fs.realpathSync.native(os.tmpdir()) &&
      path.basename(resolved).startsWith('uam-def-prisma-'), 'INVALID_TEMP_STAGE');
    operation = 'remove_temp_directory';
    fs.rmSync(resolved, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
  } catch (error) {
    // La limpieza de archivos no determina el resultado de PostgreSQL ni tapa un fallo previo.
    const code = error.code || error.message;
    evidence.cleanup = { result: 'WARNING', operation, directory: path.basename(stage),
      code: /^[A-Z][A-Z0-9_]{2,40}$/.test(code) ? code : 'TEMP_CLEANUP_FAILED' };
    if (/^[a-z_]{2,30}$/.test(error.syscall || '')) evidence.cleanup.syscall = error.syscall;
  }
}

function verifyDelta(before, after, validated) {
  const columns = before.columns.map((column) => column.relation === 'Job' && column.name === 'requirements'
    ? { ...column, required: false, default_value: null } : column);
  invariant(same(after.columns, columns) &&
    after.columns.find(({ relation, name }) => relation === 'JobVersion' && name === 'requirements')?.required === true, 'COLUMN_DELTA_UNEXPECTED');
  const fk = after.constraints.find(({ relation, name }) => relation === 'ActivityLog' && name === fkName);
  const definition = 'FOREIGN KEY ("institutionalRecordId") REFERENCES "InstitutionalRecord"(id) ON UPDATE CASCADE ON DELETE SET NULL';
  invariant(fk?.kind === 'f' && fk.validated === validated &&
    (validated ? fk.definition : fk.definition.replace(/ NOT VALID$/, '')) === definition &&
    same(after.constraints.filter((constraint) => constraint !== fk), before.constraints), 'CONSTRAINT_DELTA_UNEXPECTED');
  const businessRows = (state) => state.rows.filter(({ table_name }) => table_name !== '_prisma_migrations');
  invariant(same(businessRows(before), businessRows(after)) &&
    after.rows.find(({ table_name }) => table_name === '_prisma_migrations').count === 26, 'APPLICATION_DATA_CHANGED');
  for (const group of ['objects', 'indexes', 'enums', 'extensions', 'locale']) {
    invariant(same(before[group], after[group]), 'SCHEMA_DELTA_UNEXPECTED');
  }
}

async function verifyIntegrity(url, endpoint, role, expected, files, evidence) {
  await databaseSession(url, endpoint, role, true, async (client) => {
    await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
    const applied = await history(client, files, true);
    const current = await snapshot(client);
    verifyDelta(expected, current, true);
    await noOrphans(client);
    await client.query('COMMIT');
    evidence.applied = applied.slice(-2);
    evidence.integrity = { migrationCount: applied.length, foreignKeyValidated: true, orphans: 0,
      applicationRowsAndR2ReferencesUnchanged: true, indexesAndPermissionsUnchanged: true,
      jobRequirementsNullable: true, jobVersionRequirementsRequired: true };
  });
}

async function applyAuthorized(owner, endpoint, expected, files, evidence) {
  invariant(owner.hostname === endpoint.host && owner.port === String(endpoint.port) &&
    owner.pathname === '/' + endpoint.database && owner.username === 'postgres', 'OWNER_TARGET_INVALID');
  const stage = prismaStage(files);
  try {
    evidence.stage = 'owner_preflight';
    await preflight(owner, endpoint, 'postgres', expected, files);
    evidence.stage = 'prisma_deploy';
    prismaCommand('deploy', stage, owner, evidence);
    prismaCommand('status', stage, owner, evidence);
    evidence.stage = 'validate_fk';
    await databaseSession(owner, endpoint, 'postgres', false, async (client) => {
      await noClients(client);
      await client.query('BEGIN');
      try {
        await history(client, files, true);
        await noOrphans(client);
        const state = await snapshot(client);
        // Comprueba los efectos de Prisma antes de autorizar el único DDL adicional.
        verifyDelta(expected, state, false);
        await client.query('SELECT pg_stat_clear_snapshot()');
        await noClients(client);
        await client.query(validationSql);
        await client.query('COMMIT');
      } catch (error) {
        await client.query('ROLLBACK').catch(() => {});
        throw error;
      }
    });
    evidence.stage = 'integrity';
    await verifyIntegrity(owner, endpoint, 'postgres', expected, files, evidence);
  } catch (error) {
    if (['prisma_deploy', 'validate_fk', 'integrity'].includes(evidence.stage)) {
      try {
        evidence.observed = await databaseSession(owner, endpoint, 'postgres', true, async (client) => ({
          migrations: await readRows(client, `SELECT migration_name AS name,finished_at IS NOT NULL AS finished
            FROM public."_prisma_migrations" WHERE migration_name IN ('${[...approved.keys()].join("','")}') ORDER BY started_at`),
          constraint: await readRows(client, `SELECT convalidated AS validated FROM pg_constraint
            WHERE conname='${fkName}' AND conrelid='public."ActivityLog"'::regclass`),
        }));
      } catch { evidence.observed = 'READ_ONLY_STATE_UNAVAILABLE'; }
    }
    throw error;
  } finally {
    cleanupPrismaStage(stage, evidence);
  }
}

function profileUrl(purpose) {
  const profile = localPostgres(purpose, {
    ...process.env, DATABASE_URL: 'postgresql://127.0.0.1:5432/bolsa_trabajo',
    LOCALAPPDATA: approvedLocalAppData, NODE_ENV: 'development', RUN_DATABASE_TESTS: '0',
  });
  invariant(profile, 'WINDOWS_DPAPI_PROFILE_UNAVAILABLE');
  return new URL(profile.connectionString);
}

async function checkRolesAndApi(evidence) {
  evidence.roles = [];
  for (const purpose of ['runtime', 'worker', 'migrator', 'backup']) {
    const role = 'uam_connect_' + purpose;
    await databaseSession(profileUrl(purpose), target, role, true, async (client) => {
      const [record] = await readRows(client, 'SELECT rolsuper AS superuser FROM pg_roles WHERE rolname=current_user');
      invariant(record?.superuser === false, 'UNEXPECTED_APPLICATION_ROLE_PRIVILEGES');
      evidence.roles.push(role);
    });
  }
  const url = profileUrl('runtime');
  url.searchParams.set('options', '-c default_transaction_read_only=on -c statement_timeout=5000');
  Object.assign(process.env, require('./test-privacy-env.cjs'), { DATABASE_URL: url.href, NODE_ENV: 'test',
    MAIL_MODE: 'disabled', AI_EXTERNAL_ENABLED: 'false', JWT_SECRET: crypto.randomBytes(32).toString('hex'),
    OTP_SECRET: crypto.randomBytes(32).toString('hex') });
  const api = require('../src/index');
  const db = require('../src/config/prisma');
  const server = api.listen(0, '127.0.0.1');
  try {
    await require('node:events').once(server, 'listening');
    const [identity] = await db.$queryRaw`SELECT current_user AS role,current_database() AS database,
      current_setting('transaction_read_only') AS readonly`;
    assert.deepEqual(identity, { role: 'uam_connect_runtime', database: target.database, readonly: 'on' });
    evidence.api = {};
    for (const route of ['/api/health', '/api/ready']) {
      const response = await fetch(`http://127.0.0.1:${server.address().port}${route}`, { signal: AbortSignal.timeout(6000) });
      invariant(response.status === 200 && (await response.json()).success === true, 'API_READ_ONLY_CHECK_FAILED');
      evidence.api[route] = response.status;
    }
  } finally {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
    await db.$disconnect();
    delete process.env.DATABASE_URL;
    url.password = '';
  }
}

async function main(mode) {
  invariant(['--check', '--apply', '--verify'].includes(mode), 'MODE_REQUIRED');
  const evidence = { startedAt: new Date().toISOString(), target, mode, stage: 'backup' };
  let bytes;
  let owner;
  try {
    // Lee la tubería antes del primer await y mantiene la contraseña fuera de argumentos y entorno de PowerShell.
    if (mode === '--apply') {
      invariant(!process.stdin.isTTY, 'USE_POWERSHELL_SECURE_PROMPT');
      bytes = fs.readFileSync(0);
      invariant(bytes.length > 0 && bytes.length <= 2048 && bytes.length % 2 === 0, 'INVALID_SECURE_INPUT');
      owner = connectionUrl(target, 'postgres', bytes.toString('utf16le'));
      bytes.fill(0);
    }
    const backup = approvedBackup(evidence);
    delete evidence.backupStep;
    evidence.backupSha256 = archiveHash;
    evidence.stage = 'runtime_dependencies';
    invariant(require('prisma/package.json').version === '7.10.1', 'PRISMA_VERSION_CHANGED');
    fs.accessSync(path.join(backend, 'node_modules/prisma/build/index.js'), fs.constants.R_OK);
    const files = collectFiles();
    if (mode === '--verify') {
      evidence.stage = 'read_only_integrity';
      await verifyIntegrity(profileUrl('backup'), target, 'uam_connect_backup', backup, files, evidence);
      evidence.stage = 'read_only_prisma_status';
      const stage = prismaStage(files);
      try {
        prismaCommand('status', stage, profileUrl('migrator'), evidence);
      } finally {
        cleanupPrismaStage(stage, evidence);
      }
    } else {
      evidence.stage = 'read_only_preflight';
      await preflight(profileUrl('backup'), target, 'uam_connect_backup', backup, files);
      evidence.pendingAuthorized = [...approved.keys()];
    }
    if (mode === '--apply') {
      await applyAuthorized(owner, target, backup, files, evidence);
      owner.password = '';
    }
    if (mode !== '--check') {
      evidence.stage = 'roles_and_api';
      await checkRolesAndApi(evidence);
    }
    evidence.result = 'PASS';
  } catch (error) {
    evidence.result = 'STOPPED';
    const systemCode = error.code || '';
    evidence.code = /^[A-Z][A-Z0-9_]+$/.test(error.message)
      ? error.message
      : /^[A-Z0-9][A-Z0-9_]{3,40}$/.test(systemCode)
        ? systemCode
        : error instanceof SyntaxError ? 'INVALID_JSON' : 'OPERATION_FAILED';
    process.exitCode = 1;
  } finally {
    if (owner) owner.password = '';
    bytes?.fill(0);
    const file = path.join(evidenceDir, `def-authorized-${crypto.randomUUID()}.json`);
    fs.mkdirSync(evidenceDir, { recursive: true });
    fs.writeFileSync(file, JSON.stringify({ ...evidence, finishedAt: new Date().toISOString() }, null, 2), { flag: 'wx', flush: true });
    console.log(JSON.stringify({ ...evidence, evidenceFile: file }));
  }
}

module.exports = { collectFiles, applyAuthorized, cleanupPrismaStage };
if (require.main === module) {
  main(process.argv[2]).catch(() => { console.error('CONTROLLED_RUN_FAILED'); process.exitCode = 1; });
}
