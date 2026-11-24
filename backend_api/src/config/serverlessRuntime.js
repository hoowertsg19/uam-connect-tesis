'use strict';

const path = require('node:path');
const os = require('node:os');
const fs = require('node:fs/promises');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');

const serverless = () => process.env.VERCEL === '1' || process.env.UAM_SERVERLESS === '1';
let preparedPdf;
async function prepareBundledPdf() {
  const bundle = require('../../vendor/qpdf/runtime.json');
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'uam-qpdf-runtime-'));
  const binary = path.join(directory, 'qpdf');
  try {
    await fs.writeFile(binary, Buffer.from(bundle.binary, 'base64'), { mode: 0o700, flag: 'wx' });
    for (const { names, data } of bundle.libraries) {
      const [primary, ...aliases] = names;
      await fs.writeFile(path.join(directory, primary), Buffer.from(data, 'base64'), { mode: 0o600, flag: 'wx' });
      for (const alias of aliases) await fs.symlink(primary, path.join(directory, alias));
    }
    return { directory, binary };
  } catch (error) {
    await fs.rm(directory, { recursive: true, force: true });
    throw error;
  }
}
async function pdfCommand() {
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) =>
    /^(?:PATH|SYSTEMROOT|WINDIR|LANG|LC_[A-Z]+|LD_LIBRARY_PATH)$/i.test(key)));
  const override = process.env.VERCEL === '1' ? undefined : process.env.QPDF_BINARY;
  if (!serverless() || override) return { binary: override || 'qpdf', env };
  if (!preparedPdf) {
    preparedPdf = prepareBundledPdf().catch(() => {
      preparedPdf = undefined;
      throw Object.assign(new Error('PDF_VALIDATOR_UNAVAILABLE'), { code: 'PDF_VALIDATOR_UNAVAILABLE' });
    });
  }
  const { directory, binary } = await preparedPdf;
  env.LD_LIBRARY_PATH = [directory, env.LD_LIBRARY_PATH].filter(Boolean).join(path.delimiter);
  return { binary, env };
}

let probe;
async function validateServerlessDependencies() {
  if (!serverless()) return;
  if (process.env.CV_STORAGE_DRIVER !== 'r2' || process.env.IMAGE_STORAGE_PROVIDER !== 'r2') throw new Error('SERVERLESS_R2_REQUIRED');
  require('../services/r2Documents').documentStore.assertConfigured();
  if (!probe) {
    probe = pdfCommand()
      .then(({ binary, env }) => promisify(execFile)(binary, ['--version'], { env, timeout: 1200, maxBuffer: 4096 }))
      .then(({ stdout }) => { if (!/^qpdf version \d+\./.test(stdout)) throw new Error('PDF_VALIDATOR_UNAVAILABLE'); })
      .catch(error => { probe = undefined; throw error; });
  }
  await probe;
}
module.exports = { serverless, pdfCommand, validateServerlessDependencies };
