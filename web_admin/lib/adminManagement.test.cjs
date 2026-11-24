/* eslint-disable @typescript-eslint/no-require-imports */
const { test } = require("node:test"),
  assert = require("node:assert/strict"),
  ts = require("typescript"),
  fs = require("node:fs"),
  Module = require("node:module");
const m = new Module("adminManagement");
let calls = [];
let response;
m.require = (name) => {
  if (name === "./apiClient")
    return {
      request: async (path, options) => {
        calls.push({ path, options });
        if (response instanceof Error) throw response;
        return response;
      },
    };
  return require(name);
};
m._compile(
  ts.transpileModule(fs.readFileSync("lib/adminManagement.ts", "utf8"), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText,
  "adminManagement.js",
);
const api = m.exports;
test('el panel sólo ofrece asistencia si el servidor anuncia disponibilidad', () => {
  assert.equal(api.canConsultAssistant({}), false);
  assert.equal(api.canConsultAssistant({ assistantAvailability: { available: false, message: 'Revisión manual' } }), false);
  assert.equal(api.canConsultAssistant({ assistantAvailability: { available: true } }), true);
});
test("bandeja envía filtros y paginación con codificación segura", async () => {
  calls = [];
  response = {
    rows: [],
    pagination: { page: 1, total: 0, totalPages: 1, limit: 12 },
    counts: {},
  };
  await api.getManagementList("jobs", {
    status: "CLOSED",
    search: "Diseño & Datos",
    page: 2,
  });
  const url = new URL(calls[0].path, "https://fixture.test");
  assert.equal(url.searchParams.get("search"), "Diseño & Datos");
  assert.equal(url.searchParams.get("page"), "2");
  assert.equal(url.searchParams.get("status"), "CLOSED");
});
test("las tres consultas IA conservan el envío y nunca usan endpoints de decisión", async () => {
  for (const mode of ["analyze", "observations", "compare"]) {
    calls = [];
    response = {};
    await api.consultReviewAssistant("job/id", mode, "request-1");
    assert.equal(calls.length, 1);
    assert.equal(calls[0].path, "/admin/workspace/jobs/job%2Fid/assistant");
    assert.equal(calls[0].options.method, "POST");
    assert.deepEqual(JSON.parse(calls[0].options.body), {
      mode,
      reviewRequestEventId: "request-1",
    });
  }
});
test("fallo de asistente se propaga y no produce un borrador de éxito", async () => {
  response = new Error("servicio no disponible");
  await assert.rejects(
    api.consultReviewAssistant("j", "analyze", "r"),
    /servicio no disponible/,
  );
});
test("espera usa horas, días y singular sin exponer datos técnicos", () => {
  assert.equal(api.waitingLabel(0), "Menos de una hora");
  assert.equal(api.waitingLabel(23), "23 h en espera");
  assert.equal(api.waitingLabel(24), "1 día en espera");
  assert.equal(api.waitingLabel(72), "3 días en espera");
});
