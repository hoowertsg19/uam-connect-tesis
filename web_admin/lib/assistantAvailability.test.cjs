/* eslint-disable @typescript-eslint/no-require-imports */
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), Module = require('node:module');
const ts = require('typescript'), React = require('react'), { renderToStaticMarkup } = require('react-dom/server');
const cache = new Map();
function load(file) {
  if (cache.has(file)) return cache.get(file).exports;
  const m = new Module(file); cache.set(file, m); m.paths = Module._nodeModulePaths(path.dirname(file));
  m.require = name => {
    if (name === './admin-ui') return { errorMessage: (_error, fallback) => fallback };
    if (name.startsWith('@/') || name.startsWith('.')) {
      const base = name.startsWith('@/') ? path.resolve(name.slice(2)) : path.resolve(path.dirname(file), name);
      const target = [base, base + '.ts', base + '.tsx'].find(value => fs.existsSync(value) && fs.statSync(value).isFile());
      if (target && /\.tsx?$/.test(target)) return load(target);
    }
    return Module.createRequire(file)(name);
  };
  m._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } }).outputText, file);
  return m.exports;
}
const { ReviewAssistant } = load(path.resolve('components/admin/review-assistant.tsx'));
test('render real del asistente omite acciones que el servidor deshabilita', () => {
  const job = { id: 'fixture', hasPrevious: true, assistantAvailability: { available: false, message: 'Asistencia desactivada en este entorno.' } };
  const html = renderToStaticMarkup(React.createElement(ReviewAssistant, { job, onUseDraft() {} }));
  assert.match(html, /Revisión manual disponible/);
  assert.match(html, /Asistencia desactivada/);
  for (const title of ['Analizar oferta', 'Sugerir observaciones', 'Comparar cambios']) assert.ok(!html.includes(title));
  const available = renderToStaticMarkup(React.createElement(ReviewAssistant, { job: { ...job, assistantAvailability: { available: true } }, onUseDraft() {} }));
  for (const title of ['Analizar oferta', 'Sugerir observaciones', 'Comparar cambios']) assert.ok(available.includes(title));
});
