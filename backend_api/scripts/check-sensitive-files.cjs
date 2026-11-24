'use strict';
const { execFileSync } = require('node:child_process');

function sensitivePath(value) {
  const p = value.replaceAll('\\', '/').toLowerCase();
  const name = p.split('/').at(-1);
  const example = /\.env(?:\.[a-z0-9_-]+)*\.example$/.test(name) || name === '.env.example';
  const migration = /^backend_api\/prisma\/migrations\/[a-z0-9_-]+\/migration\.sql$/.test(p);
  return (!example && (name === '.env' || name.startsWith('.env.') || name.endsWith('.env')))
    || /\.(?:pdf|jks|keystore|p12|pfx|key|pem|dump|kdbx)$/.test(name) || (name.endsWith('.sql') && !migration)
    || /(?:^|\/)(?:uploads|data|outputs|output|node_modules|build)\//.test(p)
    || name === 'key.properties' || name === 'credentials.json'
    || /^service[-_]account.*\.json$/.test(name);
}

function checkStaged(cwd = process.cwd()) {
  const files = execFileSync('git', ['diff', '--cached', '--name-only', '--diff-filter=ACMR', '-z'], { cwd, encoding: 'utf8' }).split('\0').filter(Boolean);
  const rejected = files.filter(sensitivePath);
  // No imprimir nombres potencialmente personales ni contenidos.
  return { checked: files.length, rejected: rejected.length, ok: rejected.length === 0 };
}
if (require.main === module) {
  try {
    const result = checkStaged();
    console.log(JSON.stringify(result));
    if (!result.ok) { console.error('Retira del índice archivos de datos, documentos o credenciales. No se imprimieron sus nombres/contenidos.'); process.exitCode = 1; }
  } catch { console.error('No se pudo comprobar el índice Git.'); process.exitCode = 1; }
}
module.exports = { sensitivePath, checkStaged };
