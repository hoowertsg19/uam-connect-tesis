/* eslint-disable @typescript-eslint/no-require-imports */
const test = require("node:test"),
  assert = require("node:assert/strict"),
  fs = require("node:fs"),
  Module = require("node:module"),
  ts = require("typescript");
const m = new Module("presentation");
m._compile(
  ts.transpileModule(fs.readFileSync("lib/adminPresentation.ts", "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS },
  }).outputText,
  "presentation.js",
);
const ui = m.exports;
test("las etiquetas internas se traducen sin exponer códigos en la presentación", () => {
  const raw = "EV_JOB_04: La oferta PENDING_APPROVAL pasa a OPEN (RN-10)";
  const visible = ui.readableText(raw);
  assert.match(visible, /Pendiente de revisión.*Activa/);
  assert.doesNotMatch(visible, /EV_|PENDING_APPROVAL|RN-/);
  assert.equal(ui.statusLabel("FUTURE_STATE"), "Sin especificar");
  assert.equal(ui.eventLabel("EV_JOB_04: datos internos"), "Vacante publicada");
  assert.equal(ui.sourceLabel("APPLICATION"), "Postulaciones");
});
test("períodos de reporte rechazan fechas imposibles y límites invertidos", () => {
  assert.equal(ui.reportDateRange("2024-02-29", "2024-03-01"), null);
  assert.ok(ui.reportDateRange("2026-02-29", "2026-03-01"));
  assert.ok(ui.reportDateRange("2026-10-31", "2026-10-01"));
  assert.ok(ui.reportDateRange("", "2026-10-31"));
});
