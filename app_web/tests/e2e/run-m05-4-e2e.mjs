import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";

const endpoint = process.env.UAM_M054_TEST_DATABASE_ADMIN_URL;
if (!endpoint) throw new Error("Define UAM_M054_TEST_DATABASE_ADMIN_URL para un PostgreSQL local exclusivo de pruebas.");
const database = new URL(endpoint);
assert.equal(database.hostname, "127.0.0.1");
assert.equal(database.pathname, "/postgres");
assert(database.port && database.port !== "5432", "Usa un clúster desechable en un puerto dedicado.");

const fromBackend = createRequire(path.resolve("../backend_api/package.json"));
const ExcelJS = fromBackend("exceljs");
const makePdf = fromBackend("./tests/corePdfFixture");
const { createRosterSource } = fromBackend("./src/services/institutionalRosterSource");
const { runM02a } = await import("./run-m02a-e2e.mjs");
const lab = await fs.mkdtemp(path.join(os.tmpdir(), "uam-m054-"));
const output = path.resolve(process.env.UAM_E2E_OUTPUT_DIR ?? "output/playwright", "m05-4");
Object.assign(process.env, fromBackend("./scripts/test-privacy-env.cjs"), {
  DATABASE_URL: database.href, NODE_ENV: "test", MAIL_MODE: "disabled", AI_EXTERNAL_ENABLED: "false",
  AI_MATCH_ENABLED: "false", CV_STORAGE_DRIVER: "local", CV_LOCAL_DIR: path.join(lab, "cv"),
  INSTITUTIONAL_ROSTER_DIR: path.join(lab, "roster"), PDF_VALIDATION_MODE: process.env.PDF_VALIDATION_MODE || "qpdf",
});
for (const key of Object.keys(process.env)) {
  if (/^(SMTP_|CLOUDINARY_|GEMINI_|OPENAI_|OLLAMA_|FIREBASE_|FCM_|R2_|AI_API_KEY$|MAIL_FROM$)/.test(key)) delete process.env[key];
}

const api = "http://127.0.0.1:5059/api";
const applicationPath = "/student-applications";
const jobPath = (id) => `/student-vacancies/${id}`;
const applyRoute = (id) => `${api}/participants/jobs/${id}/apply`;

function syntheticPdf() {
  return { name: "cv-sintetico.pdf", mimeType: "application/pdf", buffer: makePdf() };
}

async function seed(prisma, student, company) {
  const now = new Date();
  const alumni = await prisma.user.create({ data: {
    email: "m054.alumni@uamv.edu.ni", passwordHash: student.passwordHash, role: "ALUMNI",
    approvalStatus: "APPROVED", verifiedAt: now, emailVerifiedAt: now,
    studentProfile: { create: { cif: "20269954", firstName: "Ana", lastName: "Prueba", major: "Ingeniería en Sistemas", registrationReviewedAt: now } },
  } });
  const admin = await prisma.user.create({ data: {
    email: "m054.coordinacion@example.test", passwordHash: student.passwordHash, role: "ADMIN",
    approvalStatus: "APPROVED", verifiedAt: now, emailVerifiedAt: now,
  } });
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Padron");
  sheet.addRow(["cif", "academicStatus", "fullName", "email", "career", "active", "graduationYear", "gender", "faculty"]);
  sheet.addRow(["20269901", "STUDENT", "Sofía Mendoza", student.email, "Ingeniería en Sistemas", true, 2026, "No especificado", "Ingeniería"]);
  sheet.addRow(["20269954", "ALUMNI", "Ana Prueba", alumni.email, "Ingeniería en Sistemas", true, 2026, "No especificado", "Ingeniería"]);
  const roster = createRosterSource({ db: prisma, rootDir: process.env.INSTITUTIONAL_ROSTER_DIR });
  await roster.activateRoster({ buffer: Buffer.from(await workbook.xlsx.writeBuffer()), actorUserId: admin.id });

  const profile = await prisma.companyProfile.findUniqueOrThrow({ where: { userId: company.id } });
  async function vacancy(title) {
    const fields = {
      title, description: "Vacante sintética para verificar la trazabilidad de la postulación.",
      opportunityType: "VACANCY", modality: "HYBRID", location: "Managua", targetCareers: ["Ingeniería en Sistemas"], slotsAvailable: 3, applicationLimit: 6,
    };
    const job = await prisma.job.create({ data: { ...fields, status: "OPEN", companyProfileId: profile.id, publishedAt: now } });
    const version = await prisma.jobVersion.create({
      data: { ...fields, jobId: job.id, versionNumber: 1, schedule: "Diurno", contactDetails: "", benefitsConditions: "" },
    });
    await prisma.job.update({ where: { id: job.id }, data: { currentVersionId: version.id } });
    return job;
  }
  return { alumni, jobs: await Promise.all(["QA · Dos pestañas", "QA · Respuesta perdida", "QA · Reintento de red", "QA · Recuperar intento"].map(vacancy)) };
}

async function login(page, webUrl, user, track = "participant") {
  await page.goto(`${webUrl}${track === "company" ? "/company-login" : "/login"}`);
  await page.getByLabel("Correo electrónico", { exact: true }).fill(user.email);
  await page.getByLabel("Contraseña", { exact: true }).fill("PassTest123!");
  await page.getByRole("button", { name: "Iniciar sesión" }).click();
  await page.waitForURL(track === "company" ? "**/company-dashboard" : "**/student-dashboard");
  const token = await page.evaluate(() => JSON.parse(sessionStorage.getItem("uam.session.v2")).jwt);
  return { Authorization: `Bearer ${token}` };
}

async function startApplication(page, webUrl, job) {
  await page.goto(`${webUrl}${jobPath(job.id)}`);
  const trigger = page.getByRole("button", { name: "Postularme", exact: true });
  await trigger.press("Enter");
  const dialog = page.getByRole("dialog", { name: "¿Enviar tu postulación?" });
  await dialog.waitFor();
  return dialog;
}

async function applicationResult(page) {
  const link = page.getByRole("link", { name: "Ver mi postulación" });
  try {
    await link.waitFor({ timeout: 25_000 });
  } catch (cause) {
    const details = await page.getByRole("dialog").innerText({ timeout: 2_000 }).catch(() => "Sin diálogo abierto");
    throw new Error(`No se confirmó la postulación. ${details}`, { cause });
  }
  return (await link.getAttribute("href")).split("/").at(-1);
}

async function verifyLayout(page, name, dialog = false) {
  const sizes = [[320, 800], [390, 844], [768, 1024], [1024, 768], [1440, 900]];
  const cdp = await page.context().newCDPSession(page);
  try {
    await page.mouse.move(0, 0);
    for (const [width, height] of sizes) {
      for (const zoom of [1, 2]) {
        const viewport = { width: width / zoom, height: height / zoom };
        await page.setViewportSize(viewport);
        await cdp.send("Emulation.setDeviceMetricsOverride", { ...viewport, deviceScaleFactor: zoom, mobile: false });
        const geometry = await page.evaluate((inDialog) => {
          const root = document.documentElement;
          const items = document.querySelectorAll(inDialog ? '[role="dialog"], [role="dialog"] button, [role="dialog"] input' : "main a, main button");
          return {
            width: root.clientWidth,
            overflow: root.scrollWidth - root.clientWidth,
            clipped: [...items].some((item) => {
              const rect = item.getBoundingClientRect();
              return rect.width > 0 && (rect.left < -1 || rect.right > root.clientWidth + 1);
            }),
          };
        }, dialog);
        assert.deepEqual(geometry, { width: viewport.width, overflow: 0, clipped: false }, `${name} ${width}px al ${zoom * 100}%`);
        if ([320, 1440].includes(width) && zoom === 1) {
          await page.screenshot({ path: path.join(output, `${name}-${width}.png`), fullPage: !dialog, animations: "disabled", scale: "css" });
        }
      }
    }
  } finally {
    await cdp.send("Emulation.clearDeviceMetricsOverride");
    await cdp.detach();
    await page.setViewportSize({ width: 1440, height: 900 });
  }
}

await fs.mkdir(output, { recursive: true });
await fs.rm(path.join(output, "resultado.json"), { force: true });
try {
  await runM02a(async ({ context, prisma, student, company, webUrl }) => {
    const { alumni, jobs: [concurrent, timeout, retry, recover] } = await seed(prisma, student, company);
    const [page, tab, other, employer] = await Promise.all(Array.from({ length: 4 }, () => context.newPage()));
    const errors = [];
    for (const item of [page, tab, other, employer]) item.on("pageerror", (error) => errors.push(error.message));
    await page.goto(`${webUrl}${applicationPath}`);
    await page.waitForURL("**/login");
    const owner = await login(page, webUrl, student);
    await login(tab, webUrl, student);
    const foreign = await login(other, webUrl, alumni);
    const companyAuth = await login(employer, webUrl, company, "company");
    await employer.goto(`${webUrl}${applicationPath}`);
    await employer.waitForURL("**/route-denied?required=participant");
    const historyEndpoint = `${api}/participants/applications`;
    await page.route(historyEndpoint, (route) => route.fulfill({
      status: 503, json: { success: false, data: null, message: "Historial temporalmente no disponible." },
      headers: { "access-control-allow-origin": webUrl },
    }));
    await page.getByRole("navigation", { name: "Navegación de participante" }).getByRole("link", { name: "Postulaciones" }).click();
    const errorPanel = page.getByRole("main").getByRole("alert");
    await errorPanel.getByText("Historial temporalmente no disponible.").waitFor();
    await page.unroute(historyEndpoint);
    await errorPanel.getByRole("button", { name: "Reintentar" }).click();
    await page.getByText("Todavía no tienes postulaciones").waitFor();

    const dialog = await startApplication(page, webUrl, concurrent);
    const twin = await startApplication(tab, webUrl, concurrent);
    const input = dialog.getByLabel(/Archivo de CV/);
    const confirm = dialog.getByRole("button", { name: "Confirmar y enviar" });
    await verifyLayout(page, "confirmar", true);
    await page.keyboard.press("Escape");
    await page.waitForFunction(() =>
      document.activeElement instanceof HTMLButtonElement && document.activeElement.textContent.trim() === "Postularme");
    await verifyLayout(page, "vacante");
    await page.getByRole("button", { name: "Postularme", exact: true }).press("Enter");

    await input.setInputFiles({ ...syntheticPdf(), buffer: Buffer.from("archivo inválido") });
    await confirm.click();
    await dialog.getByRole("alert").getByText("El contenido del archivo no coincide con su formato.").waitFor();
    await input.setInputFiles({ ...syntheticPdf(), buffer: Buffer.alloc(5 * 1024 * 1024 + 1) });
    await confirm.click();
    await dialog.getByRole("alert").getByText("Selecciona un archivo con contenido de hasta 5 MB.").waitFor();
    await input.setInputFiles({ ...syntheticPdf(), buffer: Buffer.from("%PDF-1.4\ncontenido inválido\n%%EOF\n") });
    await confirm.click();
    await dialog.getByRole("alert").getByText(/validación estructural PDF|cabecera\/EOF/).waitFor();

    let posts = 0;
    for (const item of [page, tab]) item.on("response", async (response) => {
      if (response.request().method() !== "POST" || response.url() !== applyRoute(concurrent.id)) return;
      const body = await response.json().catch(() => null);
      console.log(`[M05.4] Envío concurrente: HTTP ${response.status()} ${body?.code ?? ""}`);
    });
    page.on("request", (request) => { if (request.method() === "POST" && request.url() === applyRoute(concurrent.id)) posts++; });
    await input.setInputFiles(syntheticPdf());
    await twin.getByLabel(/Archivo de CV/).setInputFiles(syntheticPdf());
    await Promise.all([
      confirm.evaluate((button) => { button.click(); button.click(); }),
      twin.getByRole("button", { name: "Confirmar y enviar" }).click(),
    ]);
    const [applicationId, secondId] = await Promise.all([applicationResult(page), applicationResult(tab)]);
    assert.equal(secondId, applicationId);
    assert.equal(posts, 1);
    assert.equal(await prisma.application.count({ where: { jobId: concurrent.id, userId: student.id } }), 1);
    const saved = await prisma.application.findUniqueOrThrow({ where: { id: applicationId } });
    assert(saved.cvDocumentId);

    await page.getByRole("link", { name: "Ver mi postulación" }).click();
    await page.getByRole("heading", { name: "Enviada" }).waitFor();
    await page.getByText("Postulación enviada", { exact: true }).waitFor();
    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: /Descargar CV: cv-sintetico/ }).click();
    const downloaded = await download;
    assert.deepEqual(await fs.readFile(await downloaded.path()), syntheticPdf().buffer);
    // Se pierde la respuesta después de que el servidor confirma la sustitución.
    const replacePath = `${api}/participants/applications/${applicationId}/cv`;
    let replacements = 0;
    await page.route(replacePath, async route => {
      if (route.request().method() !== "PATCH") return route.continue();
      replacements++;
      const response = await route.fetch();
      assert.equal(response.status(), 200);
      await route.abort();
    });
    await page.getByRole("button", { name: "Reemplazar CV", exact: true }).press("Enter");
    const replaceDialog = page.getByRole("dialog", { name: "Reemplazar CV autorizado" });
    await replaceDialog.getByLabel(/Archivo de CV/).setInputFiles({ ...syntheticPdf(), name: "cv-reemplazado.pdf" });
    await replaceDialog.getByRole("button", { name: "Confirmar reemplazo" }).evaluate(button => {
      button.click();
      button.click();
    });
    await replaceDialog.getByRole("button", { name: "Comprobar historial" }).waitFor();
    assert.equal(await replaceDialog.getByRole("button", { name: "Confirmar reemplazo" }).count(), 0);
    await replaceDialog.getByRole("button", { name: "Comprobar historial" }).click();
    await replaceDialog.getByText(/Consulta el historial para confirmar/).waitFor();
    await replaceDialog.getByRole("button", { name: "Cerrar", exact: true }).last().click();
    await page.unroute(replacePath);
    await page.getByText("CV actualizado", { exact: true }).waitFor();
    await page.getByRole("button", { name: "Descargar CV: cv-reemplazado.pdf" }).waitFor();
    assert.equal(replacements, 1);
    const updated = await prisma.application.findUniqueOrThrow({ where: { id: applicationId } });
    assert.notEqual(updated.cvDocumentId, saved.cvDocumentId);
    assert.equal(await prisma.applicationEvent.count({ where: { applicationId, eventType: "EV_APP_04" } }), 1);
    const profileUpload = await context.request.post(`${api}/profile/student/cv`, {
      headers: owner, multipart: { cv: { ...syntheticPdf(), name: "cv-perfil.pdf" } },
    });
    assert.equal(profileUpload.status(), 200);
    const ownerProfile = await prisma.studentProfile.findUniqueOrThrow({ where: { userId: student.id } });
    assert(ownerProfile.currentCvDocumentId);
    const documentCount = await prisma.cvDocument.count({ where: { userId: student.id } });
    await page.getByRole("button", { name: "Reemplazar CV", exact: true }).press("Enter");
    await replaceDialog.getByRole("button", { name: "Usar el CV actual de mi perfil" }).click();
    await replaceDialog.getByRole("status").getByText("El CV de tu postulación se actualizó.").waitFor();
    await replaceDialog.getByRole("button", { name: "Cerrar", exact: true }).last().click();
    assert.equal((await prisma.application.findUniqueOrThrow({ where: { id: applicationId } })).cvDocumentId, ownerProfile.currentCvDocumentId);
    assert.equal(await prisma.cvDocument.count({ where: { userId: student.id } }), documentCount);
    assert.equal(await prisma.applicationEvent.count({ where: { applicationId, eventType: "EV_APP_04" } }), 2);
    await verifyLayout(page, "seguimiento");
    await page.getByRole("link", { name: "Volver al historial" }).click();
    await page.getByRole("link", { name: concurrent.title }).waitFor();
    await verifyLayout(page, "historial");

    const protectedPath = `${api}/participants/applications/${applicationId}`;
    for (const suffix of ["history", "cv", `documents/${saved.cvDocumentId}`]) {
      assert.equal((await context.request.get(`${protectedPath}/${suffix}`, { headers: foreign })).status(), 404);
      assert.equal((await context.request.get(`${protectedPath}/${suffix}`)).status(), 401);
    }
    assert.equal((await context.request.patch(`${protectedPath}/withdraw`, {
      headers: foreign, data: { confirmPermanentWithdrawal: true },
    })).status(), 404);
    await other.goto(`${webUrl}${applicationPath}/${applicationId}`);
    await other.getByText("Postulación no disponible").waitFor();
    assert.equal(await other.getByText(concurrent.title).count(), 0);

    // Conflicto real por un cambio de estado posterior a la apertura del diálogo.
    await page.getByRole("link", { name: concurrent.title }).click();
    await page.getByRole("button", { name: "Retirar postulación" }).click();
    assert.equal((await context.request.patch(`${api}/applications/${applicationId}/status`, {
      headers: companyAuth, data: { status: "REVIEWING" },
    })).status(), 200);
    await page.getByRole("button", { name: "Confirmar retiro" }).click();
    await page.getByRole("dialog", { name: "El estado de la postulación cambió" }).waitFor();
    await page.getByRole("button", { name: "Cerrar", exact: true }).click();
    await page.getByRole("heading", { name: "En revisión" }).waitFor();
    await page.getByText("Estado actualizado", { exact: true }).waitFor();
    assert.equal(await page.getByRole("button", { name: "Retirar postulación" }).count(), 0);
    assert.equal((await context.request.patch(`${api}/applications/${applicationId}/status`, {
      headers: companyAuth, data: { status: "ACCEPTED" },
    })).status(), 200);
    // Radix restaura el foco de forma asíncrona al cerrar el diálogo de retiro.
    await page.waitForFunction(() => document.activeElement?.id === "application-status");
    const refresh = page.waitForResponse(response =>
      response.request().method() === "GET" && response.url() === `${api}/participants/applications`);
    await page.getByRole("button", { name: "Actualizar seguimiento" }).press("Enter");
    assert.equal((await refresh).status(), 200);
    await page.getByRole("heading", { name: "Aceptada" }).waitFor();
    await page.getByText("En revisión → Aceptada", { exact: true }).waitFor();
    await page.screenshot({ path: path.join(output, "seguimiento-actualizado-1440.png"), fullPage: true });
    assert.equal(await page.getByRole("button", { name: "Retirar postulación" }).count(), 0);
    await page.getByRole("link", { name: "Volver al historial" }).click();
    await page.getByRole("button", { name: "Actualizar postulaciones" }).click();
    await page.getByRole("listitem").filter({ hasText: concurrent.title }).filter({ hasText: "Aceptada" }).waitFor();

    // La API confirma la escritura y el navegador alcanza su timeout sin recibirla.
    const profile = await context.request.post(`${api}/profile/student/cv`, { headers: foreign, multipart: { cv: syntheticPdf() } });
    assert.equal(profile.status(), 200);
    const delayed = await startApplication(other, webUrl, timeout);
    await delayed.getByRole("radio", { name: "Usar el CV de mi perfil" }).check();
    let upstream;
    await other.route(applyRoute(timeout.id), async (route) => {
      upstream = (await route.fetch({ maxRetries: 0 })).status();
      await new Promise((resolve) => setTimeout(resolve, 15_500));
      await route.abort("timedout").catch(() => {});
    }, { times: 1 });
    await delayed.getByRole("button", { name: "Confirmar y enviar" }).click();
    const withdrawnId = await applicationResult(other);
    assert.equal(upstream, 201);
    assert.equal(await prisma.application.count({ where: { jobId: timeout.id, userId: alumni.id } }), 1);
    await other.getByRole("link", { name: "Ver mi postulación" }).click();
    await other.getByRole("button", { name: "Retirar postulación" }).press("Enter");
    await verifyLayout(other, "retirar", true);
    await other.route(`${api}/participants/applications/${withdrawnId}/withdraw`, async (route) => {
      assert.equal((await route.fetch({ maxRetries: 0 })).status(), 200);
      await route.abort("connectionreset");
    }, { times: 1 });
    await other.getByRole("button", { name: "Confirmar retiro" }).click();
    const withdrawalReceipt = other.getByRole("dialog", { name: "Postulación retirada" });
    await withdrawalReceipt.getByRole("button", { name: "Cerrar", exact: true }).click();
    await withdrawalReceipt.waitFor({ state: "hidden" });
    await other.getByRole("heading", { name: "Retirada" }).waitFor();
    await other.getByRole("region", { name: "Seguimiento", exact: true }).getByText("Postulación retirada", { exact: true }).waitFor();
    assert.equal((await prisma.application.findUniqueOrThrow({ where: { id: withdrawnId } })).status, "WITHDRAWN");
    await other.getByRole("link", { name: "Ver vacante" }).click();
    await other.getByRole("link", { name: "Ver seguimiento" }).waitFor();
    assert.equal(await other.getByRole("button", { name: "Postularme" }).count(), 0);

    const retryDialog = await startApplication(page, webUrl, retry);
    const retries = [];
    await page.route(applyRoute(retry.id), (route) => {
      retries.push(route.request().postData()?.match(/name="idempotencyId"\r\n\r\n([^\r\n]+)/)?.[1]);
      return retries.length === 1 ? route.abort("connectionreset") : route.continue();
    });
    await retryDialog.getByLabel(/Archivo de CV/).setInputFiles(syntheticPdf());
    await retryDialog.getByRole("button", { name: "Confirmar y enviar" }).click();
    await retryDialog.getByRole("button", { name: "Reintentar el mismo envío" }).click();
    await applicationResult(page);
    assert(retries[0] && retries[0] === retries[1]);
    assert.equal(await prisma.application.count({ where: { jobId: retry.id, userId: student.id } }), 1);

    const recoverDialog = await startApplication(page, webUrl, recover);
    await page.route(applyRoute(recover.id), (route) => route.abort("connectionreset"), { times: 1 });
    await recoverDialog.getByLabel(/Archivo de CV/).setInputFiles(syntheticPdf());
    await recoverDialog.getByRole("button", { name: "Confirmar y enviar" }).click();
    await recoverDialog.getByRole("button", { name: "Reintentar el mismo envío" }).waitFor();
    await page.reload();
    await page.getByRole("button", { name: "Revisar intento de postulación" }).click();
    await page.getByRole("button", { name: "Resolver intento pendiente" }).click();
    await page.getByText(/El intento terminó sin registrar/).waitFor();
    await page.getByLabel(/Archivo de CV/).setInputFiles(syntheticPdf());
    await page.getByRole("button", { name: "Confirmar y enviar" }).click();
    await applicationResult(page);
    assert.equal(await prisma.application.count({ where: { jobId: recover.id, userId: student.id } }), 1);

    // Cierre de sesión y cambio de cuenta en la misma pestaña.
    await page.goto(`${webUrl}${applicationPath}/${applicationId}`);
    await page.getByRole("button", { name: "Abrir opciones de sesión" }).click();
    await page.getByRole("button", { name: "Cerrar sesión" }).click();
    await page.waitForURL("**/login?reason=logged_out");
    await login(page, webUrl, alumni);
    await page.goto(`${webUrl}${applicationPath}/${applicationId}`);
    await page.getByText("Postulación no disponible").waitFor();
    assert.equal(await page.getByText(concurrent.title).count(), 0);

    await prisma.user.update({ where: { id: student.id }, data: { authVersion: { increment: 1 } } });
    const unauthorized = await context.request.get(`${protectedPath}/history`, { headers: owner });
    assert.equal(unauthorized.status(), 401);
    await other.route(`${api}/participants/applications`, (route) => route.fulfill({
      status: 401, json: { success: false, data: null, code: "INVALID_SESSION", message: "Sesión vencida." },
    }), { times: 1 });
    await other.goto(`${webUrl}${applicationPath}`);
    await other.waitForURL("**/login?reason=expired");
    assert.deepEqual(errors, []);
    await fs.writeFile(path.join(output, "resultado.json"), JSON.stringify({
      milestone: "M05.4", result: "PASS",
      environment: "PostgreSQL desechable con API real y participantes sintéticos",
      flows: ["STUDENT y ALUMNI", "envío y persistencia", "doble clic y dos pestañas",
        "timeout posterior al commit", "reintento con la misma intención", "reconciliación tras recarga",
        "historial y actualización del seguimiento", "retirada y respuesta perdida",
        "retirada denegada", "CV privado y permisos", "PDF inválido y límite de 5 MB",
        "cambio de cuenta y sesión vencida"],
      viewports: [320, 390, 768, 1024, 1440], zoom: [100, 200],
      consoleErrors: errors,
    }, null, 2));
    console.log("[M05.4] Postulaciones, retiro, permisos, recuperación, navegación y reflujo aprobados.");
  }, { dashboardOnly: true });
} finally {
  const target = path.resolve(lab);
  assert.equal(path.dirname(target), path.resolve(os.tmpdir()));
  assert.match(path.basename(target), /^uam-m054-[a-zA-Z0-9]+$/);
  await fs.rm(target, { recursive: true, force: true });
}
