/* eslint-disable @typescript-eslint/no-require-imports */
const { test, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const ts = require("typescript");
const fs = require("node:fs");
const Module = require("node:module");
const source = fs.readFileSync("lib/apiClient.ts", "utf8");
const m = new Module("apiClient");
m._compile(
  ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText,
  "apiClient.js",
);
const api = m.exports;
const storage = () => {
  const data = new Map();
  return {
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => data.set(k, v),
    removeItem: (k) => data.delete(k),
  };
};
let calls = [];
let reply;
beforeEach(() => {
  global.localStorage = storage();
  global.sessionStorage = storage();
  global.window = { localStorage, sessionStorage, dispatchEvent: () => {} };
  calls = [];
  reply = {
    status: 200,
    body: {
      success: true,
      data: {
        token: "jwt",
        user: { id: "1", role: "ADMIN" },
        mustChangePassword: false,
      },
    },
  };
  global.fetch = async (url, options) => {
    calls.push({ url, options });
    return new Response(JSON.stringify(reply.body), { status: reply.status });
  };
});

test('aviso público usa contrato API sin token, caché ni cambios de sesión', async () => {
  localStorage.setItem('uam_admin_token', 'private-fixture');
  reply.body = { success: true, data: { version: 'v3', registrationAvailable: true, content: 'Aviso ficticio' } };
  const policy = await api.getPublicPrivacyPolicy();
  assert.equal(policy.version, 'v3');
  assert.ok(calls[0].url.endsWith('/auth/privacy-policy'));
  assert.equal(calls[0].options.headers, undefined);
  assert.equal(calls[0].options.credentials, 'omit');
  assert.equal(calls[0].options.cache, 'no-store');
  assert.equal(localStorage.getItem('uam_admin_token'), 'private-fixture');
  reply.status = 503;
  await assert.rejects(api.getPublicPrivacyPolicy(), /No se pudo consultar/);
});
test("pasantías comparte filtros entre vista, PDF y XLSX con el token activo", async () => {
  sessionStorage.setItem("uam_admin_token", "jwt");
  reply.body = { success: true, data: { totals: { period: { commitments: 2 } } } };
  const filters = {
    companyProfileId: "company-qa",
    programCode: "Sintético QA/B",
    outcome: "NOT_HIRED",
    startDate: "2025-01-01",
  };
  const downloads = [];
  global.document = {
    body: { appendChild() {} },
    createElement() {
      return { click() { downloads.push(this.download); }, remove() {} };
    },
  };
  try {
    assert.equal((await api.getInternshipReport(filters)).totals.period.commitments, 2);
    await api.exportInternshipReport("pdf", filters);
    await api.exportInternshipReport("xlsx", filters);
    assert.deepEqual(downloads, ["reporte-pasantias-uam.pdf", "reporte-pasantias-uam.xlsx"]);
    assert.deepEqual(calls.map(({ url, options }) => {
      assert.equal(new Headers(options.headers).get("Authorization"), "Bearer jwt");
      const query = new URL(url).searchParams;
      query.delete("format");
      return Object.fromEntries(query);
    }), Array(3).fill({ section: "internships", ...filters }));
  } finally {
    delete global.document;
  }
});
test("pasantías oculta el bloque con backend anterior y propaga una sesión revocada", async () => {
  sessionStorage.setItem("uam_admin_token", "jwt");
  reply = { status: 404, body: { success: false, message: "Ruta no disponible" } };
  assert.deepEqual(await api.getInternshipReportsAvailability(), { enabled: false });
  assert.equal(sessionStorage.getItem("uam_admin_token"), "jwt");
  reply = { status: 401, body: { success: false, message: "Sesión vencida" } };
  await assert.rejects(api.exportInternshipReport("pdf", {}), (error) => error.statusCode === 401);
  assert.equal(sessionStorage.getItem("uam_admin_token"), null);
});
test("procedencia privada se consulta solo por ruta dedicada, autenticada y sin caché", async () => {
  sessionStorage.setItem("uam_admin_token", "fixture");
  const controller = new AbortController();
  reply.body = { success: true, data: { originCountry: "Nicaragua", nationality: "España", department: "Managua", municipality: "Ciudad Sandino" } };
  assert.equal((await api.getPersonalOrigin("participant-qa", controller.signal)).municipality, "Ciudad Sandino");
  assert.match(calls[0].url, /\/admin\/workspace\/participants\/participant-qa\/personal-information$/);
  assert.equal(new Headers(calls[0].options.headers).get("Authorization"), "Bearer fixture");
  assert.equal(calls[0].options.signal, controller.signal);
  assert.equal(calls[0].options.cache, "no-store");
});
test("la consulta privada denegada conserva la sesión y el backend anterior oculta el apartado", async () => {
  sessionStorage.setItem("uam_admin_token", "fixture");
  reply = { status: 404, body: { success: false, message: "Función desactivada" } };
  assert.deepEqual(await api.getPersonalOriginAvailability("participant-qa"), { enabled: false });
  reply = { status: 403, body: { success: false, message: "Requiere autorización" } };
  await assert.rejects(api.getPersonalOrigin("participant-qa", new AbortController().signal), e => e.statusCode === 403);
  assert.equal(sessionStorage.getItem("uam_admin_token"), "fixture");
});
for (const status of [200, 401]) {
  test(`una respuesta privada HTTP ${status} de la sesión anterior se descarta`, async () => {
    sessionStorage.setItem("uam_admin_token", "primera-sesion");
    let complete;
    global.fetch = () => new Promise(resolve => { complete = resolve; });
    const reading = api.getPersonalOrigin("participant-qa", new AbortController().signal);
    sessionStorage.setItem("uam_admin_token", "segunda-sesion");
    const body = status === 200
      ? { success: true, data: { ethnicity: { state: "DECLARED", value: "Declaración sintética" } } }
      : { success: false, message: "Sesión revocada" };
    complete(new Response(JSON.stringify(body), { status }));
    await assert.rejects(reading, error => error.name === "AbortError");
    assert.equal(sessionStorage.getItem("uam_admin_token"), "segunda-sesion");
  });
}
test("una respuesta 401 anterior de la disponibilidad privada no invalida la sesión nueva", async () => {
  sessionStorage.setItem("uam_admin_token", "sesion-anterior");
  let complete;
  global.fetch = () => new Promise(resolve => { complete = resolve; });
  const reading = api.getPersonalOriginAvailability("participant-qa");
  sessionStorage.setItem("uam_admin_token", "sesion-vigente");
  complete(new Response(JSON.stringify({ success: false, message: "Sesión revocada" }), { status: 401 }));
  const result = await reading.catch(error => error.name);
  assert.equal(sessionStorage.getItem("uam_admin_token"), "sesion-vigente");
  assert.equal(result, "AbortError");
});
test("el expediente privado cambia de ámbito tras otra sesión y se invalida al cerrar sesión", async () => {
  global.window = new EventTarget();
  localStorage.setItem("uam_admin_token", "operador-a");
  const first = api.getPrivateAdminSession();
  assert.equal(typeof first, "number");
  const observed = [];
  const unsubscribe = api.subscribePrivateAdminSession(() => observed.push(api.getPrivateAdminSession()));
  localStorage.setItem("uam_admin_token", "operador-b");
  window.dispatchEvent(new Event("storage"));
  assert.equal(typeof observed[0], "number");
  assert.notEqual(observed[0], first);
  await api.logoutAdmin();
  assert.deepEqual(observed, [observed[0], null]);
  unsubscribe();
  window.dispatchEvent(new Event("storage"));
  assert.equal(observed.length, 2);
});
test("sesión sin recordar usa sessionStorage y borra persistencia previa", async () => {
  localStorage.setItem("uam_admin_token", "old");
  await api.loginAdmin({ email: "a@b.c", password: "x" }, false);
  assert.equal(localStorage.getItem("uam_admin_token"), null);
  assert.equal(sessionStorage.getItem("uam_admin_token"), "jwt");
});
test("la sesión permanece por pestaña incluso si un consumidor antiguo pide recordarla", async () => {
  await api.loginAdmin({ email: "a@b.c", password: "x" }, true);
  reply.body = {
    success: true,
    data: {
      metrics: {
        pendingTasks: { value: 0 },
        activeCompanies: { value: 0 },
        publishedJobs: { value: 0 },
        selectedParticipants: { value: 0 },
      },
    },
  };
  await api.getDashboardMetrics();
  assert.equal(localStorage.getItem("uam_admin_token"), null);
  assert.equal(sessionStorage.getItem("uam_admin_token"), "jwt");
  assert.equal(new Headers(calls[1].options.headers).get("Authorization"), "Bearer jwt");
});
for (const status of [401, 403, 409, 500])
  test(`HTTP ${status} falla sin inventar datos y limpia solamente 401`, async () => {
    sessionStorage.setItem("uam_admin_token", "jwt");
    reply = { status, body: { success: false, message: "Denegado" } };
    await assert.rejects(
      api.getDashboardMetrics(),
      (e) => e.statusCode === status,
    );
    assert.equal(
      sessionStorage.getItem("uam_admin_token"),
      status === 401 ? null : "jwt",
    );
  });
test("padrón conserva metadatos de fuente Excel y vacío real", async () => {
  reply.body = {
    success: true,
    data: {
      records: [],
      pagination: { total: 0 },
      source: { id: "s", sha256: "abc", filename: "padron.xlsx" },
    },
  };
  const data = await api.getInstitutionalRecords();
  assert.deepEqual(data.records, []);
  assert.equal(data.source.id, "s");
});
test("participantes normaliza perfil anidado sin perder CIF", async () => {
  reply.body = {
    success: true,
    data: [
      {
        id: "p",
        role: "STUDENT",
        email: "e",
        studentProfile: {
          cif: "00000001",
          firstName: "Ana",
          institutionalRecord: { active: true, academicStatus: "STUDENT" },
        },
      },
    ],
  };
  const [p] = await api.getParticipants();
  assert.equal(p.cif, "00000001");
  assert.equal(p.institutionalMatch, true);
  assert.equal(p.lastName, "");
});
test("recuperación exige email y verifica OTP con contrato universal", async () => {
  await assert.rejects(
    api.resetPassword({ token: "123456", newPassword: "Segura1!" }),
  );
  await api.verifyPasswordOtp({ email: "a@b.c", otp: "123456" });
  assert.equal(JSON.parse(calls[0].options.body).otp, "123456");
  assert.match(calls[0].url, /auth\/verify-otp$/);
});
test("cambio de clave requiere fuerza y cierra sesión al confirmar", async () => {
  assert.equal(api.isStrongPassword("abcdefgh"), false);
  assert.equal(api.isStrongPassword("Segura1!"), true);
  sessionStorage.setItem("uam_admin_token", "jwt");
  reply.body = { success: true, data: { requiresLogin: true } };
  await api.changeInitialPassword({
    currentPassword: "old",
    newPassword: "Segura1!",
  });
  assert.equal(sessionStorage.getItem("uam_admin_token"), null);
});
test("decisión conserva identidad de solicitud en revisión", async () => {
  await api.updateJobStatus("j", {
    status: "OPEN",
    reviewRequestEventId: "ev-1",
  });
  assert.equal(JSON.parse(calls[0].options.body).reviewRequestEventId, "ev-1");
});
test("auditoría vacía permanece vacía", async () => {
  reply.body = { success: true, data: { events: [] } };
  assert.deepEqual((await api.getAuditLogs()).events, []);
});
test("auditoría malformada falla en vez de parecer vacía", async () => {
  reply.body = { success: true, data: {} };
  await assert.rejects(api.getAuditLogs());
});
test("configuración incompleta falla sin mostrar parámetros supuestos", async () => {
  reply.body = { success: true, data: {} };
  await assert.rejects(api.getSettings());
});
test("métricas incompletas fallan sin mostrar ceros supuestos", async () => {
  reply.body = { success: true, data: { metrics: {} } };
  await assert.rejects(api.getDashboardMetrics());
});
test("reporte incompleto falla sin fabricar totales", async () => {
  reply.body = { success: true, data: {} };
  await assert.rejects(api.getReports());
});
test("fallo de red no produce datos ni éxito de escritura", async () => {
  global.fetch = async () => {
    throw new TypeError("offline");
  };
  await assert.rejects(api.updateSettings({ staleJobDays: 30 }), /offline/);
  assert.equal(localStorage.getItem("uam_admin_token"), null);
});
test("activación Excel envía archivo multipart y conserva resumen de fuente", async () => {
  reply.body = {
    success: true,
    data: {
      sourceVersionId: "source1",
      sha256: "hash",
      recordCount: 2,
      activeStudents: 1,
      activeAlumni: 1,
      rejected: [],
    },
  };
  const result = await api.importInstitutionalRecordsFile(
    new Blob(["xlsx"]),
    "Lote",
  );
  assert.equal(result.recordCount, 2);
  assert.ok(calls[0].options.body instanceof FormData);
  assert.ok(calls[0].options.body.get("file"));
  assert.equal(calls[0].options.headers["Content-Type"], undefined);
});
test("guard rechaza otro rol aun cuando requiera cambio y dirige admins obligados", () => {
  assert.equal(
    api.adminDestination({ role: "COMPANY", mustChangePassword: true }),
    "/",
  );
  assert.equal(
    api.adminDestination({ role: "ADMIN", mustChangePassword: true }),
    "/cambiar-contrasena",
  );
  assert.equal(
    api.adminDestination({ role: "ADMIN", mustChangePassword: false }),
    "/dashboard",
  );
});
for (const [name, operation] of [
  [
    "verificación estudiante",
    () =>
      api.verifyStudent("p", {
        cif: "00000001",
        verificationResult: "VERIFIED",
      }),
  ],
  ["decisión egresado", () => api.decideAlumni("p", { status: "APPROVED" })],
  [
    "aprobación por lote",
    () => api.approveAlumniBatch({ userIds: ["p"], status: "APPROVED" }),
  ],
  [
    "activación Excel",
    () => api.importInstitutionalRecordsFile(new Blob(["xlsx"]), "lote"),
  ],
  ["guardar configuración", () => api.updateSettings({ staleJobDays: 30 })],
])
  test(`${name}: rechaza 401/403/409/500 y caída de red sin simular éxito`, async () => {
    for (const status of [401, 403, 409, 500]) {
      sessionStorage.setItem("uam_admin_token", "jwt");
      reply = {
        status,
        body: { success: false, message: "Operación rechazada" },
      };
      await assert.rejects(operation(), (error) => error.statusCode === status);
      assert.equal(
        sessionStorage.getItem("uam_admin_token"),
        status === 401 ? null : "jwt",
      );
    }
    global.fetch = async () => {
      throw new TypeError("offline");
    };
    await assert.rejects(operation(), /offline/);
  });
test("padrón malformado no parece una fuente vacía", async () => {
  reply.body = { success: true, data: {} };
  await assert.rejects(api.getInstitutionalRecords());
});
test("participantes malformados no parecen una lista vacía", async () => {
  reply.body = { success: true, data: {} };
  await assert.rejects(api.getParticipants());
});
test("cambio de clave fallido conserva sesión para reintentar", async () => {
  sessionStorage.setItem("uam_admin_token", "jwt");
  reply = {
    status: 400,
    body: { success: false, message: "Clave actual incorrecta" },
  };
  await assert.rejects(
    api.changeInitialPassword({
      currentPassword: "old",
      newPassword: "Segura1!",
    }),
  );
  assert.equal(sessionStorage.getItem("uam_admin_token"), "jwt");
});
test("aprobación excepcional conserva referencia autorizada de evidencia", async () => {
  await api.decideAlumni("p", {
    status: "APPROVED",
    reason: "Cotejo institucional",
    evidenceReference: "EXP-2026-01",
  });
  assert.equal(
    JSON.parse(calls[0].options.body).evidenceReference,
    "EXP-2026-01",
  );
});

const canonicalReport = JSON.parse(
  fs.readFileSync("tests/fixtures/admin-report.json", "utf8"),
);
test("reporte canónico conserva los seis grupos y cantidades distintas de cero", async () => {
  reply.body = { success: true, data: canonicalReport };
  const report = await api.getReports();
  assert.deepEqual(report, canonicalReport);
  assert.equal(report.companyActivity.registered, 9);
  assert.equal(report.publishedOpportunities.totalDistinctJobs, 12);
  assert.equal(report.responseTimes.sampleSizeReviews, 9);
});
test("grupos anidados conservan el contrato canónico", async () => {
  reply.body = {
    success: true,
    data: { timezone: "America/Managua", groups: canonicalReport },
  };
  const report = await api.getReports();
  assert.equal(report.applications.totalAttempts, 23);
  assert.equal(report.selectedParticipants.uniqueSelectedUsers, 3);
});
for (const [group, value] of [
  ["companyActivity", []],
  ["companyActivity", { registered: 9 }],
  ["opportunitiesByCareer", {}],
  ["publishedOpportunities", { total: 12 }],
  [
    "applications",
    { totalAttempts: "23", uniqueParticipants: 8, byStatus: {} },
  ],
  ["selectedParticipants", { unique: 3 }],
  [
    "responseTimes",
    { medianHoursToFirstReview: null, medianHoursToDecision: null, sample: 0 },
  ],
])
  test(`reporte inválido en ${group} se rechaza antes de renderizar`, async () => {
    reply.body = {
      success: true,
      data: { ...canonicalReport, [group]: value },
    };
    await assert.rejects(
      api.getReports(),
      (error) => typeof error.error === "string",
    );
  });
test("ceros y medianas nulas son resultados válidos", async () => {
  const report = JSON.parse(JSON.stringify(canonicalReport));
  report.companyActivity = {
    registered: 0,
    approved: 0,
    rejected: 0,
    pending: 0,
    withPublishedOpportunities: 0,
  };
  report.opportunitiesByCareer = [];
  report.responseTimes = {
    medianHoursToFirstReview: null,
    medianHoursToDecision: null,
    sampleSizeReviews: 0,
    sampleSizeDecisions: 0,
  };
  reply.body = { success: true, data: report };
  assert.deepEqual(await api.getReports(), report);
});

test("cambio desde Configuración usa la cuenta activa y conserva sesión si la contraseña actual falla", async () => {
  sessionStorage.setItem("uam_admin_token", "jwt");
  reply = {
    status: 400,
    body: { success: false, message: "La contraseña actual no es correcta." },
  };
  await assert.rejects(
    api.changeAdminPassword({
      currentPassword: "wrong",
      newPassword: "NuevaSegura1!",
    }),
  );
  assert.equal(sessionStorage.getItem("uam_admin_token"), "jwt");
  assert.match(calls[0].url, /auth\/update-password$/);
  reply = {
    status: 200,
    body: { success: true, data: { requiresLogin: true } },
  };
  await api.changeAdminPassword({
    currentPassword: "correct",
    newPassword: "NuevaSegura1!",
  });
  assert.equal(sessionStorage.getItem("uam_admin_token"), null);
});

test("el cliente conserva el diagnóstico de IA y no cierra sesión por cuota", async () => {
  sessionStorage.setItem("uam_admin_token", "jwt");
  reply = {
    status: 429,
    body: {
      success: false,
      code: "AI_QUOTA_EXCEEDED",
      message: "Se alcanzó la cuota de Gemini.",
    },
  };
  await assert.rejects(
    api.request("/admin/workspace/jobs/fixture/assistant", {
      method: "POST",
      body: JSON.stringify({ mode: "analyze" }),
    }),
    (e) => e.code === "AI_QUOTA_EXCEEDED" && e.statusCode === 429,
  );
  assert.equal(sessionStorage.getItem("uam_admin_token"), "jwt");
});
