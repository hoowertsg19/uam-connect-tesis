'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { Client } = require('pg');
const { localPostgres, windowsCommand } = require('../src/config/localPostgres');

const systemKey = /^(SYSTEMROOT|WINDIR|PATH|TEMP|TMP|APPDATA|LOCALAPPDATA|USERPROFILE|COMSPEC)$/i;

function pgTool(binary, args, options = {}) {
  const result = spawnSync(binary, args, {
    ...options,
    windowsHide: true,
    timeout: 120000,
    maxBuffer: 128 * 1024 * 1024,
  });
  if (result.status !== 0) {
    result.stdout?.fill(0);
    throw new Error('UAM_LOCAL_BACKUP_TOOL_FAILED');
  }
  return result.stdout;
}

async function portablePassword(codec) {
  const password = await codec.hiddenPrompt('Contraseña del respaldo portátil');
  let confirmed;
  try {
    confirmed = await codec.hiddenPrompt('Repite la contraseña');
    if (!password.length || !password.equals(confirmed)) throw new Error('UAM_LOCAL_BACKUP_PASSWORD_MISMATCH');
    return password;
  } catch (error) {
    password.fill(0);
    throw error;
  } finally {
    confirmed?.fill(0);
  }
}

async function main(args) {
  if (args.length && (args.length !== 1 || args[0] !== '--check')) throw new Error('UAM_LOCAL_BACKUP_USE_CHECK_OR_NO_ARGUMENTS');
  const verifyOnly = args[0] === '--check';
  require('dotenv').config({ quiet: true });
  const local = localPostgres('backup');
  if (!local) throw new Error('UAM_LOCAL_BACKUP_LOCAL_PROFILE_REQUIRED');
  const { settings, root } = local;
  if (typeof settings.postgresBin !== 'string' || !path.isAbsolute(settings.postgresBin)) {
    throw new Error('UAM_LOCAL_BACKUP_POSTGRES_BIN_REQUIRED');
  }
  const url = new URL(local.connectionString);
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => systemKey.test(key)));
  const readonly = '-c default_transaction_read_only=on -c statement_timeout=30000 -c lock_timeout=5000';
  let password, dump, verified, codec, codecPath;
  const parent = path.join(root, 'Backups');
  try {
    if (!verifyOnly) {
      if (!/^[\w-]+$/.test(settings.backupToolsDirectory || '')) throw new Error('UAM_LOCAL_BACKUP_TOOLS_REQUIRED');
      codecPath = path.join(parent, settings.backupToolsDirectory, 'recover.cjs');
      codec = require(codecPath);
      password = await portablePassword(codec);
    }
    const client = new Client({ connectionString: url.href, options: readonly, connectionTimeoutMillis: 6000 });
    try {
      await client.connect();
      const { rows: [state] } = await client.query(
        "SELECT current_user AS role, current_database() AS database, inet_server_port() AS port, current_setting('transaction_read_only') AS read_only"
      );
      if (state.role !== 'uam_connect_backup' || state.database !== 'bolsa_trabajo' || state.port !== 5432 || state.read_only !== 'on') {
        throw new Error('UAM_LOCAL_BACKUP_TARGET_INVALID');
      }
    } finally {
      await client.end();
    }
    dump = pgTool(path.join(settings.postgresBin, 'pg_dump.exe'), ['--format=custom', '--no-password'], {
      env: { ...env, PGHOST: url.hostname.replace(/^\[|\]$/g, ''), PGPORT: '5432', PGDATABASE: 'bolsa_trabajo',
        PGUSER: 'uam_connect_backup', PGPASSWORD: decodeURIComponent(url.password), PGOPTIONS: readonly, PGCONNECT_TIMEOUT: '6' },
    });
    if (dump.subarray(0, 5).toString() !== 'PGDMP') throw new Error('UAM_LOCAL_BACKUP_CUSTOM_REQUIRED');
    const list = pgTool(path.join(settings.postgresBin, 'pg_restore.exe'), ['--list'], { input: dump, env });
    const tables = (list.toString('utf8').match(/^\s*\d+; .* TABLE DATA /gm) || []).length;
    if (!tables) throw new Error('UAM_LOCAL_BACKUP_TOC_EMPTY');
    if (verifyOnly) {
      console.log(JSON.stringify({ format: 'Custom', role: 'uam_connect_backup', tables, verified: true }));
      return;
    }
    const sealed = codec.encode(dump, password);
    verified = codec.decode(sealed, password);
    if (!verified.equals(dump)) throw new Error('UAM_LOCAL_BACKUP_AUTHENTICATION_FAILED');
    const dest = await fs.mkdtemp(path.join(parent, 'portable-local-'));
    windowsCommand("$ErrorActionPreference='Stop'; Set-Acl -LiteralPath $env:UAM_BACKUP_DEST -AclObject (Get-Acl -LiteralPath $env:UAM_BACKUP_ACL); if(!(Get-Acl -LiteralPath $env:UAM_BACKUP_DEST).AreAccessRulesProtected){throw 'ACL_NOT_PROTECTED'}", {
      env: process.env,
      variables: { UAM_BACKUP_DEST: dest, UAM_BACKUP_ACL: path.dirname(codecPath) },
    });
    const archive = path.join(dest, 'database.pgcustom.scrypt-gcm');
    await fs.writeFile(archive, sealed, { flag: 'wx', mode: 0o600 });
    await fs.copyFile(codecPath, path.join(dest, 'recover.cjs'));
    console.log(JSON.stringify({ format: 'Custom', role: 'uam_connect_backup', tables, verified: true, archive }));
  } finally {
    password?.fill(0);
    dump?.fill(0);
    verified?.fill(0);
  }
}

main(process.argv.slice(2)).catch((error) => {
  console.error(/^UAM_LOCAL_[A-Z_]+$/.test(error.message) ? error.message : 'UAM_LOCAL_BACKUP_FAILED');
  process.exitCode = 1;
});
