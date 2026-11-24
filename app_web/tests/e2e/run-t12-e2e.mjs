import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";

const database = new URL(process.env.T12_DATABASE_URL || "http://invalid");
assert.equal(database.protocol, "postgresql:");
assert.equal(database.hostname, "127.0.0.1");
assert.equal(database.username, "t12_owner");
assert.match(database.pathname, /^\/uam_t12_[a-f0-9]{8}$/);
assert(database.port && database.port !== "5432");
const backend = createRequire(new URL("../../../backend_api/package.json", import.meta.url));
const tmp = await fs.mkdtemp(path.join(os.tmpdir(), "uam-t12-web-"));
const pdf = backend("./tests/corePdfFixture")();
Object.assign(process.env, backend("./scripts/test-privacy-env.cjs"), {
  DATABASE_URL: database.href, NODE_ENV: "test", CV_STORAGE_DRIVER: "local", CV_LOCAL_DIR: path.join(tmp, "files"),
  INSTITUTIONAL_ROSTER_DIR: path.join(tmp, "roster"), MAIL_MODE: "disabled",
  PDF_VALIDATION_MODE: "auto", PUSH_ENABLED: "false", AI_EXTERNAL_ENABLED: "false", ACADEMIC_ENROLLMENTS_ENABLED: "false",
});
const { runM02a } = await import("./run-m02a-e2e.mjs");

try {
  await runM02a(async ({ context, prisma, student, company, webUrl, apiUrl }) => {
    async function pageFor(email, page = null) {
      const response = await context.request.post(`${apiUrl}/auth/login`, { data: { email, password: "PassTest123!" } });
      assert.equal(response.status(), 200);
      const { token } = (await response.json()).data;
      page ||= await context.newPage();
      await page.addInitScript((jwt) => {
        const binding = "BBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB";
        window.name = `uam.session.v2:${binding}`;
        sessionStorage.setItem("uam.session.v2", JSON.stringify({ v: 2, binding, jwt }));
      }, token);
      return page;
    }
    const page = await pageFor(student.email);
    await page.goto(`${webUrl}/student-profile`);
    await page.getByRole("button", { name: "Gestionar horario" }).press("Enter");
    await page.getByText("Aún no has registrado clases.").waitFor();
    const classSection = page.getByRole("region", { name: "Mi horario de clases" });
    await classSection.getByRole("button", { name: "Agregar clase" }).press("Enter");
    const form = page.getByRole("dialog");
    await form.getByLabel("Inicio", { exact: true }).fill("08:00");
    await form.getByLabel("Fin", { exact: true }).fill("09:00");
    await form.getByLabel(/Asignatura/).fill("Nombre de clase privado QA");
    await form.getByRole("button", { name: "Guardar clase" }).press("Enter");
    await form.waitFor({ state: "hidden" });
    await classSection.getByText(/Nombre de clase privado QA/).waitFor();
    await classSection.getByRole("button", { name: "Editar clase" }).click();
    await form.getByLabel(/Asignatura/).fill("Asignatura editada y privada QA");
    await form.getByRole("button", { name: "Guardar clase" }).click();
    await form.waitFor({ state: "hidden" });
    await classSection.getByText(/Asignatura editada y privada QA/).waitFor();
    const availability = page.getByRole("form", { name: "Mi disponibilidad laboral" });
    await availability.getByText(/Disponibilidad sin completar/).waitFor();
    await availability.getByLabel("Declarar disponibilidad").check();
    await availability.getByLabel(/Compartir estos intervalos/).check();
    await availability.getByRole("button", { name: "Agregar intervalo laboral" }).click();
    await availability.getByLabel("Inicio", { exact: true }).fill("08:30");
    await availability.getByLabel("Fin", { exact: true }).fill("10:00");
    await availability.getByRole("alert").getByText(/Coincide con Lunes 08:00–09:00/).waitFor();
    assert.equal(await availability.getByRole("button", { name: "Guardar disponibilidad" }).isDisabled(), true);
    await availability.getByLabel("Inicio", { exact: true }).fill("09:00");
    await availability.getByRole("button", { name: "Guardar disponibilidad" }).press("Enter");
    await availability.getByText(/Disponibilidad guardada/).waitFor();
    const document = page.getByRole("region", { name: "Documento de horario" });
    await document.getByLabel(/PDF del horario/).setInputFiles({ name: "Respaldo QA.pdf", mimeType: "application/pdf", buffer: pdf });
    await document.getByRole("button", { name: "Adjuntar PDF" }).click();
    await document.getByText(/Respaldo QA.pdf/).waitFor();
    const pendingDownload = page.waitForEvent("download");
    await document.getByRole("button", { name: "Descargar PDF del horario" }).press("Enter");
    assert.deepEqual(await fs.readFile(await (await pendingDownload).path()), pdf);
    for (const width of [320, 390, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 850 });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true, `ancho ${width}`);
    }

    const companyProfile = await prisma.companyProfile.findUniqueOrThrow({ where: { userId: company.id } });
    const job = await prisma.job.create({ data: { companyProfileId: companyProfile.id, title: "Vacante sintética T12", description: "Prueba de disponibilidad", status: "OPEN" } });
    const application = await prisma.application.create({ data: { userId: student.id, jobId: job.id } });
    const companyPage = await pageFor(company.email);
    await companyPage.goto(`${webUrl}/company-vacancies/${job.id}/applicants/${application.id}`);
    const summary = companyPage.getByRole("region", { name: "Disponibilidad laboral compartida" });
    await summary.getByRole("button", { name: "Consultar disponibilidad" }).press("Enter");
    await summary.getByText("09:00–10:00", { exact: false }).waitFor();
    assert.equal(await companyPage.getByText(/Asignatura editada y privada QA|Respaldo QA.pdf/).count(), 0);

    await classSection.getByRole("button", { name: "Eliminar clase" }).press("Enter");
    await form.getByRole("button", { name: "Confirmar retirada" }).press("Enter");
    await classSection.getByText("Aún no has registrado clases.").waitFor();
    await document.getByRole("button", { name: "Retirar PDF" }).click();
    await form.getByRole("button", { name: "Confirmar retirada" }).click();
    await document.getByText("Sin PDF adjunto.").waitFor();
    console.log("[T12] CRUD, conflicto de disponibilidad, PDF privado, expediente, teclado y cinco anchos aprobados.");
  }, { dashboardOnly: true });
} finally {
  if (path.dirname(tmp) === path.resolve(os.tmpdir()) && path.basename(tmp).startsWith("uam-t12-web-")) {
    await fs.rm(tmp, { recursive: true, force: true });
  }
}
