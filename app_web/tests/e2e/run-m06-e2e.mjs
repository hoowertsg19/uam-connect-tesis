import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";

const adminUrl = new URL(process.env.UAM_M06_TEST_DATABASE_ADMIN_URL || "http://invalid");
assert.equal(adminUrl.protocol, "postgresql:");
assert.equal(adminUrl.hostname, "127.0.0.1");
assert.equal(adminUrl.pathname, "/postgres");
assert(adminUrl.port && adminUrl.port !== "5432", "Usa un clúster exclusivo de pruebas.");

const backend = createRequire(path.resolve("../backend_api/package.json"));
const { runM02a } = await import("./run-m02a-e2e.mjs");
const makePdf = backend("./tests/corePdfFixture");
const lab = await fs.mkdtemp(path.join(os.tmpdir(), "uam-m06-"));
const cutover = process.env.UAM_M07_CUTOVER_FLUTTER_DIR;
const runCrossPlatform = process.env.UAM_T18_CROSS_PLATFORM === "1";
const cutoverOutput = runCrossPlatform ? "t18-cross-platform" : process.env.UAM_M07_NATIVE_LOGIN_SMOKE === "1" ? "m07-native-login" : "m07-cutover";
const output = path.resolve(process.env.UAM_E2E_OUTPUT_DIR ?? "output/playwright", cutover ? cutoverOutput : "m06");
const cutoverOptions = cutover ? await import("./m07-cutover.mjs") : null;
const tls = cutoverOptions ? await cutoverOptions.readTestCertificate() : null;

Object.assign(process.env, backend("./scripts/test-privacy-env.cjs"), {
  DATABASE_URL: adminUrl.href,
  NODE_ENV: "test",
  MAIL_MODE: "disabled",
  AI_EXTERNAL_ENABLED: "false",
  AI_MATCH_ENABLED: "false",
  CV_STORAGE_DRIVER: "local",
  CV_LOCAL_DIR: path.join(lab, "cv"),
  ...(runCrossPlatform && { INSTITUTIONAL_ROSTER_DIR: path.join(lab, "roster") }),
});
for (const key of Object.keys(process.env)) {
  if (/^(SMTP_|CLOUDINARY_|GEMINI_|OPENAI_|OLLAMA_|FIREBASE_|FCM_|R2_|AI_API_KEY$|MAIL_FROM$)/.test(key)) {
    delete process.env[key];
  }
}

const imageFixture = path.resolve("tests/e2e/company-image-store.cjs");
const clockFile = cutover ? path.join(lab, "advance-backend-clock") : undefined;
if (clockFile) process.env.UAM_M07_CUTOVER_CLOCK_FILE = clockFile;
else delete process.env.UAM_M07_CUTOVER_CLOCK_FILE;
process.env.IMAGE_STORAGE_PROVIDER = "r2";

const cv = makePdf();
const photo = await backend("sharp")({
  create: { width: 32, height: 20, channels: 3, background: "#0099a8" },
}).png().toBuffer();

async function apiFor(page, apiUrl, endpoint, options = {}) {
  const sessionToken = await page.evaluate(() => JSON.parse(sessionStorage.getItem("uam.session.v2")).jwt);
  return page.request.fetch(`${apiUrl}${endpoint}`, {
    ...options,
    headers: { authorization: `Bearer ${sessionToken}`, ...options.headers },
  });
}

async function seed(prisma, student, company) {
  const profile = await prisma.companyProfile.findUniqueOrThrow({ where: { userId: company.id } });
  const job = await prisma.job.create({
    data: {
      companyProfileId: profile.id,
      title: "QA M06 · Ingeniero Fullstack",
      description: "Vacante sintética M06 para evaluación completa de postulaciones.",
      requirements: "TypeScript, Next.js y PostgreSQL.",
      sector: "Tecnología",
      location: "Managua",
      modality: "HYBRID",
      opportunityType: "VACANCY",
      targetCareers: ["Ingeniería en Sistemas de Información"],
      schedule: "Tiempo completo",
      contactDetails: "talento@uamtest.com",
      benefitsConditions: "Seguro médico y capacitación.",
      status: "OPEN",
      slotsAvailable: 1,
      applicationLimit: 10,
    },
  });
  const version = await prisma.jobVersion.create({
    data: {
      jobId: job.id,
      title: job.title,
      description: job.description,
      requirements: job.requirements,
      sector: job.sector,
      location: job.location,
      modality: job.modality,
      opportunityType: job.opportunityType,
      targetCareers: job.targetCareers,
      versionNumber: 1,
      slotsAvailable: 1,
      applicationLimit: 10,
      schedule: "Tiempo completo",
      contactDetails: "talento@uamtest.com",
      benefitsConditions: "Seguro médico y capacitación.",
    },
  });
  await prisma.job.update({ where: { id: job.id }, data: { currentVersionId: version.id } });

  const otherJob = await prisma.job.create({
    data: {
      companyProfileId: profile.id,
      title: "QA M06 · Vacante para archivo",
      description: "Vacante abierta para probar archivado con motivo.",
      requirements: "Requisitos base.",
      location: "Managua",
      modality: "ON_SITE",
      opportunityType: "INTERNSHIP",
      targetCareers: ["Ingeniería Industrial"],
      schedule: "Medio tiempo",
      contactDetails: "rrhh@uamtest.com",
      benefitsConditions: "Estipendio mensual.",
      status: "OPEN",
      slotsAvailable: 2,
      applicationLimit: 10,
    },
  });

  await fs.mkdir(process.env.CV_LOCAL_DIR, { recursive: true });
  await fs.writeFile(path.join(process.env.CV_LOCAL_DIR, "m06.pdf"), cv);
  const document = await prisma.cvDocument.create({
    data: {
      userId: student.id,
      storageKey: "local_cv:m06.pdf",
      originalName: "CV-Estudiante-M06.pdf",
      sha256: crypto.createHash("sha256").update(cv).digest("hex"),
      byteSize: cv.length,
    },
  });
  await prisma.studentProfile.update({
    where: { userId: student.id },
    data: { currentCvDocumentId: document.id, cvUrl: document.storageKey },
  });

  const application = await prisma.application.create({
    data: {
      userId: student.id,
      jobId: job.id,
      jobVersionId: version.id,
      cvDocumentId: document.id,
      appliedCvUrl: document.storageKey,
      idempotencyId: crypto.randomUUID(),
      requestHash: crypto.createHash("sha256").update("m06-synthetic-app").digest("hex"),
    },
  });
  await prisma.applicationEvent.create({
    data: {
      applicationId: application.id,
      eventType: "EV_APP_01",
      actorUserId: student.id,
      toStatus: "PENDING",
      jobVersionId: version.id,
      newCvDocumentId: document.id,
    },
  });

  const notifApplicant = await prisma.notification.create({
    data: {
      userId: company.id,
      type: "NEW_APPLICANT",
      message: "Nueva postulación recibida en QA M06 · Ingeniero Fullstack",
      metadata: { jobId: job.id, applicationId: application.id },
    },
  });
  const notifVacancy = await prisma.notification.create({
    data: {
      userId: company.id,
      type: "VACANCY_STATUS",
      message: "Tu vacante QA M06 · Ingeniero Fullstack fue aprobada",
      metadata: { jobId: job.id },
    },
  });

  const studentTwo = await prisma.user.create({
    data: {
      email: "m061.second@uamv.edu.ni",
      passwordHash: student.passwordHash,
      role: "STUDENT",
      approvalStatus: "APPROVED",
      studentProfile: { create: {
        cif: "20269907", firstName: "Daniel", lastName: "Castillo",
        major: "Ingeniería Industrial", graduationYear: 2028,
        experience: "Proyecto de análisis de datos", skills: ["SQL", "Análisis de datos"],
        languages: [{ language: "Español" }, { language: "Inglés", level: "Intermedio" }],
      } },
    },
  });
  const secondApplication = await prisma.application.create({
    data: { userId: studentTwo.id, jobId: job.id, jobVersionId: version.id,
      appliedAt: new Date(Date.now() - 86_400_000) },
  });
  await prisma.application.create({
    data: { userId: studentTwo.id, jobId: otherJob.id, appliedAt: new Date(Date.now() - 8 * 86_400_000) },
  });
  const otherCompany = await prisma.user.create({
    data: {
      email: "m061.other@empresa.ni", passwordHash: company.passwordHash, role: "COMPANY",
      approvalStatus: "APPROVED", verifiedAt: new Date(), emailVerifiedAt: new Date(),
      companyProfile: { create: { companyName: "Empresa QA Separada", contactName: "Ana QA",
        nif: "J0310000990002", sector: "Tecnología", phone: "22222222", location: "Managua",
        approvalStatus: "APPROVED" } },
    },
    include: { companyProfile: true },
  });
  const foreignJob = await prisma.job.create({
    data: { title: "Vacante de otra empresa", description: "Oportunidad sintética privada.",
      companyProfileId: otherCompany.companyProfile.id, status: "OPEN" },
  });

  return { profile, job, otherJob, foreignJob, otherCompany, document, application, secondApplication, notifApplicant, notifVacancy };
}

async function login(page, webUrl, user, company = false) {
  await page.goto(`${webUrl}${company ? "/company-login" : "/login"}`);
  await page.getByLabel("Correo electrónico", { exact: true }).fill(user.email);
  await page.getByLabel("Contraseña", { exact: true }).fill("PassTest123!");
  await page.getByRole("button", { name: "Iniciar sesión" }).click();
  await page.waitForURL(company ? "**/company-dashboard" : "**/student-dashboard");
}

async function checkResponsive(page, name) {
  const device = await page.context().newCDPSession(page);
  try {
    for (const [width, height] of [
      [320, 800],
      [390, 844],
      [768, 1024],
      [1024, 768],
      [1440, 960],
    ]) {
      for (const zoom of [1, 2]) {
        const viewport = { width: width / zoom, height: height / zoom };
        await page.setViewportSize(viewport);
        await device.send("Emulation.setDeviceMetricsOverride", {
          ...viewport,
          deviceScaleFactor: zoom,
          mobile: false,
        });
        const bounds = await page.evaluate(() => {
          const root = document.documentElement;
          return {
            overflow: root.scrollWidth - root.clientWidth,
            protruding: root.scrollWidth === root.clientWidth ? [] : [...document.querySelectorAll("body *")]
              .filter((el) => el.getBoundingClientRect().right > root.clientWidth + 1 &&
                !el.parentElement?.closest('[aria-label="Tabla de comparación de candidatos"]'))
              .slice(0, 8).map((el) => String(el.className || el.tagName)),
            comparisonWithinPage: [...document.querySelectorAll('[aria-label="Tabla de comparación de candidatos"]')]
              .every((el) => el.getBoundingClientRect().right <= root.clientWidth + 1),
            clipped: [
              ...document.querySelectorAll("main a, main button, main input, main select, header a, header button"),
            ].filter((el) => {
              const rect = el.getBoundingClientRect();
              // Se comprueba el ancho del contenedor de la tabla por separado.
              if (el.closest('[role="region"][aria-label="Tabla de comparación de candidatos"]')) return false;
              return rect.width > 0 && (rect.left < -1 || rect.right > root.clientWidth + 1);
            }).map((el) => el.getAttribute("aria-label") || el.id || el.textContent.trim()),
          };
        });
        assert.deepEqual(
          bounds,
          { overflow: 0, protruding: [], comparisonWithinPage: true, clipped: [] },
          `Responsive fallo en ${name} (${width}px @ ${zoom * 100}%): ${JSON.stringify(bounds)}`,
        );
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
  await runM02a(async ({ context, prisma, student, company, webUrl, apiUrl }) => {
    const data = await seed(prisma, student, company);
    if (cutoverOptions) {
      const verify = runCrossPlatform ? (await import("./t18-cross-platform.mjs")).verifyCrossPlatform : cutoverOptions.verifyCutover;
      await verify({ context, prisma, student, company, data, webUrl, apiUrl, output, flutterDir: cutover, cv, tls, clockFile });
      return;
    }
    const [employerPage, studentPage, anonPage, otherPage] = await Promise.all([
      context.newPage(),
      context.newPage(),
      context.newPage(),
      context.newPage(),
    ]);
    const pageErrors = [];
    for (const p of [employerPage, studentPage, anonPage, otherPage]) {
      p.on("pageerror", (err) => pageErrors.push(err.message));
    }

    // 1. Control de acceso anónimo y por rol
    await anonPage.goto(`${webUrl}/company-vacancies`);
    await anonPage.waitForURL("**/company-login");
    await anonPage.goto(`${webUrl}/company-gallery`);
    await anonPage.waitForURL("**/company-login");
    assert.equal((await anonPage.request.get(`${apiUrl}/company/dashboard/activity`)).status(), 401);
    await anonPage.close();

    await login(studentPage, webUrl, student, false);
    await studentPage.goto(`${webUrl}/company-reports`);
    await studentPage.waitForURL("**/route-denied?required=company");

    // 2. Dashboard empresarial real + responsive
    await login(employerPage, webUrl, company, true);
    await employerPage.getByRole("heading", { level: 1, name: /Hola, Innovación Tecnológica UAM Test/i }).waitFor();
    await employerPage.getByText("QA M06 · Ingeniero Fullstack").first().waitFor();
    const activity = employerPage.getByRole("region", { name: "Resumen semanal" });
    await activity.getByText(/2 postulaciones nuevas/).waitFor();
    const activityResponse = await apiFor(employerPage, apiUrl, "/company/dashboard/activity");
    assert.equal(activityResponse.status(), 200);
    const weekly = (await activityResponse.json()).data.days;
    assert.deepEqual(weekly.map(({ count }) => count), [0, 0, 0, 0, 0, 1, 1]);
    for (let index = 1; index < weekly.length; index++) {
      assert.equal(Date.parse(weekly[index].date) - Date.parse(weekly[index - 1].date), 86_400_000);
    }
    await checkResponsive(employerPage, "company-dashboard");
    await employerPage.screenshot({ path: path.join(output, "emp-01-actividad.png"), fullPage: true });
    await employerPage.route("**/api/company/dashboard/activity", (route) => route.abort());
    await employerPage.getByRole("button", { name: "Actualizar panel empresarial" }).click();
    await activity.getByText("No pudimos cargar la actividad semanal").waitFor();
    await employerPage.unroute("**/api/company/dashboard/activity");
    await activity.getByRole("button", { name: "Reintentar" }).click();
    await activity.getByText(/2 postulaciones nuevas/).waitFor();
    await login(otherPage, webUrl, data.otherCompany, true);
    await otherPage.getByText(/Sin postulaciones nuevas/).waitFor();
    const foreignWeekly = await apiFor(otherPage, apiUrl, "/company/dashboard/activity");
    assert.deepEqual((await foreignWeekly.json()).data.days.map(({ count }) => count), Array(7).fill(0));
    assert.equal((await apiFor(studentPage, apiUrl, "/company/dashboard/activity")).status(), 403);

    // 3. La navegación permanece disponible mientras se verifica la sección de destino.
    await employerPage.emulateMedia({ reducedMotion: "no-preference" });
    const companyNav = employerPage.getByRole("navigation", { name: "Navegación empresarial" });
    const topbar = await employerPage.locator(".company-topbar").elementHandle();
    let finishVerification;
    const verification = new Promise((resolve) => { finishVerification = resolve; });
    const operationUrl = "**/api/company/operation-status";
    const delayOperation = async (route) => {
      if (new URL(route.request().frame().url()).pathname === "/company-profile") {
        await verification;
      }
      await route.continue().catch((error) => {
        if (!error.message.includes("Route is already handled")) throw error;
      });
    };
    await employerPage.route(operationUrl, delayOperation);
    try {
      await companyNav.getByRole("link", { name: "Perfil empresarial" }).click();
      await employerPage.locator("main").getByRole("status").filter({ hasText: "Cargando la sección" }).waitFor();
      assert.equal(await employerPage.locator("[data-company-loading]").evaluate((element) => getComputedStyle(element).animationName), "none");
      assert.equal(await topbar.evaluate((element) => element === document.querySelector(".company-topbar")), true);
      assert.equal(await companyNav.getByRole("link", { name: "Perfil empresarial" }).getAttribute("aria-current"), "page");
      assert.equal(await employerPage.getByRole("button", { name: "Editar perfil", exact: true }).count(), 0);
    } finally {
      finishVerification();
    }

    // Perfil empresarial: edición y persistencia
    await employerPage.getByRole("heading", { level: 1, name: "Perfil empresarial" }).waitFor();
    assert.equal(await employerPage.locator("main .company-workspace").evaluate((element) => getComputedStyle(element).animationName), "company-section-enter");
    await employerPage.unroute(operationUrl, delayOperation);
    await employerPage.getByRole("button", { name: "Editar perfil", exact: true }).click();
    await employerPage.getByLabel("Dirección de oficina").fill("Managua, Centro Corporativo UAM #42");
    await employerPage.getByRole("button", { name: "Guardar cambios del perfil" }).click();
    await employerPage.getByText("Perfil empresarial actualizado correctamente.").waitFor();
    const updatedProfile = await prisma.companyProfile.findUniqueOrThrow({ where: { userId: company.id } });
    assert.equal(updatedProfile.officeAddress, "Managua, Centro Corporativo UAM #42");

    // Galería: ruta propia, recuperación, validación de archivos y persistencia R2.
    await employerPage.getByRole("link", { name: "Gestionar galería" }).click();
    await employerPage.waitForURL("**/company-gallery");
    await employerPage.getByText("Tu galería aún no tiene fotografías").waitFor();
    await employerPage.route("**/api/company/profile/gallery", (route) => {
      if (route.request().method() === "POST") return route.abort();
      return route.continue();
    });
    await employerPage.getByRole("button", { name: "Agregar imagen" }).press("Enter");
    await employerPage.waitForFunction(() => document.activeElement?.id === "gallery-file");
    const file = employerPage.getByLabel("Imagen (JPG o PNG)");
    await file.setInputFiles({ name: "laboratorio.png", mimeType: "image/png", buffer: photo });
    const caption = employerPage.getByLabel(/Descripción opcional/);
    assert.equal(await caption.getAttribute("maxlength"), "120");
    await caption.fill("Laboratorio de prueba");
    await employerPage.getByRole("button", { name: "Agregar foto" }).click();
    await employerPage.getByRole("alert").waitFor();
    assert.equal(await caption.inputValue(), "Laboratorio de prueba");
    await employerPage.unroute("**/api/company/profile/gallery");
    await employerPage.getByRole("button", { name: "Agregar foto" }).click();
    await employerPage.getByRole("status").filter({ hasText: "La foto se agregó" }).waitFor();
    const galleryRow = await prisma.companyPhoto.findFirstOrThrow({ where: { companyProfileId: data.profile.id } });
    assert.match(galleryRow.publicId, /^r2:/);
    assert.equal(galleryRow.caption, "Laboratorio de prueba");
    const galleryImage = employerPage.getByRole("img", { name: galleryRow.caption });
    await galleryImage.waitFor();
    await employerPage.waitForFunction(() => [...document.images].some((image) =>
      image.alt === "Laboratorio de prueba" && image.complete && image.naturalWidth === 32));
    await employerPage.reload();
    await galleryImage.waitFor();
    await checkResponsive(employerPage, "company-gallery");
    await employerPage.screenshot({ path: path.join(output, "emp-13-galeria.png"), fullPage: true });
    const endpoint = "/company/profile/gallery";
    const requestPhoto = { name: "qa.png", mimeType: "image/png", buffer: photo };
    assert.equal((await apiFor(otherPage, apiUrl, `${endpoint}/${galleryRow.id}`, { method: "DELETE" })).status(), 404);
    assert.equal((await apiFor(studentPage, apiUrl, endpoint)).status(), 403);
    assert.equal((await apiFor(employerPage, apiUrl, endpoint, {
      method: "POST", multipart: { image: requestPhoto, caption: "X".repeat(121) },
    })).status(), 400);
    for (let index = 1; index < 8; index++) {
      const response = await apiFor(employerPage, apiUrl, endpoint, {
        method: "POST", multipart: { image: requestPhoto, caption: `Foto ${index + 1}` },
      });
      assert.equal(response.status(), 201);
    }
    assert.equal((await apiFor(employerPage, apiUrl, endpoint, {
      method: "POST", multipart: { image: requestPhoto, caption: "Novena foto" },
    })).status(), 409);
    await employerPage.reload();
    const addPhoto = employerPage.getByRole("button", { name: "Agregar imagen" });
    await addPhoto.waitFor();
    assert.equal(await addPhoto.isDisabled(), true);
    await employerPage.getByRole("button", { name: "Eliminar foto Laboratorio de prueba" }).click();
    const deleteDialog = employerPage.getByRole("dialog", { name: "¿Eliminar fotografía de la galería?" });
    await deleteDialog.getByRole("button", { name: "Cancelar" }).click();
    await galleryImage.waitFor();
    await employerPage.getByRole("button", { name: "Eliminar foto Laboratorio de prueba" }).click();
    await deleteDialog.getByRole("button", { name: "Eliminar foto" }).click();
    await employerPage.getByText("Foto eliminada de tu galería.").waitFor();
    assert.equal(await prisma.companyPhoto.count({ where: { id: galleryRow.id } }), 0);
    await employerPage.getByRole("link", { name: "Volver al perfil" }).click();
    await employerPage.waitForFunction(() => document.activeElement?.id === "galeria");

    // 4. Configuración: preferencias empresariales persistentes
    await employerPage.emulateMedia({ reducedMotion: "reduce" });
    await companyNav.getByRole("link", { name: "Ayuda", exact: true }).click();
    await employerPage.waitForFunction(() => document.activeElement?.id === "ayuda");
    await employerPage.getByRole("heading", { level: 1, name: "Configuración y seguridad" }).waitFor();
    assert.equal(await employerPage.locator("main .company-workspace").evaluate((element) => getComputedStyle(element).animationName), "none");
    await employerPage.emulateMedia({ reducedMotion: "no-preference" });
    const newAppsCheckbox = employerPage.getByLabel("Avisarme cuando reciba nuevas postulaciones");
    await newAppsCheckbox.uncheck();
    await employerPage.getByRole("button", { name: "Guardar preferencias" }).click();
    await employerPage.getByText("Preferencias empresariales guardadas.").waitFor();
    const prefsRow = await prisma.companyProfile.findUniqueOrThrow({ where: { userId: company.id } });
    assert.equal(prefsRow.notifyNewApplicants, false);

    // 5. Vacantes: alias /create-vacancy, vista previa S10.5, borrador, revisor de calidad, envío a revisión y bloqueo PENDING_APPROVAL
    await employerPage.goto(`${webUrl}/create-vacancy`);
    await employerPage.waitForURL("**/company-vacancies/new");
    await employerPage.getByRole("button", { name: "Continuar" }).click();
    await employerPage.getByRole("alert").getByText("Revisa los campos marcados para continuar.").waitFor();
    assert.equal(await employerPage.getByLabel("Título del puesto *").getAttribute("aria-invalid"), "true");
    await employerPage.getByLabel("Título del puesto *").fill("Desarrollador Backend M06");
    await employerPage.getByLabel(/Ubicación/).fill("Managua");
    await checkResponsive(employerPage, "vacante información");
    await employerPage.screenshot({ path: path.join(output, "emp-03-informacion.png"), fullPage: true });
    await employerPage.getByRole("button", { name: "Continuar" }).press("Enter");
    const requirementsHeading = employerPage.getByRole("heading", { name: "Describe el perfil que buscas" });
    await requirementsHeading.waitFor();
    await employerPage.waitForFunction(() => document.activeElement?.textContent.trim() === "Describe el perfil que buscas");
    await employerPage.getByRole("button", { name: "Continuar" }).click();
    assert.equal(await employerPage.getByLabel("Requisitos del perfil *").getAttribute("aria-invalid"), "true");
    await employerPage.getByLabel("Descripción de funciones y alcance *").fill("Diseño e implementación de APIs REST seguras en Node.js y PostgreSQL para proyectos reales.");
    await employerPage.getByLabel("Requisitos del perfil *").fill("JavaScript, SQL y pruebas automatizadas.");
    await employerPage.getByRole("button", { name: "Ingeniería en Sistemas de Información" }).click();
    await employerPage.getByLabel("Horario o dedicación *").fill("Lunes a viernes, 8:00 a.m. - 5:00 p.m.");
    await employerPage.getByLabel("Datos de contacto de la oferta *").fill("talento@empresa.com");
    await employerPage.getByLabel("Beneficios / estipendio *").fill("Seguro médico privado y mentoría técnica.");
    const slots = employerPage.locator("#vacancy-slots");
    const limit = employerPage.locator("#vacancy-limit");
    await slots.fill("5");
    await limit.fill("2");
    await employerPage.getByRole("button", { name: "Guardar borrador" }).click();
    await employerPage.getByRole("alert").getByText(/Revisa la capacidad/).waitFor();
    await employerPage.waitForFunction(() => document.activeElement?.id === "vacancy-limit");
    assert.equal(await slots.inputValue(), "5");
    assert.equal(await limit.inputValue(), "2");
    await limit.fill("25");

    await checkResponsive(employerPage, "vacante requisitos");
    await employerPage.screenshot({ path: path.join(output, "emp-03-requisitos.png"), fullPage: true });
    await employerPage.getByRole("button", { name: "Atrás" }).click();
    assert.equal(await employerPage.getByLabel("Título del puesto *").inputValue(), "Desarrollador Backend M06");
    await employerPage.getByRole("button", { name: "Continuar" }).click();
    assert.equal(await employerPage.getByLabel("Requisitos del perfil *").inputValue(), "JavaScript, SQL y pruebas automatizadas.");
    await employerPage.getByRole("button", { name: "Continuar" }).click();
    await employerPage.getByRole("heading", { name: "Revisa antes de publicar" }).waitFor();
    await checkResponsive(employerPage, "vacante revisión");
    await employerPage.screenshot({ path: path.join(output, "emp-03-revision.png"), fullPage: true });
    await employerPage.getByRole("button", { name: "Revisar calidad del anuncio" }).click();
    await employerPage.getByLabel("Resultado del revisor de calidad").waitFor();
    await employerPage.getByRole("button", { name: "Ver vista previa" }).click();
    await employerPage.getByLabel("Vista previa de vacante para participantes").getByText("Desarrollador Backend M06").waitFor();
    await checkResponsive(employerPage, "vacante vista previa");
    await employerPage.screenshot({ path: path.join(output, "emp-04-vista-previa.png"), fullPage: true });

    await employerPage.getByRole("button", { name: "Guardar borrador" }).click();
    await employerPage.waitForURL(/\/company-vacancies\/(?!new(?:$|\?))[^/?]+/);
    await employerPage.getByText(/Borrador guardado correctamente/).waitFor();
    const createdJobId = new URL(employerPage.url()).pathname.split("/").pop();
    assert(createdJobId && createdJobId !== "new");
    await employerPage.getByRole("button", { name: "Volver a editar" }).click();
    await employerPage.getByRole("button", { name: "Atrás" }).click();
    await employerPage.getByLabel("Requisitos del perfil *").fill("TypeScript y PostgreSQL.");
    await employerPage.getByRole("button", { name: "Continuar" }).click();
    await employerPage.getByRole("button", { name: "Ver vista previa" }).click();
    await employerPage.getByRole("button", { name: "Enviar a revisión" }).click();
    await employerPage.getByText(/enviada a revisión institucional/i).waitFor();
    await employerPage.getByText(/PENDING_APPROVAL/i).waitFor();
    const submittedJob = await prisma.job.findUniqueOrThrow({ where: { id: createdJobId } });
    assert.equal(submittedJob.status, "PENDING_APPROVAL");
    assert.equal(submittedJob.requirements, "TypeScript y PostgreSQL.");

    // Crear un segundo borrador y eliminarlo físicamente (RN-12)
    await employerPage.goto(`${webUrl}/company-vacancies/new`);
    await employerPage.getByLabel("Título del puesto *").fill("Borrador temporal eliminable");
    await employerPage.getByRole("button", { name: "Guardar borrador" }).click();
    await employerPage.waitForURL(/\/company-vacancies\/(?!new(?:$|\?))[^/?]+/);
    await employerPage.getByText("Borrador guardado correctamente.").waitFor();
    await employerPage.goto(`${webUrl}/company-vacancies`);
    await checkResponsive(employerPage, "company-vacancies");
    const draftCard = employerPage.locator("li", { hasText: "Borrador temporal eliminable" });
    await draftCard.getByRole("button", { name: "Eliminar borrador" }).click();
    await employerPage.getByRole("dialog").getByRole("button", { name: "Eliminar borrador" }).click();
    await employerPage.getByText("Borrador eliminado permanentemente.").waitFor();

    // Archivar otra vacante con validación de motivo >= 5 chars
    const archiveCard = employerPage.locator("li", { hasText: data.otherJob.title });
    await archiveCard.getByRole("button", { name: "Archivar" }).click();
    await employerPage.getByLabel("Motivo de archivo").fill("123");
    await employerPage.getByRole("button", { name: "Confirmar archivo" }).click();
    await employerPage.getByRole("dialog").getByRole("alert").waitFor();
    await employerPage.getByLabel("Motivo de archivo").fill("Puesto cubierto internamente");
    await employerPage.getByRole("button", { name: "Confirmar archivo" }).click();
    await employerPage.getByText("Oportunidad archivada correctamente.").waitFor();
    const archivedRow = await prisma.job.findUniqueOrThrow({ where: { id: data.otherJob.id } });
    assert.equal(archivedRow.status, "ARCHIVED");

    // Comparador EMP-07: datos reales en una misma vacante y acceso privado.
    const comparePath = `/company-vacancies/${data.job.id}/applicants`;
    await otherPage.goto(`${webUrl}${comparePath}`);
    await otherPage.getByText("No pudimos cargar las postulaciones").waitFor();
    assert.equal(await otherPage.getByText("Daniel Castillo").count(), 0);
    assert.equal((await apiFor(otherPage, apiUrl, `/company/jobs/${data.job.id}/applications`)).status(), 403);
    assert.equal((await apiFor(otherPage, apiUrl, `/company/applications/${data.application.id}/cv`)).status(), 403);
    assert.equal((await apiFor(otherPage, apiUrl, `/company/applications/${data.application.id}/documents/${data.document.id}`)).status(), 404);
    await employerPage.goto(`${webUrl}${comparePath}`);
    const firstCandidate = employerPage.getByRole("checkbox", { name: "Comparar a Sofía Mendoza" });
    const secondCandidate = employerPage.getByRole("checkbox", { name: "Comparar a Daniel Castillo" });
    await firstCandidate.waitFor();
    const compare = employerPage.getByRole("button", { name: "Comparar candidatos" });
    assert.equal(await compare.isDisabled(), true);
    await firstCandidate.press("Space");
    assert.equal(await compare.isDisabled(), true);
    await secondCandidate.check();
    await compare.press("Enter");
    await employerPage.waitForURL((url) => url.pathname.endsWith("/compare") && url.searchParams.get("ids")?.split(",").length === 2);
    const comparison = employerPage.getByRole("table", { name: "Datos de las candidaturas seleccionadas" });
    await comparison.getByRole("columnheader", { name: "Daniel Castillo" }).waitFor();
    await employerPage.waitForFunction(() => document.activeElement?.id === "candidate-compare-heading");
    await comparison.getByText("Proyecto de análisis de datos").waitFor();
    await comparison.getByText("Inglés (Intermedio)", { exact: false }).waitFor();
    await comparison.getByText("2028").waitFor();
    await comparison.getByText("Sin CV adjunto").waitFor();
    await employerPage.setViewportSize({ width: 390, height: 844 });
    const mobile = employerPage.getByRole("region", { name: "Comparación por atributos" });
    await mobile.getByText("Formación", { exact: true }).waitFor();
    await mobile.getByText("Proyecto de análisis de datos").waitFor();
    assert.equal(await comparison.isVisible(), false);
    await checkResponsive(employerPage, "candidate-comparison");
    await employerPage.setViewportSize({ width: 390, height: 844 });
    await employerPage.screenshot({ path: path.join(output, "emp-07-comparador-movil.png"), fullPage: true });
    const compareDownloadPromise = employerPage.waitForEvent("download");
    await mobile.getByRole("button", { name: "Descargar CV de Sofía Mendoza" }).press("Enter");
    assert.deepEqual(await fs.readFile(await (await compareDownloadPromise).path()), cv);
    await mobile.getByRole("button", { name: "Quitar a Daniel Castillo de la comparación" }).press("Enter");
    await employerPage.waitForURL((url) => url.pathname.endsWith("/applicants") && url.searchParams.get("selected") === data.application.id);
    await compare.waitFor();
    assert.equal(await firstCandidate.isChecked(), true);
    await employerPage.waitForFunction(() => document.activeElement?.id === "candidate-selection-heading");
    assert.equal(await compare.isDisabled(), true);
    await secondCandidate.check();
    await compare.click();
    await employerPage.waitForURL((url) => url.pathname.endsWith("/compare"));
    await employerPage.reload();
    await mobile.getByRole("link", { name: "Ver expediente de Daniel Castillo" }).press("Enter");
    await employerPage.waitForURL((url) => url.pathname.endsWith(`/applicants/${data.secondApplication.id}`));
    await employerPage.getByRole("link", { name: "Volver a postulantes" }).click();
    await mobile.getByText("Formación", { exact: true }).waitFor();
    await employerPage.setViewportSize({ width: 1440, height: 960 });

    // La sesión vencida se descarta antes de que se muestre el expediente.
    await otherPage.evaluate(() => {
      const session = JSON.parse(sessionStorage.getItem("uam.session.v2"));
      const [header] = session.jwt.split(".");
      const body = btoa(JSON.stringify({ exp: Math.floor(Date.now() / 1000) - 60 }));
      sessionStorage.setItem("uam.session.v2", JSON.stringify({ ...session, jwt: `${header}.${body}.expired` }));
    });
    await otherPage.goto(`${webUrl}${comparePath}`);
    await otherPage.waitForURL("**/company-login?reason=expired");
    assert.equal(await otherPage.getByText("Daniel Castillo").count(), 0);

    // 6. Candidatos, descarga de CV privado y decisiones RN-05 (PENDING -> REVIEWING -> ACCEPTED + jobAutoClosed)
    await employerPage.goto(`${webUrl}/company-vacancies/${data.otherJob.id}/applicants/${data.application.id}`);
    await employerPage.getByText("Postulación no disponible").waitFor();

    await employerPage.goto(`${webUrl}/company-vacancies/${data.job.id}/applicants/${data.application.id}`);
    await employerPage.getByRole("heading", { level: 1 }).waitFor();
    const cvDownloadPromise = employerPage.waitForEvent("download");
    await employerPage.getByRole("button", { name: /^Descargar CV( \(PDF\))?$/ }).click();
    const cvDownload = await cvDownloadPromise;
    assert.deepEqual(await fs.readFile(await cvDownload.path()), cv);

    await employerPage.getByRole("button", { name: "Iniciar revisión" }).click();
    await employerPage.getByText("La postulación pasó a En revisión.").waitFor();
    await employerPage.getByRole("button", { name: "Seleccionar candidato" }).click();
    await employerPage.getByText(/no confirma ni formaliza una contratación laboral/i).waitFor();
    await employerPage.getByRole("button", { name: "Confirmar decisión" }).click();
    await employerPage.getByText(/La vacante fue cerrada automáticamente/i).waitFor();

    const acceptedApp = await prisma.application.findUniqueOrThrow({ where: { id: data.application.id } });
    assert.equal(acceptedApp.status, "ACCEPTED");
    const closedJob = await prisma.job.findUniqueOrThrow({ where: { id: data.job.id } });
    assert.equal(closedJob.status, "CLOSED");

    // 7. Notificaciones empresariales
    await employerPage.goto(`${webUrl}/company-notifications`);
    await employerPage.getByText(data.notifApplicant.message).waitFor();
    await employerPage.getByRole("button", { name: "Marcar todas como leídas" }).click();
    await employerPage.getByText("0 sin leer").waitFor();
    assert.equal(
      await prisma.notification.count({
        where: { userId: company.id, channel: "IN_APP", isRead: false },
      }),
      0,
    );

    // 8. Reportes y exportación privada Excel (.xlsx)
    await employerPage.goto(`${webUrl}/company-reports`);
    await employerPage.getByRole("heading", { level: 1, name: "Reportes de reclutamiento" }).waitFor();
    await checkResponsive(employerPage, "company-reports");
    const xlsxDownloadPromise = employerPage.waitForEvent("download");
    await employerPage.getByRole("button", { name: "Exportar Excel (.xlsx)" }).click();
    const xlsxDownload = await xlsxDownloadPromise;
    const xlsxBytes = await fs.readFile(await xlsxDownload.path());
    assert(xlsxBytes.length > 100, "El reporte XLSX debe tener contenido.");
    assert.equal(xlsxBytes[0], 0x50);
    assert.equal(xlsxBytes[1], 0x4b);

    assert.deepEqual(pageErrors, []);
    await fs.writeFile(
      path.join(output, "resultado.json"),
      JSON.stringify(
        {
          milestone: "M06.1",
          result: "PASS",
          flows: [
            "control de acceso y roles",
            "dashboard empresarial y responsive",
            "EMP-01 actividad real por día, aislamiento, error y reintento",
            "EMP-13 galería R2 aislada: carga, persistencia, límites, permisos, eliminación y errores",
            "EMP-07 comparación por vacante, CV privado, aislamiento, permisos y sesión vencida",
            "perfil empresarial",
            "preferencias empresariales",
            "vacantes RN-10, vista previa S10.5, borrador, calidad, envío y bloqueo PENDING_APPROVAL",
            "borrado físico borrador RN-12 y archivo con motivo >= 5",
            "aislamiento PII por jobId, descarga privada CV PDF y decisiones RN-05 con cierre automático",
            "buzón de notificaciones empresariales",
            "reportes empresariales y exportación Excel XLSX",
          ],
          viewports: [320, 390, 768, 1024, 1440],
          zoom: [100, 200],
          consoleErrors: pageErrors,
        },
        null,
        2,
      ),
    );
    console.log("[M06] Flujo empresarial completo aprobado end-to-end.");
  }, { dashboardOnly: true,
    backendPreload: imageFixture,
    additionalWebOrigin: cutoverOptions?.origin,
    publicApiUrl: cutoverOptions ? `${cutoverOptions.origin}/api` : undefined,
    chromiumArgs: tls ? [`--ignore-certificate-errors-spki-list=${tls.pin}`] : [], });
} finally {
  const target = path.resolve(lab);
  assert.equal(path.dirname(target), path.resolve(os.tmpdir()));
  assert.match(path.basename(target), /^uam-m06-[a-zA-Z0-9]+$/);
  await fs.rm(target, { recursive: true, force: true });
}
