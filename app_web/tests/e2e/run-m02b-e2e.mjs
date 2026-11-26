import { createRequire } from "node:module";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { chromium } from "playwright-core";

const APP_WEB_DIR = process.cwd();
const BACKEND_DIR = path.resolve(APP_WEB_DIR, "..", "backend_api");
const OUTPUT_DIR = path.resolve(APP_WEB_DIR, "output", "playwright");

const BACKEND_PORT = 5058;
const FRONTEND_PORT = 3002;
const API_BASE_URL = `http://127.0.0.1:${BACKEND_PORT}/api`;
const WEB_BASE_URL = `http://127.0.0.1:${FRONTEND_PORT}`;
const TEST_JWT_SECRET = "uam-m02b-isolated-e2e-jwt-secret-key-2026";
const TEST_OTP_SECRET = "uam-m02b-isolated-e2e-otp-secret-key-2026";
const PRIVACY_VERSION = "v2026-pilot";

const BROWSER_CANDIDATES = [
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
];

const VIEWPORTS = [
  { name: "320", width: 320, height: 800 },
  { name: "390", width: 390, height: 844 },
  { name: "768", width: 768, height: 1024 },
  { name: "1024", width: 1024, height: 768 },
  { name: "1440", width: 1440, height: 900 },
];

const requireFromBackend = createRequire(path.join(BACKEND_DIR, "package.json"));
const { Client: PgClient } = requireFromBackend("pg");
const { PrismaClient } = requireFromBackend("@prisma/client");
const { PrismaPg } = requireFromBackend("@prisma/adapter-pg");
const ExcelJS = requireFromBackend("exceljs");
const { fixtureAccess } = requireFromBackend("./tests/fixtures/accessSession.cjs");
const dotenv = requireFromBackend("dotenv");

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

function findBrowserExecutable() {
  for (const candidate of BROWSER_CANDIDATES) {
    if (fs.existsSync(candidate)) return candidate;
  }
  throw new Error(
    `No se encontró Chrome o Edge en las rutas esperadas: ${BROWSER_CANDIDATES.join(", ")}`,
  );
}

function resolveLoopbackBaseDatabaseUrl() {
  if (!process.env.DATABASE_URL) dotenv.config({ path: path.join(BACKEND_DIR, ".env"), quiet: true });
  const raw = process.env.DATABASE_URL;
  assert(
    raw,
    "No se encontró DATABASE_URL local en el entorno para derivar el test DB.",
  );

  const parsed = new URL(raw);
  const allowedHosts = new Set(["127.0.0.1", "localhost", "::1"]);
  assert(
    allowedHosts.has(parsed.hostname),
    `El host de PostgreSQL (${parsed.hostname}) debe ser loopback local para pruebas E2E aisladas.`,
  );
  return parsed;
}

function runCommandSync(command, args, cwd, extraEnv = {}) {
  const result = spawnSync(command, args, {
    cwd,
    env: { ...process.env, ...extraEnv },
    shell: true,
    encoding: "utf8",
  });
  if (result.status !== 0) {
    throw new Error(
      `Falló "${command} ${args.join(" ")}" (exit ${result.status}):\n${result.stderr || result.stdout}`,
    );
  }
  return result.stdout;
}

async function waitForHttpReady(url, label, timeoutMs = 30_000) {
  const started = Date.now();
  let lastDetail = "sin respuesta";
  while (Date.now() - started < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok || res.status === 307 || res.status === 308 || res.status === 200) {
        return;
      }
      lastDetail = `HTTP ${res.status}`;
    } catch (error) {
      lastDetail = error instanceof Error ? error.message : String(error);
    }
    await new Promise((resolve) => setTimeout(resolve, 350));
  }
  throw new Error(`${label} no estuvo disponible dentro de ${timeoutMs} ms en ${url} (${lastDetail}).`);
}

function killChildTree(child) {
  if (!child || child.killed) return;
  try {
    if (process.platform === "win32" && child.pid) {
      spawnSync("taskkill", ["/PID", String(child.pid), "/T", "/F"], {
        stdio: "ignore",
      });
    } else {
      child.kill("SIGTERM");
    }
  } catch {
    // Proceso ya cerrado
  }
}

async function verifyResponsiveAndZoom(context, pathRoute, prefix, checkKeyboard = false) {
  const page = await context.newPage();
  const pageConsoleErrors = [];
  const pageRuntimeErrors = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") pageConsoleErrors.push(msg.text());
  });
  page.on("pageerror", (err) => {
    pageRuntimeErrors.push(String(err));
  });

  await page.goto(`${WEB_BASE_URL}${pathRoute}`, { waitUntil: "networkidle" });

  for (const vp of VIEWPORTS) {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await page.waitForTimeout(100);

    const report = await page.evaluate(() => {
      const doc = document.documentElement;
      const imgs = Array.from(document.querySelectorAll("img"));
      const brokenImgs = imgs
        .filter((img) => {
          const style = window.getComputedStyle(img);
          if (style.display === "none" || style.visibility === "hidden") return false;
          const hiddenParent = img.closest(".hidden");
          if (hiddenParent && window.getComputedStyle(hiddenParent).display === "none") {
            return false;
          }
          return !img.complete || img.naturalWidth === 0;
        })
        .map((img) => img.getAttribute("src"));

      return {
        scrollWidth: doc.scrollWidth,
        innerWidth: window.innerWidth,
        brokenImgs,
      };
    });

    assert(
      report.scrollWidth <= report.innerWidth,
      `Desbordamiento horizontal en ${pathRoute} (${vp.name}px): ${report.scrollWidth} > ${report.innerWidth}`,
    );
    assert(
      report.brokenImgs.length === 0,
      `Imágenes rotas en ${pathRoute} (${vp.name}px): ${report.brokenImgs.join(", ")}`,
    );

    if (["390", "768", "1440"].includes(vp.name)) {
      await page.screenshot({
        path: path.join(OUTPUT_DIR, `m02b-${prefix}-${vp.name}.png`),
        fullPage: true,
      });
    }
  }

  for (const vp of [VIEWPORTS[0], VIEWPORTS[4]]) {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await page.evaluate(() => {
      document.documentElement.style.fontSize = "32px";
    });
    await page.waitForTimeout(100);

    const zoomReport = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
    }));

    assert(
      zoomReport.scrollWidth <= zoomReport.innerWidth,
      `Desbordamiento al 200% en ${pathRoute} (${vp.name}px): ${zoomReport.scrollWidth} > ${zoomReport.innerWidth}`,
    );

    await page.evaluate(() => {
      document.documentElement.style.fontSize = "";
    });
  }

  if (checkKeyboard) {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.keyboard.press("Tab");
    const hasFocus = await page.evaluate(
      () => document.activeElement !== null && document.activeElement !== document.body,
    );
    assert(hasFocus, `Tab inicial no movió el foco en ${pathRoute}.`);
  }

  assert(
    pageConsoleErrors.length === 0,
    `Errores de consola en ${pathRoute}: ${pageConsoleErrors.join(" | ")}`,
  );
  assert(
    pageRuntimeErrors.length === 0,
    `Errores de ejecución en ${pathRoute}: ${pageRuntimeErrors.join(" | ")}`,
  );

  await page.close();
}

async function seedRosterAndAdmin({
  testDbUrl,
  tmpRosterDir,
}) {
  const adapter = new PrismaPg({ connectionString: testDbUrl.toString() });
  const prisma = new PrismaClient({ adapter });

  const admin = await prisma.user.create({
    data: {
      email: "admin.e2e@uamv.edu.ni",
      passwordHash: "fixture-hash",
      role: "ADMIN",
      approvalStatus: "APPROVED",
      verifiedAt: new Date(),
      emailVerifiedAt: new Date(),
    },
  });

  // Preparar entorno para activar padrón oficial usando el servicio real de backend_api
  process.env.DATABASE_URL = testDbUrl.toString();
  process.env.JWT_SECRET = TEST_JWT_SECRET;
  process.env.OTP_SECRET = TEST_OTP_SECRET;
  process.env.INSTITUTIONAL_ROSTER_DIR = tmpRosterDir;
  process.env.NODE_ENV = "test";
  const adminToken = await fixtureAccess(prisma, admin);

  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Padron");
  sheet.addRow([
    "cif",
    "academicStatus",
    "firstName",
    "lastName",
    "email",
    "major",
    "active",
    "graduationYear",
    "gender",
    "faculty",
  ]);
  sheet.addRow([
    "26010001",
    "STUDENT",
    "Ana Lucía",
    "Vargas",
    "ana.estudiante@uamv.edu.ni",
    "Ingeniería en Sistemas de Información",
    true,
    2027,
    "Femenino",
    "Facultad de Ingeniería y Arquitectura",
  ]);
  sheet.addRow([
    "19020002",
    "ALUMNI",
    "Carlos Manuel",
    "Méndez",
    "carlos.egresado@uamv.edu.ni",
    "Ingeniería Industrial",
    true,
    2022,
    "Masculino",
    "Facultad de Ingeniería y Arquitectura",
  ]);
  sheet.addRow([
    "99000001",
    "STUDENT",
    "Registro Inactivo",
    "Test",
    "inactivo@uamv.edu.ni",
    "Derecho",
    false,
    2026,
    "Otro",
    "Facultad de Ciencias Jurídicas",
  ]);

  const buffer = Buffer.from(await workbook.xlsx.writeBuffer());
  const rosterSource = requireFromBackend("./src/services/institutionalRosterSource");
  const backendDb = requireFromBackend("./src/config/prisma");
  const securityService = requireFromBackend("./src/services/securityChallengeService");

  await rosterSource.activateRoster({
    buffer,
    actorUserId: admin.id,
  });

  return {
    prisma,
    backendDb,
    adminToken,
    decryptSecurityMail: securityService.decryptSecurityMail,
  };
}

async function readLatestSecurityPayload(
  prisma,
  email,
  decryptSecurityMail,
  eventKeyPrefix = null,
  notificationType = "SECURITY",
) {
  const user = await prisma.user.findUnique({ where: { email } });
  assert(user, `No se encontró usuario ${email} en la base aislada.`);

  const notification = await prisma.notification.findFirst({
    where: {
      userId: user.id,
      ...(notificationType ? { type: notificationType } : {}),
      channel: "EMAIL",
      ...(eventKeyPrefix ? { eventKey: { startsWith: eventKeyPrefix } } : {}),
    },
    orderBy: { createdAt: "desc" },
  });
  assert(notification?.metadata?.securityPayload, `No hay securityPayload para ${email}.`);
  return {
    user,
    payload: decryptSecurityMail(notification.metadata.securityPayload),
  };
}

async function main() {
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });

  const baseDbUrl = resolveLoopbackBaseDatabaseUrl();
  const dbName = `uam_test_m02b_${crypto.randomBytes(6).toString("hex")}`;
  const tmpRosterDir = fs.mkdtempSync(path.join(os.tmpdir(), "uam-m02b-roster-"));

  const adminUrl = new URL(baseDbUrl.toString());
  adminUrl.pathname = "/postgres";

  const testDbUrl = new URL(baseDbUrl.toString());
  testDbUrl.pathname = `/${dbName}`;

  const adminClient = new PgClient({ connectionString: adminUrl.toString() });
  let prisma = null;
  let backendDb = null;
  let backendProc = null;
  let nextProc = null;
  let browser = null;

  try {
    await adminClient.connect();
    await adminClient.query(`CREATE DATABASE "${dbName}"`);

    console.log(`[M02-B E2E] Aplicando migraciones en ${dbName}...`);
    runCommandSync("npx", ["prisma", "migrate", "deploy"], BACKEND_DIR, {
      DATABASE_URL: testDbUrl.toString(),
    });

    const seeded = await seedRosterAndAdmin({ testDbUrl, tmpRosterDir });
    prisma = seeded.prisma;
    backendDb = seeded.backendDb;
    const { adminToken, decryptSecurityMail } = seeded;

    const backendEnv = {
      ...process.env,
      PORT: String(BACKEND_PORT),
      DATABASE_URL: testDbUrl.toString(),
      JWT_SECRET: TEST_JWT_SECRET,
      OTP_SECRET: TEST_OTP_SECRET,
      INSTITUTIONAL_ROSTER_DIR: tmpRosterDir,
      CORS_ORIGIN: `${WEB_BASE_URL},http://localhost:${FRONTEND_PORT}`,
      FRONTEND_URL: WEB_BASE_URL,
      AUTH_RATE_LIMIT_MAX: "10000",
      MAIL_MODE: "disabled",
      NODE_ENV: "test",
      PRIVACY_POLICY_APPROVED: "true",
      PRIVACY_POLICY_VERSION: PRIVACY_VERSION,
      PRIVACY_RESPONSIBLE: "Universidad Americana (UAM)",
      PRIVACY_CONTACT_EMAIL: "privacidad@uamv.edu.ni",
      PRIVACY_PURPOSE:
        "Gestión institucional de empleabilidad, prácticas profesionales y vinculación con empresas aliadas.",
      PRIVACY_RETENTION_DAYS: "365",
      PRIVACY_NOTICE_TEXT:
        "La Universidad Americana (UAM) garantiza la protección y el uso confidencial de los datos personales suministrados en UAM Connect exclusivamente para fines académicos y de vinculación laboral.",
    };

    console.log(`[M02-B E2E] Iniciando backend_api en 127.0.0.1:${BACKEND_PORT}...`);
    backendProc = spawn("node", ["src/index.js"], {
      cwd: BACKEND_DIR,
      env: backendEnv,
      stdio: ["ignore", "pipe", "pipe"],
    });
    backendProc.stdout?.on("data", (chunk) => {
      process.stdout.write(`[backend stdout] ${chunk}`);
    });
    backendProc.stderr?.on("data", (chunk) => {
      process.stderr.write(`[backend stderr] ${chunk}`);
    });
    backendProc.on("exit", (code) => {
      if (code !== null && code !== 0) {
        console.error(`[backend exit] code=${code}`);
      }
    });
    await waitForHttpReady(`${API_BASE_URL}/health`, "backend_api M02-B");

    console.log(`[M02-B E2E] Compilando e iniciando app_web contra ${API_BASE_URL}...`);
    runCommandSync("npx", ["next", "build"], APP_WEB_DIR, {
      NEXT_PUBLIC_API_URL: API_BASE_URL,
    });

    nextProc = spawn(
      "npx",
      ["next", "start", "-H", "127.0.0.1", "-p", String(FRONTEND_PORT)],
      {
        cwd: APP_WEB_DIR,
        env: {
          ...process.env,
          NEXT_PUBLIC_API_URL: API_BASE_URL,
        },
        shell: true,
        stdio: ["ignore", "pipe", "pipe"],
      },
    );
    await waitForHttpReady(`${WEB_BASE_URL}/welcome`, "Next.js app_web M02-B");

    browser = await chromium.launch({
      executablePath: findBrowserExecutable(),
      headless: true,
      args: ["--no-sandbox", "--disable-gpu"],
    });

    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
    });

    const serverErrors = [];
    const pageErrors = [];
    context.on("page", (p) => {
      p.on("pageerror", (err) => pageErrors.push(String(err)));
      p.on("response", (res) => {
        if (res.status() >= 500) {
          serverErrors.push(`${res.status()} ${res.url()}`);
        }
      });
    });

    // 1. Auditoría visual / responsive / 200% zoom / teclado en rutas M02-B
    await verifyResponsiveAndZoom(context, "/welcome", "pub01", true);
    await verifyResponsiveAndZoom(context, "/register", "auth04", true);
    await verifyResponsiveAndZoom(context, "/forgot-password", "recovery", true);
    await verifyResponsiveAndZoom(context, "/company-terms", "auth08", true);
    await verifyResponsiveAndZoom(context, "/company-register", "auth09", true);
    await verifyResponsiveAndZoom(context, "/privacidad", "privacy", false);

    // 2. PUB-01 -> /register + AUTH-04 / AUTH-05 Estudiante + OTP inválido/reenvío/revisión
    const tabA = await context.newPage();
    await tabA.goto(`${WEB_BASE_URL}/welcome`, { waitUntil: "networkidle" });
    await tabA.getByRole("link", { name: /Encontrar oportunidades/i }).click();
    await tabA.waitForURL("**/register");

    // CIF inválido local
    await tabA.getByLabel(/Número de CIF institucional/i).fill("1234");
    await tabA.getByRole("button", { name: /Validar CIF y continuar/i }).click();
    await tabA
      .getByText(/El CIF institucional debe contener exactamente 8 dígitos/i)
      .waitFor({ state: "visible" });

    // CIF estudiante válido (26010001)
    await tabA.getByLabel(/Número de CIF institucional/i).fill("26010001");
    await tabA.getByRole("button", { name: /Validar CIF y continuar/i }).click();

    const emailField = tabA.getByLabel("Correo institucional", { exact: true });
    await emailField.waitFor({ state: "visible" });

    // Rechazar correo no institucional
    await emailField.fill("ana.estudiante@gmail.com");
    await tabA.getByLabel("Contraseña", { exact: true }).fill("Estudiante2026!");
    await tabA.getByLabel("Confirmar contraseña", { exact: true }).fill("Estudiante2026!");
    await tabA.getByLabel(/Acepto el Aviso de Privacidad/i).check();
    await tabA.getByRole("button", { name: /Crear cuenta y enviar OTP/i }).click();
    await tabA
      .getByRole("alert")
      .getByText(/Debes utilizar tu correo institucional @uamv\.edu\.ni/i)
      .waitFor({ state: "visible" });

    // Enviar con correo válido autorizado en el padrón
    await emailField.fill("ana.estudiante@uamv.edu.ni");
    await tabA.getByRole("button", { name: /Crear cuenta y enviar OTP/i }).click();

    const otpInput = tabA.getByLabel(/Código de verificación/i);
    await otpInput.waitFor({ state: "visible" });

    // Garantizar cero secretos en URL o storage
    const urlAfterReg = tabA.url();
    assert(!urlAfterReg.includes("Estudiante2026"), "La URL no debe contener contraseñas.");
    const studentInitialMail = await readLatestSecurityPayload(
      prisma,
      "ana.estudiante@uamv.edu.ni",
      decryptSecurityMail,
    );
    const firstOtp = String(studentInitialMail.payload.code);
    const wrongOtp = firstOtp === "999999" ? "999998" : "999999";

    // Probar OTP incorrecto
    await otpInput.fill(wrongOtp);
    await tabA.getByRole("button", { name: /Confirmar correo y continuar/i }).click();
    await tabA.getByRole("alert").waitFor({ state: "visible" });

    // Esperar ventana/actualizar sentAt en DB para verificar botón real de reenvío 60s
    await prisma.emailVerificationChallenge.updateMany({
      where: { userId: studentInitialMail.user.id },
      data: { sentAt: new Date(Date.now() - 62_000) },
    });
    await tabA.getByRole("button", { name: /Reenviar código/i }).click();
    await tabA.getByText(/Enviamos un nuevo código/i).waitFor({ state: "visible" });

    const studentFreshMail = await readLatestSecurityPayload(
      prisma,
      "ana.estudiante@uamv.edu.ni",
      decryptSecurityMail,
    );
    await otpInput.fill(String(studentFreshMail.payload.code));
    await tabA.getByRole("button", { name: /Confirmar correo y continuar/i }).click();

    // Paso 4: Revisión precargada -> Confirmar
    const reviewFirstName = tabA.getByLabel("Nombres", { exact: true });
    await reviewFirstName.waitFor({ state: "visible" });
    assert(
      (await reviewFirstName.inputValue()) === "Ana Lucía",
      "La revisión debe precargar el nombre desde el padrón institucional.",
    );
    await tabA.screenshot({
      path: path.join(OUTPUT_DIR, "m02b-auth04-review-1440.png"),
      fullPage: true,
    });
    await tabA.getByRole("button", { name: /Confirmar datos y finalizar/i }).click();
    await tabA.getByText(/Cuenta verificada y aprobada/i).waitFor({ state: "visible" });

    // 3. Registrar ALUMNI (19020002) en otra pestaña y confirmar estado PENDING
    const tabAlumni = await context.newPage();
    await tabAlumni.goto(`${WEB_BASE_URL}/register`, { waitUntil: "networkidle" });
    await tabAlumni.getByLabel(/Número de CIF institucional/i).fill("19020002");
    await tabAlumni.getByRole("button", { name: /Validar CIF y continuar/i }).click();
    await tabAlumni.getByLabel("Correo institucional", { exact: true }).fill("carlos.egresado@uamv.edu.ni");
    await tabAlumni.getByLabel("Contraseña", { exact: true }).fill("Egresado2026!");
    await tabAlumni.getByLabel("Confirmar contraseña", { exact: true }).fill("Egresado2026!");
    await tabAlumni.getByLabel(/Acepto el Aviso de Privacidad/i).check();
    await tabAlumni.getByRole("button", { name: /Crear cuenta y enviar OTP/i }).click();

    await tabAlumni.getByLabel(/Código de verificación/i).waitFor({ state: "visible" });
    const alumniMail = await readLatestSecurityPayload(
      prisma,
      "carlos.egresado@uamv.edu.ni",
      decryptSecurityMail,
    );
    await tabAlumni.getByLabel(/Código de verificación/i).fill(String(alumniMail.payload.code));
    await tabAlumni.getByRole("button", { name: /Confirmar correo y continuar/i }).click();
    await tabAlumni.getByLabel("Nombres", { exact: true }).waitFor({ state: "visible" });
    await tabAlumni.getByRole("button", { name: /Confirmar datos y finalizar/i }).click();
    await tabAlumni.getByText(/pendiente de aprobación institucional/i).waitFor({ state: "visible" });
    await tabAlumni.close();

    // 4. Iniciar sesión como Ana en tabA -> AUTH-07 Onboarding (/student-welcome -> /student-skills)
    await tabA.goto(`${WEB_BASE_URL}/login`, { waitUntil: "networkidle" });
    await tabA.getByLabel("Correo electrónico", { exact: true }).fill("ana.estudiante@uamv.edu.ni");
    await tabA.getByLabel("Contraseña", { exact: true }).fill("Estudiante2026!");
    await tabA.getByRole("button", { name: "Iniciar sesión" }).click();
    await tabA.waitForURL("**/student-dashboard");

    await tabA.goto(`${WEB_BASE_URL}/student-welcome`, { waitUntil: "networkidle" });
    await tabA.screenshot({
      path: path.join(OUTPUT_DIR, "m02b-auth07-welcome-1440.png"),
      fullPage: true,
    });
    await tabA.getByRole("link", { name: /Personalizar mis competencias/i }).click();
    await tabA.waitForURL("**/student-skills");

    await tabA.getByRole("button", { name: "Flutter" }).click();
    await tabA.getByRole("button", { name: "Python" }).click();
    await tabA.getByRole("button", { name: /Guardar competencias y continuar/i }).click();
    await tabA.getByText(/Selecciona al menos 3 competencias/i).waitFor({ state: "visible" });

    await tabA.getByLabel(/Agregar competencia personalizada/i).fill("Arquitectura Web");
    await tabA.getByRole("button", { name: "Agregar", exact: true }).click();
    await tabA.getByRole("button", { name: "Híbrido", exact: true }).click();
    await tabA.screenshot({
      path: path.join(OUTPUT_DIR, "m02b-auth07-skills-1440.png"),
      fullPage: true,
    });
    await tabA.getByRole("button", { name: /Guardar competencias y continuar/i }).click();
    await tabA.waitForURL("**/student-dashboard");

    const updatedStudentProfile = await prisma.studentProfile.findUnique({
      where: { userId: studentFreshMail.user.id },
    });
    assert(
      updatedStudentProfile?.skills.includes("Arquitectura Web"),
      "Las competencias de AUTH-07 debieron persistirse en PostgreSQL.",
    );

    // 5. Recuperación de contraseña OTP en Tab B + verificación de revocación de sesión previa en Tab A
    const tabRecovery = await context.newPage();
    await tabRecovery.goto(`${WEB_BASE_URL}/forgot-password`, { waitUntil: "networkidle" });
    await tabRecovery.getByLabel(/Correo electrónico registrado/i).fill("ana.estudiante@uamv.edu.ni");
    await tabRecovery.getByRole("button", { name: /Enviar código OTP/i }).click();

    const recOtpInput = tabRecovery.getByLabel(/Código OTP de 6 dígitos/i);
    await recOtpInput.waitFor({ state: "visible" });
    const resetMail = await readLatestSecurityPayload(
      prisma,
      "ana.estudiante@uamv.edu.ni",
      decryptSecurityMail,
      "SECURITY:RESET:",
    );
    await recOtpInput.fill(String(resetMail.payload.code));
    await tabRecovery.getByRole("button", { name: /Verificar código/i }).click();

    await tabRecovery.getByLabel("Nueva contraseña", { exact: true }).fill("AnaRenovada2026!");
    await tabRecovery.getByLabel("Confirmar nueva contraseña", { exact: true }).fill("AnaRenovada2026!");
    await tabRecovery.getByRole("button", { name: /Guardar nueva contraseña/i }).click();
    await tabRecovery.getByText(/Tu contraseña ha sido actualizada/i).waitFor({ state: "visible" });
    await tabRecovery.screenshot({
      path: path.join(OUTPUT_DIR, "m02b-recovery-done-1440.png"),
      fullPage: true,
    });
    await tabRecovery.close();

    // Confirmar que tabA fue revocada por authVersion++ al recargar
    await tabA.reload({ waitUntil: "networkidle" });
    await tabA.waitForURL("**/login?reason=revoked");
    await tabA.getByText(/Tu sesión fue revocada/i).waitFor({ state: "visible" });

    // Volver a iniciar sesión con la contraseña nueva en tabA para pruebas D02 con empresa
    await tabA.getByLabel("Correo electrónico", { exact: true }).fill("ana.estudiante@uamv.edu.ni");
    await tabA.getByLabel("Contraseña", { exact: true }).fill("AnaRenovada2026!");
    await tabA.getByRole("button", { name: "Iniciar sesión" }).click();
    await tabA.waitForURL("**/student-dashboard");

    // 6. AUTH-08 -> AUTH-09 Registro empresa -> Aprobación admin real -> mustChangePassword -> AUTH-10 -> D02
    const tabCompany = await context.newPage();
    await tabCompany.goto(`${WEB_BASE_URL}/company-terms`, { waitUntil: "networkidle" });
    await tabCompany.getByRole("checkbox").check();
    await tabCompany.getByRole("button", { name: /Continuar al registro de empresa/i }).click();
    await tabCompany.waitForURL("**/company-register?termsAccepted=true");

    await tabCompany.getByLabel(/Nombre de la empresa/i).fill("Tech Nicaragua UAM");
    await tabCompany.getByLabel(/NIF \/ RUC/i).fill("ABC1234567-X");
    await tabCompany
      .getByLabel(/Descripción de la empresa/i)
      .fill("Empresa de tecnología dedicada a software educativo y servicios en la nube.");
    const sector = tabCompany.getByRole("combobox", { name: "Sector económico" });
    await sector.getByRole("option", { name: "Transporte y almacenamiento" }).waitFor({ state: "attached" });
    await sector.selectOption("Transporte y almacenamiento");
    await tabCompany.getByRole("button", { name: /Continuar a contacto y sede/i }).click();

    await tabCompany.getByLabel(/Nombre del contacto responsable/i).fill("Lucía Ramírez");
    await tabCompany.getByLabel(/Correo corporativo/i).fill("talento@techni.com");
    await tabCompany.getByLabel(/Teléfono personal del reclutador/i).fill("88776655");
    await tabCompany.getByLabel("Nivel académico").selectOption("MASTERS");
    await tabCompany.getByLabel("Cargo del reclutador").fill("  Gerente   de Recursos Humanos  ");
    await tabCompany.getByLabel("Teléfono corporativo").fill("+505 22550000");
    await tabCompany.getByLabel("Extensión").fill("0042");
    await tabCompany.getByLabel(/Dirección exacta de oficina/i).fill("Km 6 Carretera a Masaya");
    await tabCompany.getByLabel(/Acepto el Aviso de Privacidad/i).check();
    await tabCompany.getByRole("button", { name: /Enviar solicitud de empresa/i }).click();

    await tabCompany.getByText(/Estado: Pendiente de aprobación/i).waitFor({ state: "visible" });
    await tabCompany.screenshot({
      path: path.join(OUTPUT_DIR, "m02b-auth09-pending-1440.png"),
      fullPage: true,
    });

    // Aprobar empresa vía endpoint real administrativo para generar contraseña temporal
    const companyProfile = await prisma.companyProfile.findFirst({
      where: { nif: "ABC1234567-X" },
      include: { user: true },
    });
    assert(companyProfile, "La empresa registrada debe existir en PostgreSQL.");
    assert(companyProfile.sector === "Transporte y almacenamiento", "El alta debe conservar el sector seleccionado.");
    assert(companyProfile.phone === "+505 88776655", "Debe conservar el teléfono personal.");
    assert(companyProfile.recruiterJobTitle === "Gerente de Recursos Humanos", "Debe conservar el cargo normalizado.");
    assert(companyProfile.recruiterAcademicLevel === "MASTERS", "Debe conservar el nivel académico.");
    assert(companyProfile.corporatePhone === "+505 22550000", "Debe conservar el teléfono corporativo.");
    assert(companyProfile.phoneExtension === "0042", "Debe conservar la extensión con ceros.");
    const approveRes = await fetch(
      `${API_BASE_URL}/admin/companies/${companyProfile.id}/approve`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({}),
      },
    );
    assert(approveRes.status === 200, `Aprobación admin falló (${approveRes.status}).`);
    const companyTempMail = await readLatestSecurityPayload(
      prisma,
      "talento@techni.com",
      decryptSecurityMail,
      "EV_CO_01:",
      "COMPANY_APPROVAL",
    );
    const temporaryPassword = String(companyTempMail.payload.tempPassword);
    assert(temporaryPassword.length >= 8, "Debe emitirse contraseña temporal al aprobar empresa.");

    // Login con contraseña temporal -> bloqueo mustChangePassword -> /force-password-change
    await tabCompany.goto(`${WEB_BASE_URL}/company-login`, { waitUntil: "networkidle" });
    await tabCompany.getByLabel("Correo electrónico", { exact: true }).fill("talento@techni.com");
    await tabCompany.getByLabel("Contraseña", { exact: true }).fill(temporaryPassword);
    await tabCompany.getByRole("button", { name: "Iniciar sesión" }).click();

    await tabCompany
      .getByRole("link", { name: /Actualizar contraseña temporal/i })
      .click();
    await tabCompany.waitForURL("**/force-password-change");

    // AUTH-06: validar recuperación segura en recarga fría de /force-password-change
    await tabCompany.reload({ waitUntil: "networkidle" });
    await tabCompany
      .getByText(/No hay un cambio de contraseña temporal activo/i)
      .waitFor({ state: "visible" });

    // Volver a iniciar sesión con contraseña temporal y actualizarla
    await tabCompany.getByRole("link", { name: /Acceso para empresas/i }).click();
    await tabCompany.waitForURL("**/company-login");
    await tabCompany.getByLabel("Correo electrónico", { exact: true }).fill("talento@techni.com");
    await tabCompany.getByLabel("Contraseña", { exact: true }).fill(temporaryPassword);
    await tabCompany.getByRole("button", { name: "Iniciar sesión" }).click();
    await tabCompany
      .getByRole("link", { name: /Actualizar contraseña temporal/i })
      .click();
    await tabCompany.waitForURL("**/force-password-change");

    await tabCompany.getByLabel("Nueva contraseña definitiva", { exact: true }).fill("TechNiSegura2026!");
    await tabCompany.getByLabel("Confirmar nueva contraseña", { exact: true }).fill("TechNiSegura2026!");
    await tabCompany.getByRole("button", { name: /Actualizar contraseña definitiva/i }).click();
    await tabCompany.getByRole("button", { name: /Confirmar y actualizar/i }).click();
    await tabCompany.getByText(/Actualización completada con éxito/i).waitFor({ state: "visible" });

    // Iniciar sesión con contraseña definitiva y completar AUTH-10 (/company-welcome -> /company-onboarding)
    await tabCompany.getByRole("link", { name: /Iniciar sesión con mi nueva contraseña/i }).click();
    await tabCompany.waitForURL("**/company-login");
    await tabCompany.getByLabel("Correo electrónico", { exact: true }).fill("talento@techni.com");
    await tabCompany.getByLabel("Contraseña", { exact: true }).fill("TechNiSegura2026!");
    await tabCompany.getByRole("button", { name: "Iniciar sesión" }).click();
    await tabCompany.waitForURL("**/company-dashboard");

    await tabCompany.goto(`${WEB_BASE_URL}/company-welcome`, { waitUntil: "networkidle" });
    await tabCompany.getByRole("link", { name: /Completar perfil empresarial/i }).click();
    await tabCompany.waitForURL("**/company-onboarding");
    await tabCompany
      .getByLabel(/Presentación de la empresa/i)
      .fill("Empresa nicaragüense enfocada en ingeniería de software y desarrollo de talento joven.");
    await tabCompany.screenshot({
      path: path.join(OUTPUT_DIR, "m02b-auth10-onboarding-1440.png"),
      fullPage: true,
    });
    await tabCompany.getByRole("button", { name: /Guardar y continuar al panel/i }).click();
    await tabCompany.waitForURL("**/company-dashboard");


    // T15: edición parcial, cancelación, validación real y conflicto entre sesiones.
    await tabCompany.goto(`${WEB_BASE_URL}/company-profile`);
    const legalName = tabCompany.getByLabel("Razón social", { exact: true });
    await legalName.waitFor();
    assert(await legalName.getAttribute("readonly") !== null, "La razón social debe ser de solo lectura.");
    const site = tabCompany.getByLabel("Sitio web (opcional)", { exact: true });
    const edit = tabCompany.getByRole("button", { name: "Editar perfil", exact: true });
    const save = tabCompany.getByRole("button", { name: "Guardar cambios del perfil" });
    const snapshot = await prisma.companyProfile.findUniqueOrThrow({ where: { id: companyProfile.id } });
    await edit.press("Enter");
    await tabCompany.waitForFunction(() => document.activeElement?.id === "company-phone");
    await site.fill("https://cancelado.invalid");
    await tabCompany.getByRole("button", { name: "Cancelar cambios" }).press("Enter");
    assert(await site.inputValue() === "", "Cancelar debe restaurar el valor original.");
    assert((await prisma.companyProfile.findUniqueOrThrow({ where: { id: companyProfile.id } })).profileRevision === snapshot.profileRevision,
      "Cancelar no genera una actualización.");
    await edit.click();
    await site.fill("javascript:alert(1)");
    await save.click();
    await tabCompany.getByText(/Sitio web: Ingresa una URL completa/).waitFor();

    const secondLogin = await context.request.post(`${API_BASE_URL}/auth/login`, { data: {
      email: "talento@techni.com", password: "TechNiSegura2026!",
    } });
    assert(secondLogin.ok(), "La segunda sesión empresarial debe estar habilitada.");
    const secondToken = (await secondLogin.json()).data.token;
    const competing = await context.request.patch(`${API_BASE_URL}/company/profile`, {
      data: { location: "León" },
      headers: { Authorization: `Bearer ${secondToken}`, "X-Company-Profile-Revision": String(snapshot.profileRevision) },
    });
    assert(competing.ok(), "La segunda sesión debe poder guardar una revisión vigente.");
    await site.fill("https://borrador.invalid");
    await save.click();
    await tabCompany.getByText(/El perfil cambió en otra sesión/).waitFor();
    assert(await site.inputValue() === "https://borrador.invalid" && await save.isDisabled(),
      "El conflicto debe conservar el borrador y deshabilitar el guardado.");
    await tabCompany.getByRole("button", { name: "Recargar perfil vigente" }).click();
    await tabCompany.getByRole("button", { name: "Editar perfil", exact: true }).waitFor();
    assert(await tabCompany.getByLabel("Departamento", { exact: true }).inputValue() === "León", "Recargar debe mostrar la versión vigente.");
    await edit.click();
    await site.fill("https://empresa-t15.invalid");
    await tabCompany.getByLabel("Sector", { exact: true }).selectOption("Administración pública");
    for (const viewport of VIEWPORTS) {
      await tabCompany.setViewportSize(viewport);
      assert(await tabCompany.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `Perfil T15 desbordado a ${viewport.width} px.`);
    }
    await save.click();
    await tabCompany.getByText("Perfil empresarial actualizado correctamente.").waitFor();
    const confirmed = await prisma.companyProfile.findUniqueOrThrow({ where: { id: companyProfile.id } });
    assert(confirmed.website === "https://empresa-t15.invalid" && confirmed.sector === "Administración pública" &&
      confirmed.companyName === snapshot.companyName && confirmed.profileRevision === snapshot.profileRevision + 2,
      "El guardado debe aplicar únicamente los cambios ordinarios vigentes.");
    console.log("[T15] Perfil aprobado en Chromium: teclado, cancelación, validación, concurrencia, guardado y cinco anchos.");
    await tabCompany.goto(`${WEB_BASE_URL}/company-dashboard`);

    // Verificar aislamiento D02 final entre tabA (participante) y tabCompany (empresa)
    await tabCompany.reload({ waitUntil: "networkidle" });
    await tabCompany.waitForURL("**/company-dashboard");
    await tabA.reload({ waitUntil: "networkidle" });
    await tabA.waitForURL("**/student-dashboard");
    await tabA.getByText("Ana Lucía Vargas").first().waitFor({ state: "visible" });

    assert(
      serverErrors.length === 0,
      `Errores 5xx detectados: ${serverErrors.join(" | ")}`,
    );
    assert(
      pageErrors.length === 0,
      `Errores no controlados en navegador: ${pageErrors.join(" | ")}`,
    );

    console.log(
      "[M02-B E2E] Todos los flujos reales PUB-01, AUTH-04..10, recuperación OTP, cambio obligatorio y aislamiento D02 pasaron correctamente.",
    );
  } finally {
    if (browser) {
      await browser.close().catch(() => {});
    }
    killChildTree(nextProc);
    killChildTree(backendProc);
    if (prisma) {
      await prisma.$disconnect().catch(() => {});
    }
    if (backendDb) {
      await backendDb.$disconnect().catch(() => {});
    }
    try {
      await adminClient.query(`DROP DATABASE IF EXISTS "${dbName}" WITH (FORCE)`);
    } catch {
      // Ignora si no llegó a crearse
    }
    await adminClient.end().catch(() => {});
    fs.rmSync(tmpRosterDir, { recursive: true, force: true });
  }
}

main().catch((error) => {
  console.error("[M02-B E2E] ERROR:", error);
  process.exit(1);
});
