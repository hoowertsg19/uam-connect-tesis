'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { parse } = require('dotenv');
const { windowsCommand } = require('../src/config/localPostgres');
const { createMailer } = require('../src/utils/mailer');
const { verifyMail } = require('./verify-mail.cjs');
const { verifyAi } = require('./verify-ai.cjs');

const REVEAL = "$ErrorActionPreference='Stop'; $s=ConvertTo-SecureString -String ([Console]::In.ReadToEnd()); [Console]::Write([System.Net.NetworkCredential]::new('', $s).Password)";
const PROTECT = "$ErrorActionPreference='Stop'; $s=ConvertTo-SecureString -String ([Console]::In.ReadToEnd()) -AsPlainText -Force; [Console]::Write((ConvertFrom-SecureString -SecureString $s))";
const providerToken = /^[a-zA-Z0-9._~+/=-]{8,256}$/;

function replaceCredentials(text, updates) {
  const before = parse(text);
  let result = text;
  for (const [name, value] of Object.entries(updates)) {
    if (!['SMTP_PASS', 'GEMINI_API_KEY', 'CLOUDINARY_API_KEY', 'CLOUDINARY_API_SECRET'].includes(name)
      || !providerToken.test(value) || !before[name] || before[name] === value) {
      throw new Error('SEC01_REPLACEMENT_REJECTED');
    }
    const key = new RegExp(`^([ \\t]*(?:export[ \\t]+)?${name}[ \\t]*=[ \\t]*)([^\\r\\n]*)(?=\\r?$)`, 'gm');
    const matches = [...result.matchAll(key)];
    if (matches.length !== 1) throw new Error('SEC01_CONFIGURATION_AMBIGUOUS');
    const rhs = matches[0][2];
    const comment = rhs.match(/^(?:"[^"]*"|'[^']*'|`[^`]*`|[^#]*?)([ \t]*(?:#.*)?)$/)?.[1];
    if (comment === undefined) throw new Error('SEC01_CONFIGURATION_AMBIGUOUS');
    result = result.replace(key, (_line, prefix) => prefix + value + comment);
  }
  const after = parse(result);
  for (const [key, previous] of Object.entries(before)) {
    if (after[key] !== (updates[key] ?? previous)) throw new Error('SEC01_CONFIGURATION_ROUNDTRIP_FAILED');
  }
  return result;
}

function readDpapi(file, parseValue) {
  const bytes = windowsCommand(REVEAL, { input: fs.readFileSync(file), env: process.env });
  try {
    return parseValue(bytes.toString('utf8'));
  } finally {
    bytes.fill(0);
  }
}

function validateProviderSecret(value, previous) {
  if (!providerToken.test(value || '') || value === previous) throw new Error('SEC01_CANDIDATE_REJECTED');
}

async function verifyCloudinary(env, root) {
  const { v2: cloudinary } = require('cloudinary');
  const { cloudinaryReader, unseal } = require('./migrate-images-to-r2.js');
  const { checksum } = require('../src/services/imageStorage');
  const journal = path.join(root, 'PhotoMigrations', 'r2-local-20261116-034813-d9d13fca');
  const key = readDpapi(path.join(journal, 'key.dpapi'), (text) => {
    if (!/^[a-f0-9]{64}$/.test(text.trim())) throw new Error('SEC01_JOURNAL_KEY_INVALID');
    return Buffer.from(text.trim(), 'hex');
  });
  try {
    const plan = unseal(fs.readFileSync(path.join(journal, 'recovery.bin')), key);
    if (!Array.isArray(plan.rows) || plan.rows.length !== 4) throw new Error('SEC01_JOURNAL_COUNT_WRONG');
    cloudinary.config({ cloud_name: env.CLOUDINARY_CLOUD_NAME, api_key: env.CLOUDINARY_API_KEY, api_secret: env.CLOUDINARY_API_SECRET });
    const ping = await cloudinary.api.ping({ timeout: 10000 });
    if (ping.status !== 'ok') throw new Error('SEC01_CLOUDINARY_AUTH_FAILED');
    const read = cloudinaryReader(cloudinary);
    const samples = await Promise.all(plan.rows.map(async (row) => {
      const image = await read(row);
      try {
        return checksum(image) === row.sourceHash;
      } finally {
        image.fill(0);
      }
    }));
    if (!samples.every(Boolean)) throw new Error('SEC01_CLOUDINARY_RECOVERY_MISMATCH');
    return { originalsVerified: samples.length };
  } finally {
    key.fill(0);
  }
}

function install(file, before, next, vaultDirectory) {
  if (!fs.readFileSync(file).equals(before)) throw new Error('SEC01_CONFIGURATION_CHANGED');
  const id = randomUUID();
  const rollback = path.join(vaultDirectory, `sec01.previous-${id}.dpapi`);
  const source = Buffer.from(before.toString('base64'));
  try {
    const protectedBytes = windowsCommand(PROTECT, { input: source, env: process.env });
    if (!/^[a-f0-9]+$/i.test(protectedBytes.toString())) throw new Error('SEC01_BACKUP_INVALID');
    fs.writeFileSync(rollback, protectedBytes, { flag: 'wx', mode: 0o600 });
  } finally {
    source.fill(0);
  }
  const recovered = readDpapi(rollback, (text) => Buffer.from(text, 'base64'));
  try {
    if (!recovered.equals(before)) throw new Error('SEC01_BACKUP_INVALID');
  } finally {
    recovered.fill(0);
  }

  const temporary = file + '.sec01-' + id;
  fs.writeFileSync(temporary, '', { flag: 'wx', mode: 0o600 });
  try {
    windowsCommand("$ErrorActionPreference='Stop'; $acl=Get-Acl -LiteralPath $env:UAM_SEC01_ENV; Set-Acl -LiteralPath $env:UAM_SEC01_TEMP -AclObject $acl; if((Get-Acl -LiteralPath $env:UAM_SEC01_TEMP).Sddl -cne $acl.Sddl){throw 'ACL_MISMATCH'}", {
      env: process.env, variables: { UAM_SEC01_TEMP: temporary, UAM_SEC01_ENV: file },
    });
    const fd = fs.openSync(temporary, 'w');
    try {
      fs.writeFileSync(fd, next, 'utf8');
      fs.fsyncSync(fd);
    } finally {
      fs.closeSync(fd);
    }
    if (!fs.readFileSync(file).equals(before)) throw new Error('SEC01_CONFIGURATION_CHANGED');
    fs.renameSync(temporary, file);
  } finally {
    if (fs.existsSync(temporary)) fs.unlinkSync(temporary);
  }
  return rollback;
}

async function main(args) {
  if (process.platform !== 'win32' || args.length !== 1 || args[0] !== '--apply') throw new Error('SEC01_EXPLICIT_APPLY_REQUIRED');
  const root = path.join(process.env.LOCALAPPDATA, 'UAMConnect');
  const profile = JSON.parse(fs.readFileSync(path.join(root, 'postgres-local.json'), 'utf8'));
  if (!/^[\w-]+$/.test(profile.vaultDirectory || '')) throw new Error('SEC01_INVALID_VAULT_PROFILE');
  const vaultDirectory = path.join(root, 'Credentials', profile.vaultDirectory);
  const staged = readDpapi(path.join(vaultDirectory, 'sec01.pending.dpapi'), JSON.parse);
  const file = path.resolve(__dirname, '../.env');
  if (!fs.lstatSync(file).isFile()) throw new Error('SEC01_CONFIGURATION_INVALID');
  const before = fs.readFileSync(file);
  const env = parse(before);
  const results = {};
  const updates = {};
  const verify = async (provider, names, run) => {
    if (!names.some((name) => Object.hasOwn(staged, name))) return;
    try {
      for (const name of names) validateProviderSecret(staged[name], env[name]);
      const candidate = Object.fromEntries(names.map((name) => [name, staged[name]]));
      replaceCredentials(before.toString('utf8'), candidate);
      results[provider] = { verified: true, ...(await run({ ...env, ...candidate })) };
      Object.assign(updates, candidate);
    } catch (error) {
      results[provider] = { verified: false, code: /^SEC01_[A-Z_]+$/.test(error.message) ? error.message : 'SEC01_VERIFY_FAILED' };
    }
  };
  await verify('smtp', ['SMTP_PASS'], async (next) => {
    if (next.SMTP_HOST !== 'smtp.gmail.com' || !['465', '587'].includes(next.SMTP_PORT) || next.MAIL_MODE !== 'smtp') throw new Error('SEC01_SMTP_ENDPOINT_CHANGED');
    if (await verifyMail({ mailer: createMailer({ env: next }), write() {} })) throw new Error('SEC01_SMTP_AUTH_FAILED');
    return { mailSent: false };
  });
  await verify('gemini', ['GEMINI_API_KEY'], async (next) => {
    if (await verifyAi({ env: next, basic: true, write() {} })) throw new Error('SEC01_GEMINI_PROBE_FAILED');
    return { syntheticRequest: true };
  });
  await verify('cloudinary', ['CLOUDINARY_API_KEY', 'CLOUDINARY_API_SECRET'], (next) => verifyCloudinary(next, root));
  const installed = Object.keys(updates);
  const recovery = installed.length ? install(file, before, replaceCredentials(before.toString('utf8'), updates), vaultDirectory) : undefined;
  console.log(JSON.stringify({ installed, results, recovery, postgresPrepared: Boolean(staged.POSTGRES_NEXT_PASSWORD) }));
  if (Object.values(results).some((result) => !result.verified)) process.exitCode = 1;
}

if (require.main === module) main(process.argv.slice(2)).catch((error) => {
  console.error(/^SEC01_[A-Z_]+$/.test(error.message) ? error.message : 'SEC01_PROVIDER_APPLICATION_FAILED');
  process.exitCode = 1;
});

module.exports = { replaceCredentials };
