import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";

const adminUrl = new URL(process.env.UAM_M055_TEST_DATABASE_ADMIN_URL || "http://invalid");
assert.equal(adminUrl.protocol, "postgresql:");
assert.equal(adminUrl.hostname, "127.0.0.1");
assert.equal(adminUrl.pathname, "/postgres");
assert(adminUrl.port && adminUrl.port !== "5432", "Usa un clúster exclusivo de pruebas.");
const backend = createRequire(path.resolve("../backend_api/package.json"));
const { runM02a } = await import("./run-m02a-e2e.mjs");
const makePdf = backend("./tests/corePdfFixture");
const lab = await fs.mkdtemp(path.join(os.tmpdir(), "uam-m055-"));
const output = path.resolve("output/playwright/m05-5");
Object.assign(process.env, backend("./scripts/test-privacy-env.cjs"), {
  DATABASE_URL: adminUrl.href, NODE_ENV: "test", MAIL_MODE: "disabled", AI_EXTERNAL_ENABLED: "false",
  AI_MATCH_ENABLED: "false", CV_STORAGE_DRIVER: "local", CV_LOCAL_DIR: path.join(lab, "cv"),
});
for (const key of Object.keys(process.env)) {
  if (/^(SMTP_|CLOUDINARY_|GEMINI_|OPENAI_|OLLAMA_|FIREBASE_|FCM_|R2_|AI_API_KEY$|MAIL_FROM$)/.test(key)) delete process.env[key];
}
const api = "http://127.0.0.1:5059/api";
const inbox = "/student-notifications";
const preferences = "/student-notification-preferences";
const settings = "/student-settings";
const applicationPath = "/student-applications";
const cv = makePdf();

async function seed(prisma, student, company) {
  const now = new Date();
  const alumni = await prisma.user.create({ data: {
    email: "m055.alumni@uamv.edu.ni", role: "ALUMNI", passwordHash: student.passwordHash,
    approvalStatus: "APPROVED", emailVerifiedAt: now, verifiedAt: now,
    studentProfile: { create: { cif: "20269955", firstName: "Luis", lastName: "Prueba", major: "Ingeniería en Sistemas", registrationReviewedAt: now } },
  } });
  const profile = await prisma.companyProfile.findUniqueOrThrow({ where: { userId: company.id } });
  const job = await prisma.job.create({ data: {
    companyProfileId: profile.id, title: "QA M05.5 · Analista", description: "Vacante sintética de integración.",
    location: "Managua", modality: "HYBRID", opportunityType: "VACANCY", status: "OPEN", slotsAvailable: 3, applicationLimit: 9,
  } });
  const version = await prisma.jobVersion.create({ data: {
    jobId: job.id, title: job.title, description: job.description, location: "Managua", modality: "HYBRID",
    opportunityType: "VACANCY", targetCareers: [], versionNumber: 1, slotsAvailable: 3, applicationLimit: 9,
    schedule: "Diurno", contactDetails: "", benefitsConditions: "",
  } });
  await prisma.job.update({ where: { id: job.id }, data: { currentVersionId: version.id } });
  await fs.mkdir(process.env.CV_LOCAL_DIR, { recursive: true });
  await fs.writeFile(path.join(process.env.CV_LOCAL_DIR, "m055.pdf"), cv);
  const document = await prisma.cvDocument.create({ data: {
    userId: student.id, storageKey: "local_cv:m055.pdf", originalName: "CV de pruebas M05.5.pdf",
    sha256: crypto.createHash("sha256").update(cv).digest("hex"), byteSize: cv.length,
  } });
  await prisma.studentProfile.update({ where: { userId: student.id }, data: { currentCvDocumentId: document.id, cvUrl: document.storageKey } });
  const application = await prisma.application.create({ data: {
    userId: student.id, jobId: job.id, jobVersionId: version.id, cvDocumentId: document.id, appliedCvUrl: document.storageKey,
    idempotencyId: crypto.randomUUID(), requestHash: crypto.createHash("sha256").update("synthetic-application").digest("hex"),
  } });
  await prisma.applicationEvent.create({ data: {
    applicationId: application.id, eventType: "EV_APP_01", actorUserId: student.id, toStatus: "PENDING",
    jobVersionId: version.id, newCvDocumentId: document.id,
  } });
  const generic = await prisma.notification.create({ data: { userId: student.id, message: "Aviso general de pruebas", type: "SYSTEM" } });
  const vacancy = await prisma.notification.create({ data: {
    userId: student.id, message: "Oportunidad de pruebas publicada", type: "COMPANY_NEW_JOB", metadata: { jobId: job.id },
  } });
  const foreign = await prisma.notification.create({ data: { userId: alumni.id, message: "Aviso privado de Luis", type: "SYSTEM" } });
  const email = await prisma.notification.create({ data: {
    userId: student.id, message: "Contenido de correo excluido del buzón", type: "SYSTEM", channel: "EMAIL",
  } });
  return { alumni, job, document, application, generic, vacancy, foreign, email };
}

async function login(page, webUrl, user, company = false) {
  await page.goto(`${webUrl}${company ? "/company-login" : "/login"}`);
  await page.getByLabel("Correo electrónico", { exact: true }).fill(user.email);
  await page.getByLabel("Contraseña", { exact: true }).fill("PassTest123!");
  await page.getByRole("button", { name: "Iniciar sesión" }).click();
  await page.waitForURL(company ? "**/company-dashboard" : "**/student-dashboard");
  const token = await page.evaluate(() => JSON.parse(sessionStorage.getItem("uam.session.v2")).jwt);
  return { Authorization: `Bearer ${token}` };
}

async function responsive(page, name) {
  const device = await page.context().newCDPSession(page);
  try {
    await page.mouse.move(0, 0);
    for (const [width, height] of [[320, 800], [390, 844], [768, 1024], [1024, 768], [1440, 960]]) {
      for (const zoom of [1, 2]) {
        const viewport = { width: width / zoom, height: height / zoom };
        await page.setViewportSize(viewport);
        await device.send("Emulation.setDeviceMetricsOverride", { ...viewport, deviceScaleFactor: zoom, mobile: false });
        const bounds = await page.evaluate(() => {
          const root = document.documentElement;
          return { width: root.clientWidth, overflow: root.scrollWidth - root.clientWidth,
            clipped: [...document.querySelectorAll("main a, main button, main input, main select, header a, header button")].some((element) => {
              const rect = element.getBoundingClientRect();
              return rect.width > 0 && (rect.left < -1 || rect.right > root.clientWidth + 1);
            }),
          };
        });
        assert.deepEqual(bounds, { width: viewport.width, overflow: 0, clipped: false }, `${name} ${width}px ${zoom * 100}%`);
        if ([320, 1440].includes(width) && zoom === 1) await page.screenshot({ path: path.join(output, `${name}-${width}.png`), fullPage: true, scale: "css", animations: "disabled" });
      }
    }
  } finally {
    await device.send("Emulation.clearDeviceMetricsOverride");
    await device.detach();
    await page.setViewportSize({ width: 1440, height: 960 });
  }
}

await fs.mkdir(output, { recursive: true });
await fs.rm(path.join(output, "resultado.json"), { force: true });
try {
  await runM02a(async ({ context, prisma, student, company, webUrl }) => {
    const data = await seed(prisma, student, company);
    const [page, second, other, employer] = await Promise.all(Array.from({ length: 4 }, () => context.newPage()));
    const errors = [];
    for (const item of [page, second, other, employer]) item.on("pageerror", (error) => errors.push(error.message));
    const owner = await login(page, webUrl, student);
    await login(second, webUrl, student);
    const guest = await login(other, webUrl, data.alumni);
    const companyAuth = await login(employer, webUrl, company, true);
    const statusUpdate = async (status) => {
      const response = await context.request.patch(`${api}/applications/${data.application.id}/status`, { headers: companyAuth, data: { status } });
      assert.equal(response.status(), 200);
    };
    await statusUpdate("REVIEWING");
    const statusNotice = await prisma.notification.findFirstOrThrow({ where: { userId: student.id, type: "APPLICATION_STATUS", channel: "IN_APP" } });

    // Permisos de API, canales y rutas.
    assert.equal((await context.request.get(`${api}/notifications`)).status(), 401);
    assert.equal((await context.request.get(`${api}/notifications/preferences`, { headers: companyAuth })).status(), 403);
    assert.equal((await context.request.get(`${api}/notifications/${data.foreign.id}`, { headers: owner })).status(), 404);
    assert.equal((await context.request.patch(`${api}/notifications/${data.foreign.id}/read`, { headers: owner })).status(), 403);
    assert.equal((await context.request.patch(`${api}/notifications/${data.email.id}/read`, { headers: owner })).status(), 404);
    const anonymous = await context.newPage();
    await anonymous.goto(`${webUrl}${inbox}`);
    await anonymous.waitForURL("**/login");
    await anonymous.close();
    await employer.goto(`${webUrl}${preferences}`);
    await employer.waitForURL("**/route-denied?required=participant");

    await page.goto(`${webUrl}${inbox}`);
    await page.getByRole("button", { name: "Actualizar notificaciones" }).click();
    await page.getByRole("main").getByText("3 sin leer", { exact: true }).waitFor();
    assert.equal(await page.getByText("Contenido de correo excluido del buzón").count(), 0);
    assert.equal(await page.getByText("Aviso privado de Luis").count(), 0);
    await responsive(page, "notificaciones");
    const genericButton = page.getByRole("button", { name: "Marcar como leída: Aviso general de pruebas", exact: true });
    let writes = 0;
    page.on("request", (request) => { if (request.url() === `${api}/notifications/${data.generic.id}/read` && request.method() === "PATCH") writes++; });
    await genericButton.evaluate((button) => { button.click(); button.click(); });
    await page.getByRole("main").getByText("2 sin leer", { exact: true }).waitFor();
    assert.equal(writes, 1);
    await page.waitForFunction((id) => document.activeElement?.id === `notification-${id}`, data.generic.id);
    assert((await prisma.notification.findUniqueOrThrow({ where: { id: data.generic.id } })).isRead);
    // Otra pestaña ya pudo haber leído el aviso. Abrirlo debe recuperar el contador vigente.
    assert.equal((await context.request.patch(`${api}/notifications/${statusNotice.id}/read`, { headers: owner })).status(), 200);
    await page.getByRole("button", { name: "Ver postulación", exact: true }).press("Enter");
    await page.waitForURL(`**${applicationPath}/${data.application.id}`);
    await page.getByRole("heading", { name: "En revisión", exact: true }).waitFor();
    await page.getByRole("heading", { name: "Historial de cambios" }).waitFor();
    await page.getByRole("link", { name: "Notificaciones, 1 sin leer", exact: true }).first().waitFor();
    await page.getByRole("link", { name: "Notificaciones, 1 sin leer", exact: true }).first().press("Enter");
    await page.getByRole("button", { name: "Ver vacante", exact: true }).click();
    await page.waitForURL(`**/student-vacancies/${data.job.id}`);
    await page.getByRole("heading", { level: 1, name: data.job.title }).waitFor();

    // Error de lectura y recuperación sin repetir escrituras.
    await page.goto(`${webUrl}${inbox}`);
    await page.route(`${api}/notifications`, (route) => route.fulfill({ status: 503,
      headers: { "access-control-allow-origin": webUrl }, json: { success: false, data: null, message: "Buzón temporalmente no disponible." },
    }));
    await page.getByRole("button", { name: "Actualizar notificaciones" }).click();
    await page.getByRole("main").getByRole("alert").waitFor();
    await page.unroute(`${api}/notifications`);
    await page.getByRole("button", { name: "Reintentar", exact: true }).click();
    await page.getByText("Aviso general de pruebas").waitFor();

    const unresolved = await prisma.notification.create({ data: {
      userId: student.id, type: "APPLICATION_STATUS", message: "Destino que ya no está disponible",
      metadata: { applicationId: crypto.randomUUID() },
    } });
    await page.getByRole("button", { name: "Actualizar notificaciones" }).click();
    await page.getByRole("listitem").filter({ hasText: unresolved.message }).getByRole("button", { name: "Ver postulación" }).click();
    await page.getByRole("main").getByRole("alert").waitFor();
    assert(new URL(page.url()).pathname === inbox);
    assert.equal((await prisma.notification.findUniqueOrThrow({ where: { id: unresolved.id } })).isRead, false);
    await page.route(`${api}/notifications/read-all`, async (route) => {
      assert.equal((await route.fetch({ maxRetries: 0 })).status(), 200);
      await route.abort("connectionreset");
    }, { times: 1 });
    await page.getByRole("button", { name: "Marcar todas como leídas" }).click();
    await page.getByRole("main").getByText("0 sin leer", { exact: true }).waitFor();
    assert.equal(await prisma.notification.count({ where: { userId: student.id, channel: "IN_APP", isRead: false } }), 0);

    // Preferencias persistidas por campo y concurrencia entre dos pestañas.
    await page.getByRole("link", { name: "Preferencias de notificaciones" }).click();
    await second.goto(`${webUrl}${preferences}`);
    const internal = page.getByRole("checkbox", { name: "Actualizaciones de mis postulaciones en el buzón" });
    await internal.uncheck();
    await page.getByRole("button", { name: "Guardar preferencias" }).click();
    await page.getByText("Preferencias guardadas. Se aplicarán a los próximos avisos.").waitFor();
    await second.getByRole("checkbox", { name: "Actualizaciones de mis postulaciones por correo" }).uncheck();
    await second.route(`${api}/notifications/preferences`, async (route) => {
      if (route.request().method() !== "PATCH") return route.continue();
      assert.equal((await route.fetch({ maxRetries: 0 })).status(), 200);
      await route.abort("connectionreset");
    }, { times: 1 });
    await second.getByRole("button", { name: "Guardar preferencias" }).click();
    await second.getByText(/Se recuperaron las preferencias guardadas|Preferencias guardadas. Se aplicarán/).waitFor();
    const saved = await prisma.user.findUniqueOrThrow({ where: { id: student.id } });
    assert.deepEqual(saved.notificationPreferences, { applicationUpdates: false, applicationEmail: false });
    await page.reload();
    assert.equal(await internal.isChecked(), false);
    assert.equal(await page.getByRole("checkbox", { name: "Actualizaciones de mis postulaciones por correo" }).isChecked(), false);
    await responsive(page, "preferencias-avisos");
    const noticeCount = await prisma.notification.count({ where: { userId: student.id, type: "APPLICATION_STATUS", channel: "IN_APP" } });
    await statusUpdate("ACCEPTED");
    assert.equal(await prisma.notification.count({ where: { userId: student.id, type: "APPLICATION_STATUS", channel: "IN_APP" } }), noticeCount);

    // Preferencias profesionales compartidas con perfil y dashboard.
    await page.getByRole("link", { name: "Volver a configuración" }).click();
    await page.getByRole("link", { name: "Abrir preferencias profesionales" }).click();
    await page.getByRole("checkbox", { name: "Datos", exact: true }).check();
    await page.getByRole("checkbox", { name: "Remoto", exact: true }).check();
    await page.getByLabel("Departamento", { exact: true }).selectOption("Managua");
    await page.getByLabel("Disponibilidad", { exact: true }).selectOption("Flexible");
    await page.getByRole("button", { name: "Guardar preferencias" }).click();
    await page.getByText("Preferencias guardadas.", { exact: true }).waitFor();
    await page.reload();
    await page.getByRole("checkbox", { name: "Datos", exact: true }).waitFor();
    assert(await page.getByRole("checkbox", { name: "Datos", exact: true }).isChecked());
    assert(await page.getByRole("checkbox", { name: "Remoto", exact: true }).isChecked());
    await responsive(page, "preferencias-profesionales");
    const profile = await prisma.studentProfile.findUniqueOrThrow({ where: { userId: student.id } });
    assert(profile.preferredTracks.includes("Datos"));
    assert(profile.preferredModalities.includes("Remoto"));
    assert.equal(profile.preferredCity, "Managua");
    assert.equal(profile.availability, "Flexible");

    // Regresión M05.1–M05.4 a través de sus entradas habituales.
    await page.goto(`${webUrl}/student-vacancies`);
    const original = await prisma.job.findFirstOrThrow({ where: { companyProfile: { userId: company.id }, id: { not: data.job.id } } });
    await page.getByRole("button", { name: `Comparar ${data.job.title}`, exact: true }).click();
    await page.getByRole("button", { name: `Comparar ${original.title}`, exact: true }).click();
    await page.getByRole("link", { name: "Comparar oportunidades" }).click();
    await page.getByRole("heading", { name: "Compara tus oportunidades" }).waitFor();
    await page.getByRole("link", { name: `Ver vacante: ${data.job.title}` }).click();
    await page.getByRole("link", { name: "Ver perfil público de empresa" }).click();
    await page.getByRole("heading", { name: "Innovación Tecnológica UAM Test" }).waitFor();
    await page.goto(`${webUrl}/student-profile`);
    await page.getByRole("heading", { name: "Tu historia profesional" }).waitFor();
    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: "Descargar mi CV" }).click();
    assert.deepEqual(await fs.readFile(await (await download).path()), cv);
    await page.goto(`${webUrl}${applicationPath}/${data.application.id}`);
    await page.getByRole("heading", { name: "Aceptada", exact: true }).waitFor();
    await page.getByText("En revisión → Aceptada", { exact: true }).waitFor();
    await page.goto(`${webUrl}${settings}`);
    await page.getByRole("heading", { name: "Configura tu experiencia" }).waitFor();
    await responsive(page, "configuracion");
    await page.getByRole("link", { name: "Abrir cuenta y seguridad" }).click();
    await page.getByRole("heading", { name: "Seguridad y cuenta" }).waitFor();
    await responsive(page, "cuenta");

    // Una lectura vieja en vuelo no aparece tras cambiar de cuenta en la misma pestaña.
    await page.goto(`${webUrl}${inbox}`);
    await page.getByRole("main").getByText("0 sin leer", { exact: true }).waitFor();
    let release;
    let requested;
    const pendingRequest = new Promise((resolve) => { requested = resolve; });
    const gate = new Promise((resolve) => { release = resolve; });
    await page.route(`${api}/notifications`, async (route) => {
      if (route.request().headers().authorization !== owner.Authorization) return route.continue();
      requested();
      await gate;
      await route.fulfill({ status: 200, headers: { "access-control-allow-origin": webUrl }, json: {
        success: true, data: { unreadCount: 99, notifications: [{ id: "old", type: "SYSTEM", message: "CONTENIDO PRIVADO ANTERIOR", isRead: false }] },
      } }).catch(() => {});
    }, { times: 1 });
    await page.getByRole("button", { name: "Actualizar notificaciones" }).click();
    await pendingRequest;
    await page.getByRole("button", { name: "Abrir opciones de sesión" }).click();
    await page.getByRole("button", { name: "Cerrar sesión" }).click();
    await page.waitForURL("**/login?reason=logged_out");
    await login(page, webUrl, data.alumni);
    release();
    await page.goto(`${webUrl}${inbox}`);
    await page.getByText("Aviso privado de Luis").waitFor();
    assert.equal(await page.getByText("CONTENIDO PRIVADO ANTERIOR").count(), 0);
    assert.equal(await page.getByText("Aviso general de pruebas").count(), 0);
    await page.getByRole("button", { name: "Marcar todas como leídas" }).click();
    await prisma.notification.deleteMany({ where: { userId: data.alumni.id, channel: "IN_APP" } });
    await page.getByRole("button", { name: "Actualizar notificaciones" }).click();
    await page.getByText("Tu buzón está al día").waitFor();
    await responsive(page, "buzon-vacio");
    await prisma.user.update({ where: { id: data.alumni.id }, data: { authVersion: { increment: 1 } } });
    await page.getByRole("button", { name: "Actualizar notificaciones" }).click();
    await page.waitForURL("**/login?reason=revoked");
    assert.equal((await context.request.get(`${api}/notifications`, { headers: guest })).status(), 401);
    assert.equal((await prisma.notification.findUniqueOrThrow({ where: { id: statusNotice.id } })).isRead, true);
    assert.deepEqual(errors, []);
    await fs.writeFile(path.join(output, "resultado.json"), JSON.stringify({
      milestone: "M05.5", result: "PASS", flows: ["notificaciones reales y canales", "lectura y doble clic", "contador compartido",
        "destinos autorizados", "destino no disponible", "marcar todas y respuesta perdida", "preferencias concurrentes y persistencia",
        "preferencias profesionales", "regresión M05.1–M05.4", "cambio de cuenta y respuesta tardía", "buzón vacío", "sesión revocada"],
      viewports: [320, 390, 768, 1024, 1440], zoom: [100, 200], consoleErrors: errors,
    }, null, 2));
    console.log("[M05.5] Notificaciones, preferencias, aislamiento, navegación y regresión aprobados.");
  }, { dashboardOnly: true });
} finally {
  const target = path.resolve(lab);
  assert.equal(path.dirname(target), path.resolve(os.tmpdir()));
  assert.match(path.basename(target), /^uam-m055-[a-zA-Z0-9]+$/);
  await fs.rm(target, { recursive: true, force: true });
}
