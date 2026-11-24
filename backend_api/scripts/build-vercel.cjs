'use strict';

const { createHash } = require('node:crypto');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');

const version = '12.4.2';
const artifacts = {
  x64: { arch: 'x86_64', sha256: 'db367d897829f22c4198ce1094143c9d467bd6ee7dfabc44ba6f02056b24f8b1' },
  arm64: { arch: 'aarch64', sha256: '8fd9d009eb0838398180a603f2cf76531e5c68a4ecc8847598e0a1ccb1d3b600' },
};
const root = path.resolve(__dirname, '..');

async function build() {
  const artifact = artifacts[process.arch];
  if (process.platform !== 'linux' || !artifact) throw new Error('QPDF_BUILD_REQUIRES_LINUX');
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'uam-qpdf-build-'));
  try {
    const source = 'qpdf-' + version + '-bin-linux-' + artifact.arch;
    const response = await fetch('https://github.com/qpdf/qpdf/releases/download/v' + version + '/' + source + '.zip',
      { signal: AbortSignal.timeout(40000) });
    if (!response.ok || !response.body) throw new Error('QPDF_DOWNLOAD_FAILED');
    const chunks = [];
    let total = 0;
    for await (const chunk of response.body) {
      total += chunk.length;
      if (total > 8 * 1024 * 1024) throw new Error('QPDF_ARCHIVE_TOO_LARGE');
      chunks.push(chunk);
    }
    const archive = Buffer.concat(chunks);
    if (createHash('sha256').update(archive).digest('hex') !== artifact.sha256) throw new Error('QPDF_SHA256_MISMATCH');

    const zip = path.join(tmp, 'qpdf.zip');
    const extracted = path.join(tmp, 'payload');
    await fs.writeFile(zip, archive);
    execFileSync('unzip', ['-q', zip, '-d', extracted]);
    const entries = await fs.readdir(extracted, { withFileTypes: true });
    const unpacked = entries.length === 1 && entries[0].isDirectory() ? path.join(extracted, entries[0].name) : extracted;
    const bundle = path.join(root, 'vendor', 'qpdf');
    const qpdf = path.join(unpacked, 'bin', 'qpdf');
    const libraryDir = path.join(unpacked, 'lib');
    // Directorio generado en el build, con nombre fijo y fuera del código fuente.
    await fs.rm(bundle, { recursive: true, force: true });
    await fs.mkdir(bundle, { recursive: true });
    const libraries = new Map();
    for (const name of (await fs.readdir(libraryDir)).sort()) {
      if (!/^[a-z0-9_.+-]+\.so(?:\.\d+)*$/i.test(name)) continue;
      const source = await fs.realpath(path.join(libraryDir, name));
      if (!libraries.has(source)) libraries.set(source, []);
      libraries.get(source).push(name);
    }
    const entriesForRuntime = await Promise.all([...libraries].map(async ([source, names]) => ({
      names, data: (await fs.readFile(source)).toString('base64'),
    })));
    // Vercel puede omitir bibliotecas compartidas al trazar el árbol de la función.
    // Un único archivo de datos conserva los SONAME y evita copiar sus aliases.
    await fs.writeFile(path.join(bundle, 'runtime.json'), JSON.stringify({
      binary: (await fs.readFile(qpdf)).toString('base64'), libraries: entriesForRuntime,
    }));
    for (const entry of await fs.readdir(unpacked)) {
      if (/^(?:license|notice|copying)/i.test(entry) && (await fs.stat(path.join(unpacked, entry))).isFile()) {
        await fs.copyFile(path.join(unpacked, entry), path.join(bundle, entry));
      }
    }
    const output = execFileSync(qpdf, ['--version'], {
      env: { PATH: process.env.PATH, LD_LIBRARY_PATH: libraryDir }, timeout: 3000, encoding: 'utf8',
    });
    if (!output.includes('qpdf version ' + version)) throw new Error('QPDF_VERSION_MISMATCH');
    console.log('qpdf ' + version + ' SHA-256 y ejecución verificados.');
    // El constructor Other de Vercel espera el directorio de salida estática.
    await fs.mkdir(path.join(root, 'public'), { recursive: true });
    await fs.writeFile(path.join(root, 'public', 'robots.txt'), 'User-agent: *\nDisallow: /\n');
    execFileSync(process.execPath, [require.resolve('prisma/build/index.js'), 'generate'], {
      cwd: root, env: { ...process.env, DOTENV_CONFIG_PATH: path.join(tmp, 'no-env') }, stdio: 'inherit',
    });
  } finally {
    await fs.rm(tmp, { recursive: true, force: true });
  }
}
build().catch((error) => { console.error(error.code || error.message); process.exitCode = 1; });
