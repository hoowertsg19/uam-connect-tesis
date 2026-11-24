/* eslint-disable @typescript-eslint/no-require-imports */
const { test } = require("node:test");
const assert = require("node:assert/strict");
const ts = require("typescript"),
  fs = require("node:fs"),
  path = require("node:path"),
  Module = require("node:module");
const React = require("react"),
  { renderToStaticMarkup } = require("react-dom/server");
async function component() {
  const markdown = await import("react-markdown"),
    gfm = await import("remark-gfm");
  const filename = path.resolve("components/admin/vacancy-rich-text.tsx"),
    m = new Module(filename, module);
  m.paths = module.paths;
  m.require = (name) =>
    name === "react-markdown"
      ? { __esModule: true, default: markdown.default }
      : name === "remark-gfm"
        ? { __esModule: true, default: gfm.default }
        : require(name);
  m._compile(
    ts.transpileModule(fs.readFileSync(filename, "utf8"), {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
        jsx: ts.JsxEmit.ReactJSX,
        esModuleInterop: true,
      },
    }).outputText,
    filename,
  );
  return m.exports.VacancyRichText;
}
const loaded = component();
async function render(text) {
  return renderToStaticMarkup(React.createElement(await loaded, { text }));
}
test("la oferta representa negritas, listas, párrafos y encabezados sin mostrar sus marcadores", async () => {
  const html = await render(
    "**Practicante de Diseño Gráfico**\n\n## Responsabilidades\n\n* Diseñar en **Figma**.\n* Crear campañas.\n\n1. Presentar portafolio.\n2. Entrevista.",
  );
  assert.match(html, /<strong>Practicante de Diseño Gráfico<\/strong>/);
  assert.match(html, /<h3>Responsabilidades<\/h3>/);
  assert.match(html, /<ul>/);
  assert.match(html, /<ol>/);
  assert.match(html, /<strong>Figma<\/strong>/);
  assert.doesNotMatch(html, /\*\*Practicante|\* Diseñar|<h1/);
});
test("HTML, scripts, imágenes remotas y enlaces javascript no se ejecutan ni cargan", async () => {
  const html = await render(
    '<script>alert(1)</script>\n\n<img src="https://example.invalid/tracker" onerror="alert(2)">\n\n![Foto](https://example.invalid/tracker.png)\n\n[Enlace](javascript:alert%281%29)',
  );
  assert.doesNotMatch(html, /<script|<img|onerror=|href="javascript:/i);
  assert.doesNotMatch(html, /tracker\.png/);
});
test("enlaces externos conservan destino y protección de nueva pestaña; tablas tienen desplazamiento propio", async () => {
  const html = await render(
    "[Sitio de la empresa](https://example.invalid)\n\n| Puesto | Horario |\n| --- | --- |\n| Diseño | Medio tiempo |",
  );
  assert.match(html, /href="https:\/\/example.invalid"/);
  assert.match(html, /rel="noopener noreferrer"/);
  assert.match(html, /target="_blank"/);
  assert.match(html, /role="region"/);
  assert.match(html, /aria-label="Tabla de la oferta"/);
  assert.match(html, /<table>/);
});
test("un campo vacío muestra un estado de lectura claro", async () => {
  assert.match(
    await render("  "),
    /La empresa todavía no ha añadido esta información/,
  );
});
