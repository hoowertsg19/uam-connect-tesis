import { createRequire } from "node:module";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { chromium } from "playwright-core";

const APP_WEB_DIR = process.cwd();
const BACKEND_DIR = path.resolve(APP_WEB_DIR, "..", "backend_api");
const OUTPUT_DIR = path.resolve(APP_WEB_DIR, "output", "playwright", "t19");

const BACKEND_PORT = 5062;
const FRONTEND_PORT = 3006;
const API_BASE_URL = `http://127.0.0.1:${BACKEND_PORT}/api`;
const WEB_BASE_URL = `http://127.0.0.1:${FRONTEND_PORT}`;
const TEST_JWT_SECRET = "uam-t19-isolated-e2e-jwt-secret-key-2026";
const TEST_OTP_SECRET = "uam-t19-isolated-e2e-otp-secret-key-2026";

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

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function findBrowserExecutable() {
  for (const candidate of BROWSER_CANDIDATES) {
    if (fs.existsSync(candidate)) return candidate;
  }
  throw new Error(`No se encontró Chrome o Edge: ${BROWSER_CANDIDATES.join(", ")}`);
}

function resolveDisposableAdminDbUrl() {
  const raw = process.env.DATABASE_URL;
  assert(raw, "Define DATABASE_URL apuntando al clúster PostgreSQL 18 desechable.");
  const parsed = new URL(raw);
  assert(
    parsed.hostname === "127.0.0.1" || parsed.hostname === "localhost",
    `Host inesperado: ${parsed.hostname}`,
  );
  assert(
    parsed.port && parsed.port !== "5432",
    `Prohibido usar el puerto 5432 de la base habitual (recibido ${parsed.port || "default"}).`,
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

async function waitForHttpReady(url, label, timeoutMs = 45_000) {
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
  throw new Error(`${label} no estuvo disponible en ${url} (${lastDetail}).`);
}

function killChildTree(child) {
  if (!child || child.killed) return;
  try {
    if (process.platform === "win32" && child.pid) {
      spawnSync("taskkill", ["/PID", String(child.pid), "/T", "/F"], { stdio: "ignore" });
    } else {
      child.kill("SIGTERM");
    }
  } catch {
    // ya cerrado
  }
}

async function assertResponsiveWidths(page, routePath) {
  await page.goto(`${WEB_BASE_URL}${routePath}`, { waitUntil: "networkidle" });
  for (const vp of VIEWPORTS) {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await page.waitForTimeout(80);
    const dims = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
    }));
    assert(
      dims.scrollWidth <= dims.innerWidth,
      `Desbordamiento horizontal en ${routePath} a ${vp.width}px: ${dims.scrollWidth} > ${dims.innerWidth}`,
    );
  }
  await page.setViewportSize({ width: 1440, height: 900 });
}

async function readLatestCode(prisma, email, decryptSecurityMail, eventKeyPrefix) {
  const user = await prisma.user.findUnique({ where: { email } });
  assert(user, `Usuario no encontrado: ${email}`);
  const notification = await prisma.notification.findFirst({
    where: {
      userId: user.id,
      type: "SECURITY",
      channel: "EMAIL",
      ...(eventKeyPrefix ? { eventKey: { startsWith: eventKeyPrefix } } : {}),
    },
    orderBy: { createdAt: "desc" },
  });
  assert(notification?.metadata?.securityPayload, `Falta securityPayload para ${email}`);
  return { user, code: String(decryptSecurityMail(notification.metadata.securityPayload).code) };
}

async function main() {
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });
  const baseDbUrl = resolveDisposableAdminDbUrl();
  const dbName = `uam_test_t19web_${crypto.randomBytes(5).toString("hex")}`;
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "uam-t19-web-"));
  const tmpRosterDir = path.join(tmpDir, "roster");
  const missingDotenv = path.join(tmpDir, "nonexistent.env");
  fs.mkdirSync(tmpRosterDir, { recursive: true });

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

    const isolatedDbEnv = {
      DATABASE_URL: testDbUrl.toString(),
      DOTENV_CONFIG_PATH: missingDotenv,
      DOTENV_CONFIG_QUIET: "true",
    };

    runCommandSync("npx", ["prisma", "migrate", "deploy"], BACKEND_DIR, isolatedDbEnv);

    process.env.DATABASE_URL = testDbUrl.toString();
    process.env.JWT_SECRET = TEST_JWT_SECRET;
    process.env.OTP_SECRET = TEST_OTP_SECRET;
    process.env.INSTITUTIONAL_ROSTER_DIR = tmpRosterDir;
    process.env.NODE_ENV = "test";
    process.env.DOTENV_CONFIG_PATH = missingDotenv;
    process.env.DOTENV_CONFIG_QUIET = "true";

    const adapter = new PrismaPg({ connectionString: testDbUrl.toString() });
    prisma = new PrismaClient({ adapter });

    const admin = await prisma.user.create({
      data: {
        email: "admin.t19@example.invalid",
        passwordHash: "fixture",
        role: "ADMIN",
        approvalStatus: "APPROVED",
        verifiedAt: new Date(),
        emailVerifiedAt: new Date(),
      },
    });

    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet("Padron");
    sheet.addRow([
      "cif", "academicStatus", "firstName", "lastName", "email",
      "major", "active", "graduationYear", "gender", "faculty",
    ]);
    sheet.addRow([
      "00123456", "STUDENT", "Ana Lucía", "Pérez", "ana.t19+uam@uamv.edu.ni",
      "Ingeniería en Sistemas de Información", true, 2027, "Femenino", "Ingeniería",
    ]);
    sheet.addRow([
      "00234567", "ALUMNI", "Carlos Eduardo", "Méndez", "carlos.t19@uamv.edu.ni",
      "Ingeniería Industrial", true, 2023, "Masculino", "Ingeniería",
    ]);
    const buffer = Buffer.from(await workbook.xlsx.writeBuffer());
    const rosterSource = requireFromBackend("./src/services/institutionalRosterSource");
    backendDb = requireFromBackend("./src/config/prisma");
    const { decryptSecurityMail } = requireFromBackend("./src/services/securityChallengeService");
    await rosterSource.activateRoster({ buffer, actorUserId: admin.id });

    const backendEnv = {
      ...process.env,
      ...requireFromBackend("./scripts/test-privacy-env.cjs"),
      PORT: String(BACKEND_PORT),
      DATABASE_URL: testDbUrl.toString(),
      DOTENV_CONFIG_PATH: missingDotenv,
      DOTENV_CONFIG_QUIET: "true",
      JWT_SECRET: TEST_JWT_SECRET,
      OTP_SECRET: TEST_OTP_SECRET,
      INSTITUTIONAL_ROSTER_DIR: tmpRosterDir,
      CORS_ORIGIN: `${WEB_BASE_URL},http://localhost:${FRONTEND_PORT}`,
      FRONTEND_URL: WEB_BASE_URL,
      PARTICIPANT_CIF_LOGIN: "true",
      AUTH_RATE_LIMIT_MAX: "10000",
      MAIL_MODE: "disabled",
      NODE_ENV: "test",
    };

    backendProc = spawn("node", ["src/index.js"], {
      cwd: BACKEND_DIR,
      env: backendEnv,
      stdio: ["ignore", "pipe", "pipe"],
    });
    await waitForHttpReady(`${API_BASE_URL}/health`, "backend_api T19");

    runCommandSync("npx", ["next", "build"], APP_WEB_DIR, {
      NEXT_PUBLIC_API_URL: API_BASE_URL,
      NEXT_PUBLIC_PARTICIPANT_CIF_LOGIN: "true",
    });

    nextProc = spawn(
      "npx",
      ["next", "start", "-H", "127.0.0.1", "-p", String(FRONTEND_PORT)],
      {
        cwd: APP_WEB_DIR,
        env: {
          ...process.env,
          NEXT_PUBLIC_API_URL: API_BASE_URL,
          NEXT_PUBLIC_PARTICIPANT_CIF_LOGIN: "true",
        },
        shell: true,
        stdio: ["ignore", "pipe", "pipe"],
      },
    );
    await waitForHttpReady(`${WEB_BASE_URL}/register`, "Next.js T19");

    browser = await chromium.launch({
      executablePath: findBrowserExecutable(),
      headless: true,
      args: ["--no-sandbox", "--disable-gpu"],
    });
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const pageErrors = [];
    const serverErrors = [];
    context.on("page", (p) => {
      p.on("pageerror", (err) => pageErrors.push(String(err)));
      p.on("response", (res) => {
        if (res.status() >= 500) serverErrors.push(`${res.status()} ${res.url()}`);
      });
    });

    // 1. Verificar responsividad en los 5 anchos solicitados (320..1440 px)
    const layoutPage = await context.newPage();
    for (const route of ["/register", "/verify-email", "/login", "/forgot-password"]) {
      await assertResponsiveWidths(layoutPage, route);
    }
    await layoutPage.close();

    // 2. Registro STUDENT exige @uamv.edu.ni exacto y rechaza externos / parecidos / apropiación CIF
    const stuPage = await context.newPage();
    await stuPage.goto(`${WEB_BASE_URL}/register`, { waitUntil: "networkidle" });
    await stuPage.getByLabel(/Número de CIF institucional/i).fill("00123456");
    await stuPage.getByRole("button", { name: /Validar CIF y continuar/i }).click();

    const emailField = stuPage.getByLabel("Correo institucional", { exact: true });
    await emailField.waitFor({ state: "visible" });

    await stuPage.getByLabel("Contraseña", { exact: true }).fill("Estudiante2026!");
    await stuPage.getByLabel("Confirmar contraseña", { exact: true }).fill("Estudiante2026!");
    await stuPage.getByLabel(/Acepto el Aviso de Privacidad/i).check();

    // Dominios externos y falsos parecidos rechazados en UI
    for (const rejected of [
      "usuario@gmail.com",
      "usuario@outlook.com",
      "usuario@empresa.com",
      "usuario@uamv.edu.ni.ejemplo.com",
      "usuario@sub.uamv.edu.ni",
    ]) {
      await emailField.fill(rejected);
      await stuPage.getByRole("button", { name: /Crear cuenta y enviar OTP/i }).click();
      await stuPage
        .getByRole("alert")
        .getByText(/Debes utilizar tu correo institucional @uamv\.edu\.ni/i)
        .waitFor({ state: "visible" });
    }

    // Intento de apropiación del CIF con correo institucional ajeno rechazado por backend (400 INSTITUTIONAL_EMAIL_MISMATCH)
    await emailField.fill("intruso@uamv.edu.ni");
    await stuPage.getByRole("button", { name: /Crear cuenta y enviar OTP/i }).click();
    await stuPage
      .getByRole("alert")
      .getByText(/correo no coincide/i)
      .waitFor({ state: "visible" });

    // Registro legítimo con @uamv.edu.ni + alias + y mayúsculas/espacios
    await emailField.fill("  Ana.T19+uam@UAMV.EDU.NI ");
    await stuPage.getByRole("button", { name: /Crear cuenta y enviar OTP/i }).click();
    const otpInput = stuPage.getByLabel(/Código de verificación/i);
    await otpInput.waitFor({ state: "visible" });

    const { user: stuUser, code: stuOtp } = await readLatestCode(
      prisma,
      "ana.t19+uam@uamv.edu.ni",
      decryptSecurityMail,
      "SECURITY:EMAIL:",
    );
    await otpInput.fill(stuOtp);
    await stuPage.getByRole("button", { name: /Confirmar correo y continuar/i }).click();
    await stuPage.getByLabel("Nombres", { exact: true }).waitFor({ state: "visible" });
    await stuPage.getByRole("button", { name: /Confirmar datos y finalizar/i }).click();
    await stuPage.getByText(/Cuenta verificada y aprobada/i).waitFor({ state: "visible" });

    // 3. Login por CIF (con ceros iniciales)
    await stuPage.goto(`${WEB_BASE_URL}/login`, { waitUntil: "networkidle" });
    await stuPage.getByLabel("CIF", { exact: true }).fill("00123456");
    await stuPage.getByLabel("Contraseña", { exact: true }).fill("Estudiante2026!");
    await stuPage.getByRole("button", { name: "Iniciar sesión" }).click();
    await stuPage.waitForURL("**/student-dashboard");
    const sessionBeforeReset = await stuPage.evaluate(() =>
      JSON.parse(sessionStorage.getItem("uam.session.v2")).jwt,
    );
    assert(sessionBeforeReset, "Debe existir sesión JWT tras login por CIF.");

    // 4. Recuperación de contraseña con correo institucional normalizado y revocación de sesión previa
    const recPage = await context.newPage();
    await recPage.goto(`${WEB_BASE_URL}/forgot-password`, { waitUntil: "networkidle" });
    await recPage.getByLabel(/Correo electrónico registrado/i).fill("ANA.T19+UAM@uamv.edu.ni");
    await recPage.getByRole("button", { name: /Enviar código OTP/i }).click();
    await recPage.getByLabel(/Código OTP de 6 dígitos/i).waitFor({ state: "visible" });

    const { code: resetCode } = await readLatestCode(
      prisma,
      "ana.t19+uam@uamv.edu.ni",
      decryptSecurityMail,
      "SECURITY:RESET:",
    );
    await recPage.getByLabel(/Código OTP de 6 dígitos/i).fill(resetCode);
    await recPage.getByRole("button", { name: /Verificar código/i }).click();
    await recPage.getByLabel("Nueva contraseña", { exact: true }).fill("NuevaClaveT19!2026");
    await recPage.getByLabel("Confirmar nueva contraseña", { exact: true }).fill("NuevaClaveT19!2026");
    await recPage.getByRole("button", { name: /Guardar nueva contraseña/i }).click();
    await recPage.getByText(/Tu contraseña ha sido actualizada/i).waitFor({ state: "visible" });

    // Verificar que el token anterior quedó revocado
    const revokedCheck = await context.request.get(`${API_BASE_URL}/auth/me`, {
      headers: { Authorization: `Bearer ${sessionBeforeReset}` },
    });
    assert(revokedCheck.status() === 401, `La sesión previa debió revocarse (recibido ${revokedCheck.status()}).`);

    // Login por correo con la nueva clave
    await recPage.goto(`${WEB_BASE_URL}/login`, { waitUntil: "networkidle" });
    await recPage.getByRole("button", { name: /Usar correo electrónico/i }).click();
    await recPage.getByLabel("Correo electrónico", { exact: true }).fill("ana.t19+uam@uamv.edu.ni");
    await recPage.getByLabel("Contraseña", { exact: true }).fill("NuevaClaveT19!2026");
    await recPage.getByRole("button", { name: "Iniciar sesión" }).click();
    await recPage.waitForURL("**/student-dashboard");

    // 5. Registro ALUMNI rechaza Outlook y exige @uamv.edu.ni en estado PENDING
    const alumniPage = await context.newPage();
    await alumniPage.goto(`${WEB_BASE_URL}/register`, { waitUntil: "networkidle" });
    await alumniPage.getByLabel(/Número de CIF institucional/i).fill("00234567");
    await alumniPage.getByRole("button", { name: /Validar CIF y continuar/i }).click();
    const alumniEmailField = alumniPage.getByLabel("Correo institucional", { exact: true });
    await alumniEmailField.fill("carlos.t19@outlook.com");
    await alumniPage.getByLabel("Contraseña", { exact: true }).fill("EgresadoT19!2026");
    await alumniPage.getByLabel("Confirmar contraseña", { exact: true }).fill("EgresadoT19!2026");
    await alumniPage.getByLabel(/Acepto el Aviso de Privacidad/i).check();
    await alumniPage.getByRole("button", { name: /Crear cuenta y enviar OTP/i }).click();
    await alumniPage
      .getByRole("alert")
      .getByText(/Debes utilizar tu correo institucional @uamv\.edu\.ni/i)
      .waitFor({ state: "visible" });

    await alumniEmailField.fill("carlos.t19@uamv.edu.ni");
    await alumniPage.getByRole("button", { name: /Crear cuenta y enviar OTP/i }).click();
    await alumniPage.getByLabel(/Código de verificación/i).waitFor({ state: "visible" });

    const { code: alumniCode } = await readLatestCode(
      prisma,
      "carlos.t19@uamv.edu.ni",
      decryptSecurityMail,
      "SECURITY:EMAIL:",
    );
    await alumniPage.getByLabel(/Código de verificación/i).fill(alumniCode);
    await alumniPage.getByRole("button", { name: /Confirmar correo y continuar/i }).click();
    await alumniPage.getByLabel("Nombres", { exact: true }).waitFor({ state: "visible" });
    await alumniPage.getByRole("button", { name: /Confirmar datos y finalizar/i }).click();
    await alumniPage.getByText(/pendiente de aprobación institucional/i).waitFor({ state: "visible" });

    assert(stuUser.email === "ana.t19+uam@uamv.edu.ni");
    assert(serverErrors.length === 0, `Errores 5xx: ${serverErrors.join(" | ")}`);
    assert(pageErrors.length === 0, `Errores de página: ${pageErrors.join(" | ")}`);
    console.log("[T19 WEB E2E] Chromium aprobado: 5 anchos, bloqueo dominios externos/parecidos, @uamv.edu.ni STUDENT/ALUMNI, bloqueo CIF ajeno, login CIF/correo y recuperación.");
  } finally {
    if (browser) await browser.close().catch(() => {});
    killChildTree(nextProc);
    killChildTree(backendProc);
    if (prisma) await prisma.$disconnect().catch(() => {});
    if (backendDb) await backendDb.$disconnect().catch(() => {});
    try {
      await adminClient.query(`DROP DATABASE IF EXISTS "${dbName}" WITH (FORCE)`);
    } catch {
      // ignorar si no se creó
    }
    await adminClient.end().catch(() => {});
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

main().catch((error) => {
  console.error("[T19 WEB E2E] ERROR:", error);
  process.exit(1);
});
