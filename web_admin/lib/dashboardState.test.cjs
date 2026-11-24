/* eslint-disable @typescript-eslint/no-require-imports */
const { test } = require("node:test");
const assert = require("node:assert/strict");
const ts = require("typescript");
const fs = require("node:fs");
const Module = require("node:module");
const m = new Module("state");
m._compile(
  ts.transpileModule(fs.readFileSync("lib/dashboardState.ts", "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS },
  }).outputText,
  "state.js",
);
const { notificationDestination, paginateRows } = m.exports;
test("destinos basados en tipo y metadatos, nunca frases", () => {
  assert.equal(
    notificationDestination({
      type: "ACCOUNT_VERIFICATION",
      metadata: { subjectUserId: "u" },
      message: "Texto nuevo",
    }),
    "/dashboard/usuarios/u",
  );
  assert.equal(
    notificationDestination({
      type: "COMPANY_APPROVAL",
      metadata: { companyUserId: "u" },
    }),
    "/dashboard/empresas/u",
  );
  assert.equal(
    notificationDestination({
      type: "VACANCY_STATUS",
      metadata: { jobId: "j" },
    }),
    "/dashboard/vacantes/j",
  );
  assert.equal(
    notificationDestination({
      type: "GENERIC",
      message: "nueva vacante publicado",
    }),
    null,
  );
});
test("paginaciÃ³n de 51 filas sin perder resultados y ajuste tras eliminaciÃ³n", () => {
  const rows = Array.from({ length: 51 }, (_, i) => i);
  assert.equal(paginateRows(rows, 3).rows.length, 11);
  assert.equal(paginateRows(rows.slice(0, 20), 3).page, 1);
  assert.deepEqual(
    [1, 2, 3].flatMap((p) => paginateRows(rows, p).rows),
    rows,
  );
  assert.equal(paginateRows([], 8).page, 1);
});

test("enlaces de aviso codifican identificadores y rechazan valores vacíos", () => {
  assert.equal(
    notificationDestination({
      type: "NEW_VACANCY",
      metadata: { jobId: "x/y?redirect=outside" },
    }),
    "/dashboard/vacantes/x%2Fy%3Fredirect%3Doutside",
  );
  assert.equal(
    notificationDestination({
      type: "COMPANY_APPROVAL",
      metadata: { companyProfileId: "p", companyUserId: "u" },
    }),
    "/dashboard/empresas/p",
  );
  assert.equal(
    notificationDestination({ type: "NEW_VACANCY", metadata: { jobId: "" } }),
    null,
  );
});
