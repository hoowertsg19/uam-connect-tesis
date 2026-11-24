'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const purposes = new Set(['runtime', 'worker', 'migrator', 'backup']);
const windowsEnvironment = /^(SYSTEMROOT|WINDIR|PATH|TEMP|TMP|APPDATA|LOCALAPPDATA|USERPROFILE|COMSPEC)$/i;

function windowsCommand(script, { input, env, variables = {} }) {
  const executable = path.join(env.SystemRoot || env.SYSTEMROOT, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  const result = spawnSync(executable, ['-NoProfile', '-NonInteractive', '-Command', script], {
    input,
    env: { ...Object.fromEntries(Object.entries(env).filter(([key]) => windowsEnvironment.test(key))), ...variables },
    windowsHide: true,
    timeout: 15000,
    maxBuffer: 32768,
  });
  if (result.status !== 0) throw new Error('UAM_LOCAL_POSTGRES_WINDOWS_COMMAND_FAILED');
  return result.stdout;
}

function readSettings(root) {
  try {
    return JSON.parse(fs.readFileSync(path.join(root, 'postgres-local.json'), 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw new Error('UAM_LOCAL_POSTGRES_CONFIGURATION_INVALID');
  }
}

function readCredential(vault, role, env) {
  let clear;
  try {
    clear = windowsCommand(
      "$ErrorActionPreference='Stop'; $value=ConvertTo-SecureString -String ([Console]::In.ReadToEnd()); [Console]::Write([System.Net.NetworkCredential]::new('', $value).Password)",
      { input: fs.readFileSync(vault), env }
    );
    const password = JSON.parse(clear.toString('utf8'))[role];
    if (!/^[a-f0-9]{64}$/.test(password || '')) throw new Error();
    return password;
  } catch {
    throw new Error('UAM_LOCAL_POSTGRES_CREDENTIAL_UNAVAILABLE');
  } finally {
    clear?.fill(0);
  }
}

function localPostgres(purpose, env = process.env) {
  if (!purposes.has(purpose)) throw new Error('UAM_LOCAL_POSTGRES_PURPOSE_INVALID');
  if (process.platform !== 'win32' || env.NODE_ENV === 'test' || env.RUN_DATABASE_TESTS === '1' || !env.LOCALAPPDATA) return null;

  let target;
  try {
    target = new URL(env.DATABASE_URL);
  } catch {
    return null;
  }
  if (!['postgresql:', 'postgres:'].includes(target.protocol)
    || !['localhost', '127.0.0.1', '[::1]'].includes(target.hostname)
    || (target.port || '5432') !== '5432'
    || target.pathname !== '/bolsa_trabajo') return null;

  const root = path.join(env.LOCALAPPDATA, 'UAMConnect');
  const settings = readSettings(root);
  if (settings === null) return null;
  if (!/^[\w-]+$/.test(settings?.vaultDirectory || '') || !(env.SystemRoot || env.SYSTEMROOT)) {
    throw new Error('UAM_LOCAL_POSTGRES_CONFIGURATION_INVALID');
  }
  const vault = path.join(root, 'Credentials', settings.vaultDirectory, 'roles.pgcred.dpapi');
  const role = 'uam_connect_' + purpose;
  target.username = role;
  target.password = readCredential(vault, role, env);
  return { connectionString: target.href, root, settings };
}

function useLocalPostgres(purpose) {
  const local = localPostgres(purpose);
  if (local) process.env.DATABASE_URL = local.connectionString;
}

module.exports = { localPostgres, useLocalPostgres, windowsCommand };
