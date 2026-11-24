import assert from "node:assert/strict";
import path from "node:path";
import { createRequire } from "node:module";

const source = new URL(process.env.T13_DATABASE_URL || "http://invalid");
assert.equal(source.protocol, "postgresql:");
assert.equal(source.hostname, "127.0.0.1");
assert.equal(source.username, "t13_owner");
assert.match(source.pathname, /^\/uam_t13_[a-f0-9]{8}$/);
assert.ok(source.port && source.port !== "5432");
const backend = createRequire(new URL("../../../backend_api/package.json", import.meta.url));
Object.assign(process.env, backend("./scripts/test-privacy-env.cjs"), {
  DATABASE_URL: source.href, NODE_ENV: "test", MAIL_MODE: "disabled", PUSH_ENABLED: "false",
  AI_EXTERNAL_ENABLED: "false", ACADEMIC_SCHEDULE_AI_ENABLED: "false", ACADEMIC_ENROLLMENTS_ENABLED: "false",
  PDF_VALIDATION_MODE: "auto",
});
const { runM02a } = await import("./run-m02a-e2e.mjs");
await runM02a(async ({ context, prisma, student, webUrl, apiUrl }) => {
  const signed = await context.request.post(`${apiUrl}/auth/login`, { data: { email: student.email, password: "PassTest123!" } });
  assert.equal(signed.status(), 200);
  const { token } = (await signed.json()).data;
  const page = await context.newPage();
  await page.addInitScript((jwt) => {
    const binding = "CCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCC";
    window.name = `uam.session.v2:${binding}`;
    sessionStorage.setItem("uam.session.v2", JSON.stringify({ v: 2, binding, jwt }));
  }, token);
  await page.goto(`${webUrl}/student-profile`);
  await page.getByRole("button", { name: "Gestionar horario" }).press("Enter");
  await page.getByRole("button", { name: "Importar horario con IA" }).press("Enter");
  const panel = page.getByRole("region", { name: "Importar horario con IA" });
  const table = await backend("./tests/scheduleAiFixture").schedulePdf({ scanned: true });
  async function analyze() {
    await panel.getByLabel("Foto o PDF del horario").setInputFiles({ name: "Horario QA.pdf", mimeType: "application/pdf", buffer: table });
    await panel.getByText(/Horario QA.pdf/).waitFor();
    const start = panel.getByRole("button", { name: "Analizar horario" });
    assert.equal(await start.isDisabled(), true);
    await panel.getByRole("checkbox", { name: /el archivo muestra solo la tabla/ }).check();
    await panel.getByRole("checkbox", { name: /Autorizo el envío/ }).check();
    await start.press("Enter");
    const heading = panel.getByRole("heading", { name: "Revisar propuesta" });
    await heading.waitFor();
    await page.waitForFunction(() => document.activeElement?.textContent === "Revisar propuesta");
    assert.equal(await heading.evaluate((item) => item === document.activeElement), true);
    await page.keyboard.press("Tab");
    assert.equal(await panel.getByRole("combobox", { name: "Día", exact: true }).evaluate((item) => item === document.activeElement), true);
    await panel.getByText(/Hora ambigua/).waitFor();
  }
  await analyze();
  await panel.getByRole("button", { name: "Descartar propuesta" }).press("Enter");
  await panel.getByText("Propuesta descartada.").waitFor();
  assert.equal(await panel.getByLabel("Foto o PDF del horario").evaluate((item) => item === document.activeElement), true);
  assert.equal(await prisma.participantScheduleBlock.count({ where: { userId: student.id } }), 0);
  await analyze();
  const slot = panel.getByRole("group", { name: /Bloque 1/ });
  await slot.getByLabel("Inicio", { exact: true }).fill("08:00");
  await slot.getByLabel("Fin", { exact: true }).fill("09:30");
  await slot.getByLabel(/Asignatura/).fill("Horario revisado en Chromium");
  await slot.getByText(/Detectado en el archivo/).waitFor();
  for (const width of [320, 390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 850 });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true, `ancho ${width}`);
  }
  const manual = await context.request.post(`${apiUrl}/profile/student/schedule/classes`, {
    headers: { Authorization: `Bearer ${token}`, "X-Schedule-Revision": "0" },
    data: { day: 2, start: "10:00", end: "11:00", active: true, title: "Clase manual conservada" },
  });
  assert.equal(manual.status(), 200);
  const save = panel.getByRole("button", { name: "Guardar bloques confirmados" });
  await save.press("Enter");
  await panel.getByText("El horario cambió después del análisis.", { exact: false }).waitFor();
  await panel.getByRole("button", { name: "Actualizar revisión" }).press("Enter");
  await panel.getByText(/Horario actualizado/).waitFor();
  assert.equal(await slot.getByLabel(/Asignatura/).inputValue(), "Horario revisado en Chromium");
  await save.press("Enter");
  await panel.getByText("Bloques guardados en tu horario.").waitFor();
  assert.equal(await prisma.participantScheduleBlock.count({ where: { userId: student.id, kind: "CLASS" } }), 2);
  assert.equal(await prisma.academicScheduleDocument.count({ where: { userId: student.id } }), 0);
  console.log("[T13] Chromium aprobó consentimiento, carga escaneada, descarte, corrección, revisión 409 y guardado en cinco anchos.");
}, { dashboardOnly: true, backendPreload: path.resolve("tests/e2e/schedule-import-provider.cjs") });
