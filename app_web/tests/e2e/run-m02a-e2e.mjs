import { createRequire } from "node:module";
import crypto from "node:crypto";
import fs from "node:fs";
import { pathToFileURL } from "node:url";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { chromium } from "playwright-core";

const APP_WEB_DIR = process.cwd();
const BACKEND_DIR = path.resolve(APP_WEB_DIR, "..", "backend_api");
const OUTPUT_DIR = path.resolve(APP_WEB_DIR, "output", "playwright");

const BACKEND_PORT = 5059;
const FRONTEND_PORT = Number(process.env.UAM_E2E_FRONTEND_PORT ?? 3000);
const API_BASE_URL = `http://127.0.0.1:${BACKEND_PORT}/api`;
const WEB_BASE_URL = `http://127.0.0.1:${FRONTEND_PORT}`;
const TEST_JWT_SECRET = "uam-m02a-isolated-e2e-jwt-secret-key";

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
const bcrypt = requireFromBackend("bcryptjs");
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
  assert(raw, "No se encontró DATABASE_URL local en el entorno para derivar el test DB.");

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
      `Falló "${command} ${args.join(" ")}" (exit ${result.status}):\n${result.stdout ?? ""}\n${result.stderr ?? ""}`,
    );
  }
  return result.stdout;
}

async function waitForHttpReady(url, label, timeoutMs = 30_000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok || res.status === 307 || res.status === 308 || res.status === 200) {
        return;
      }
    } catch {
      // Todavía inicializando
    }
    await new Promise((resolve) => setTimeout(resolve, 350));
  }
  throw new Error(`${label} no estuvo disponible dentro de ${timeoutMs} ms en ${url}.`);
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

async function seedSyntheticTestUsers(prisma) {
  const passwordHash = await bcrypt.hash("PassTest123!", 10);
  const now = new Date();

  const studentApproved = await prisma.user.create({
    data: {
      email: "m02a.student@uamv.edu.ni",
      passwordHash,
      role: "STUDENT",
      approvalStatus: "APPROVED",
      verifiedAt: now,
      emailVerifiedAt: now,
      mustChangePassword: false,
      studentProfile: {
        create: {
          cif: "20269901",
          firstName: "Sofía",
          lastName: "Mendoza",
          major: "Ingeniería en Sistemas",
          graduationYear: 2027,
          skills: ["TypeScript", "React"],
          registrationReviewedAt: now,
        },
      },
    },
  });

  await prisma.user.create({
    data: {
      email: "m02a.disabled@uamv.edu.ni",
      passwordHash,
      role: "STUDENT",
      approvalStatus: "REJECTED",
      verifiedAt: null,
      emailVerifiedAt: now,
      mustChangePassword: false,
      studentProfile: {
        create: {
          cif: "20269902",
          firstName: "Lucas",
          lastName: "Inhabilitado",
          major: "Ingeniería Industrial",
          graduationYear: 2026,
          skills: ["Logística"],
          registrationReviewedAt: now,
        },
      },
    },
  });

  const companyApproved = await prisma.user.create({
    data: {
      email: "m02a.company@empresa.ni",
      passwordHash,
      role: "COMPANY",
      approvalStatus: "APPROVED",
      verifiedAt: now,
      emailVerifiedAt: now,
      mustChangePassword: false,
      companyProfile: {
        create: {
          companyName: "Innovación Tecnológica UAM Test",
          contactName: "Camila Navarro",
          nif: "J0310000990001",
          sector: "Tecnología",
          phone: "22780000",
          location: "Managua",
          officeAddress: "Carretera a Masaya Km 5",
          approvalStatus: "APPROVED",
          jobs: {
            create: {
              title: "Desarrollador Frontend Junior",
              description: "Vacante sintética de verificación M02-A.",
              requirements: "React, TypeScript y trabajo colaborativo.",
              location: "Managua",
              modality: "HYBRID",
              opportunityType: "VACANCY",
              targetCareers: ["Ingeniería en Sistemas"],
              status: "OPEN",
            },
          },
        },
      },
    },
  });

  await prisma.user.create({
    data: {
      email: "m02a.pending@empresa.ni",
      passwordHash,
      role: "COMPANY",
      approvalStatus: "PENDING",
      emailVerifiedAt: now,
      mustChangePassword: false,
      companyProfile: {
        create: {
          companyName: "Empresa Pendiente Test",
          contactName: "Pedro Solís",
          nif: "J0310000990002",
          sector: "Finanzas",
          phone: "22780001",
          location: "Managua",
          approvalStatus: "PENDING",
        },
      },
    },
  });

  await prisma.user.create({
    data: {
      email: "m02a.rejected@empresa.ni",
      passwordHash,
      role: "COMPANY",
      approvalStatus: "REJECTED",
      emailVerifiedAt: now,
      mustChangePassword: false,
      companyProfile: {
        create: {
          companyName: "Empresa Rechazada Test",
          contactName: "Marta León",
          nif: "J0310000990003",
          sector: "Comercio",
          phone: "22780002",
          location: "Managua",
          approvalStatus: "REJECTED",
        },
      },
    },
  });

  await prisma.user.create({
    data: {
      email: "m02a.temp@empresa.ni",
      passwordHash,
      role: "COMPANY",
      approvalStatus: "APPROVED",
      verifiedAt: now,
      emailVerifiedAt: now,
      mustChangePassword: true,
      companyProfile: {
        create: {
          companyName: "Empresa Clave Temporal Test",
          contactName: "Andrés Vega",
          nif: "J0310000990004",
          sector: "Servicios",
          phone: "22780003",
          location: "Managua",
          approvalStatus: "APPROVED",
        },
      },
    },
  });

  return { studentApproved, companyApproved };
}

async function verifyResponsiveAndKeyboard(context, pathRoute, prefix, hasEmailError) {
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
    await page.waitForTimeout(120);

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

      const formBox = document.querySelector("form")?.getBoundingClientRect();
      const asideBox = document.querySelector("aside")?.getBoundingClientRect();
      const overlaps = Boolean(
        formBox &&
          asideBox &&
          !(
            formBox.right <= asideBox.left + 1 ||
            formBox.left >= asideBox.right - 1 ||
            formBox.bottom <= asideBox.top + 1 ||
            formBox.top >= asideBox.bottom - 1
          ),
      );

      return {
        scrollWidth: doc.scrollWidth,
        innerWidth: window.innerWidth,
        brokenImgs,
        overlaps,
      };
    });

    assert(
      report.scrollWidth <= report.innerWidth,
      `Desbordamiento horizontal en ${pathRoute} (${vp.name}px): ${report.scrollWidth} > ${report.innerWidth}`,
    );
    assert(!report.overlaps, `Solapamiento visual entre aside y formulario en ${pathRoute} (${vp.name}px).`);
    assert(
      report.brokenImgs.length === 0,
      `Imágenes rotas en ${pathRoute} (${vp.name}px): ${report.brokenImgs.join(", ")}`,
    );

    if (["320", "768", "1440"].includes(vp.name)) {
      await page.screenshot({
        path: path.join(OUTPUT_DIR, `${prefix}-${vp.name}.png`),
        fullPage: true,
      });
    }
  }

  // Escala de texto 200% en 320px y 1440px
  for (const vp of [VIEWPORTS[0], VIEWPORTS[4]]) {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await page.evaluate(() => {
      document.documentElement.style.fontSize = "32px";
    });
    await page.waitForTimeout(120);

    const zoomReport = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
    }));

    assert(
      zoomReport.scrollWidth <= zoomReport.innerWidth,
      `Desbordamiento al 200% en ${pathRoute} (${vp.name}px): ${zoomReport.scrollWidth} > ${zoomReport.innerWidth}`,
    );

    if (vp.name === "1440") {
      await page.screenshot({
        path: path.join(OUTPUT_DIR, `${prefix}-1440-zoom200.png`),
        fullPage: true,
      });
    }

    await page.evaluate(() => {
      document.documentElement.style.fontSize = "";
    });
  }

  // Navegación por teclado (Tab + toggle visibilidad contraseña + validación Enter)
  await page.setViewportSize({ width: 1440, height: 900 });
  const emailInput = page.getByLabel("Correo electrónico", { exact: true });
  await emailInput.focus();
  await page.keyboard.press("Tab");
  const focusedName = await page.evaluate(() =>
    document.activeElement?.getAttribute("name"),
  );
  assert(focusedName === "password", `Tab desde correo debía enfocar contraseña, enfocó ${focusedName}`);

  await page.keyboard.press("Tab");
  const togglePressedBefore = await page.evaluate(() =>
    document.activeElement?.getAttribute("aria-pressed"),
  );
  assert(
    togglePressedBefore === "false",
    "Tab desde contraseña debía enfocar el alternador de visibilidad.",
  );
  await page.keyboard.press("Enter");
  const passwordTypeAfterToggle = await page
    .getByLabel("Contraseña", { exact: true })
    .getAttribute("type");
  assert(
    passwordTypeAfterToggle === "text",
    "El alternador por teclado debió revelar la contraseña.",
  );

  // Shift+Tab vuelve al campo contraseña
  await page.keyboard.press("Shift+Tab");
  const backToPassword = await page.evaluate(() =>
    document.activeElement?.getAttribute("name"),
  );
  assert(backToPassword === "password", "Shift+Tab debió regresar al campo contraseña.");

  if (hasEmailError) {
    await page.keyboard.press("Enter");
    await page.waitForTimeout(100);
    const alertVisible = await page.getByText("Ingresa tu correo electrónico.").isVisible();
    assert(alertVisible, `Enter vacío en ${pathRoute} debió mostrar error accesible.`);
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

export async function runM02a(dashboardQA, { dashboardOnly = false, backendPreload, additionalWebOrigin, publicApiUrl = API_BASE_URL, chromiumArgs = [] } = {}) {
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });

  const baseDbUrl = resolveLoopbackBaseDatabaseUrl();
  const dbName = `uam_test_m02a_${crypto.randomBytes(6).toString("hex")}`;

  const adminUrl = new URL(baseDbUrl.toString());
  adminUrl.pathname = "/postgres";

  const testDbUrl = new URL(baseDbUrl.toString());
  testDbUrl.pathname = `/${dbName}`;

  const adminClient = new PgClient({ connectionString: adminUrl.toString() });
  let prisma = null;
  let backendProc = null;
  let nextProc = null;
  let browser = null;

  try {
    await adminClient.connect();
    await adminClient.query(`CREATE DATABASE "${dbName}"`);

    console.log(`[M02-A E2E] Aplicando migraciones en base aislada ${dbName}...`);
    runCommandSync("npx", ["prisma", "migrate", "deploy"], BACKEND_DIR, {
      DATABASE_URL: testDbUrl.toString(),
    });

    const adapter = new PrismaPg({ connectionString: testDbUrl.toString() });
    prisma = new PrismaClient({ adapter });
    const seeded = await seedSyntheticTestUsers(prisma);

    console.log(`[M02-A E2E] Iniciando backend_api aislado en 127.0.0.1:${BACKEND_PORT}...`);
    const backendArgs = backendPreload ? ["--require", backendPreload, "src/index.js"] : ["src/index.js"];
    backendProc = spawn("node", backendArgs, {
      cwd: BACKEND_DIR,
      env: {
        ...process.env,
        PORT: String(BACKEND_PORT),
        DATABASE_URL: testDbUrl.toString(),
        JWT_SECRET: TEST_JWT_SECRET,
        OTP_SECRET: crypto.randomBytes(32).toString("hex"),
        CORS_ORIGIN: [WEB_BASE_URL, `http://localhost:${FRONTEND_PORT}`, additionalWebOrigin].filter(Boolean).join(","),
        AUTH_RATE_LIMIT_MAX: "500",
        NODE_ENV: "test",
      },
      stdio: ["ignore", "pipe", "pipe"],
    });
    backendProc.stdout.resume();
    backendProc.stderr.resume();
    await waitForHttpReady(`${API_BASE_URL}/health`, "backend_api M02-A");

    console.log(`[M02-A E2E] Compilando e iniciando app_web contra ${API_BASE_URL}...`);
    const buildStarted = performance.now();
    runCommandSync("npx", ["next", "build"], APP_WEB_DIR, {
      NEXT_PUBLIC_API_URL: publicApiUrl,
    });

    const buildMs = Math.round(performance.now() - buildStarted);
    const nextStarted = performance.now();
    nextProc = spawn(
      "npx",
      ["next", "start", "-H", "127.0.0.1", "-p", String(FRONTEND_PORT)],
      {
        cwd: APP_WEB_DIR,
        env: {
          ...process.env,
          NEXT_PUBLIC_API_URL: publicApiUrl,
        },
        shell: true,
        stdio: ["ignore", "pipe", "pipe"],
      },
    );
    await waitForHttpReady(`${WEB_BASE_URL}/role-selection`, "Next.js app_web");
    const nextStartupMs = Math.round(performance.now() - nextStarted);

    browser = await chromium.launch({
      executablePath: findBrowserExecutable(),
      headless: true,
      args: ["--no-sandbox", "--disable-gpu", ...chromiumArgs],
    });

    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
    });

    const unhandledServerErrors = [];
    const unexpectedPageErrors = [];
    context.on("page", (p) => {
      p.on("pageerror", (err) => unexpectedPageErrors.push(String(err)));
      p.on("response", (res) => {
        if (res.status() >= 500) {
          unhandledServerErrors.push(`${res.status()} ${res.url()}`);
        }
      });
    });

    const runDashboard = () => dashboardQA?.({ context, prisma, student: seeded.studentApproved, company: seeded.companyApproved, webUrl: WEB_BASE_URL, apiUrl: API_BASE_URL, buildMs, nextStartupMs });
    if (dashboardOnly) { await runDashboard(); return; }

    // 1. Auditoría visual/responsive/teclado AUTH-02 y AUTH-03
    await verifyResponsiveAndKeyboard(context, "/login", "auth02", true);
    await verifyResponsiveAndKeyboard(context, "/company-login", "auth03", true);

    // 2. Pestaña A (Participante) y Pestaña B (Empresa) simultáneas en mismo contexto
    const tabA = await context.newPage();
    const tabB = await context.newPage();

    await tabA.goto(`${WEB_BASE_URL}/login`, { waitUntil: "networkidle" });
    await tabA.getByLabel("Correo electrónico", { exact: true }).fill("m02a.student@uamv.edu.ni");
    await tabA.getByLabel("Contraseña", { exact: true }).fill("PassTest123!");
    await tabA.getByRole("button", { name: "Iniciar sesión" }).click();
    await tabA.waitForURL("**/student-dashboard");
    await tabA.getByText("Sofía Mendoza").first().waitFor({ state: "visible" });
    await tabA.getByText("20269901").waitFor({ state: "visible" });
    await tabA.screenshot({
      path: path.join(OUTPUT_DIR, "provisional-student-1440.png"),
      fullPage: true,
    });

    const storageA = await tabA.evaluate(() => ({
      localLen: window.localStorage.length,
      sessionRaw: window.sessionStorage.getItem("uam.session.v2"),
      windowName: window.name,
    }));
    assert(storageA.localLen === 0, "Tab A no debe almacenar nada en localStorage.");
    assert(storageA.sessionRaw, "Tab A debe almacenar su sesión D02 en sessionStorage.");
    assert(
      storageA.windowName.startsWith("uam.session.v2:"),
      "Tab A debe enlazar window.name sin JWT.",
    );
    const jwtA = JSON.parse(storageA.sessionRaw).jwt;

    await tabB.goto(`${WEB_BASE_URL}/company-login`, { waitUntil: "networkidle" });
    await tabB.getByLabel("Correo electrónico", { exact: true }).fill("m02a.company@empresa.ni");
    await tabB.getByLabel("Contraseña", { exact: true }).fill("PassTest123!");
    await tabB.getByRole("button", { name: "Iniciar sesión" }).click();
    await tabB.waitForURL("**/company-dashboard");
    await tabB
      .getByText("Innovación Tecnológica UAM Test")
      .first()
      .waitFor({ state: "visible" });
    await tabB.screenshot({
      path: path.join(OUTPUT_DIR, "provisional-company-1440.png"),
      fullPage: true,
    });

    const storageB = await tabB.evaluate(() => ({
      localLen: window.localStorage.length,
      sessionRaw: window.sessionStorage.getItem("uam.session.v2"),
    }));
    assert(storageB.localLen === 0, "Tab B no debe almacenar nada en localStorage.");
    const jwtB = JSON.parse(storageB.sessionRaw).jwt;
    assert(jwtA !== jwtB, "Los tokens de Tab A y Tab B deben pertenecer a cuentas distintas.");

    // 3. Recargar ambas pestañas y confirmar persistencia independiente
    await tabA.reload({ waitUntil: "networkidle" });
    await tabB.reload({ waitUntil: "networkidle" });
    await tabA.getByRole("button", { name: "Abrir opciones de sesión" }).click();
    await tabA.getByText("m02a.student@uamv.edu.ni").waitFor({ state: "visible" });
    await tabA.keyboard.press("Escape");
    await tabB.getByText("m02a.company@empresa.ni").waitFor({ state: "visible" });

    // 4. Comprobar rechazo por autorización en frontend y backend (403)
    const crossCompanyApiStatus = await tabA.evaluate(
      async ({ apiBase, token }) => {
        const res = await fetch(`${apiBase}/company/dashboard`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        return res.status;
      },
      { apiBase: API_BASE_URL, token: jwtA },
    );
    assert(crossCompanyApiStatus === 403, `Backend debía responder 403 a participante en /company/dashboard, dio ${crossCompanyApiStatus}`);

    await tabA.goto(`${WEB_BASE_URL}/company-dashboard`, { waitUntil: "networkidle" });
    await tabA.waitForURL("**/route-denied*");
    await tabA.getByText(/No tienes autorización para acceder/i).waitFor({ state: "visible" });
    await tabA.getByRole("link", { name: /Volver a mi espacio autorizado/i }).click();
    await tabA.waitForURL("**/student-dashboard");

    const crossStudentApiStatus = await tabB.evaluate(
      async ({ apiBase, token }) => {
        const res = await fetch(`${apiBase}/profile/student`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        return res.status;
      },
      { apiBase: API_BASE_URL, token: jwtB },
    );
    assert(crossStudentApiStatus === 403, `Backend debía responder 403 a empresa en /profile/student, dio ${crossStudentApiStatus}`);

    await tabB.goto(`${WEB_BASE_URL}/student-dashboard`, { waitUntil: "networkidle" });
    await tabB.waitForURL("**/route-denied*");
    await tabB.getByRole("link", { name: /Volver a mi espacio autorizado/i }).click();
    await tabB.waitForURL("**/company-dashboard");

    // 5. Cerrar sesión en Tab A sin afectar Tab B; confirmar 401 posterior
    await tabA.getByRole("button", { name: "Abrir opciones de sesión" }).click();
    await tabA.getByRole("button", { name: "Cerrar sesión" }).click();
    await tabA.waitForURL("**/login*");
    await tabA.getByText(/Has cerrado tu sesión en esta pestaña/i).waitFor({ state: "visible" });
    const residualA = await tabA.evaluate(() => ({
      sessionRaw: window.sessionStorage.getItem("uam.session.v2"),
      windowName: window.name,
    }));
    assert(residualA.sessionRaw === null && residualA.windowName === "", "Logout de Tab A debe limpiar sessionStorage y window.name.");

    const unauthStatusAfterLogout = await tabA.evaluate(async (apiBase) => {
      const res = await fetch(`${apiBase}/profile/student`);
      return res.status;
    }, API_BASE_URL);
    assert(unauthStatusAfterLogout === 401, `Solicitud privada sin token debía devolver 401, dio ${unauthStatusAfterLogout}`);

    await tabA.goto(`${WEB_BASE_URL}/student-dashboard`, { waitUntil: "networkidle" });
    await tabA.waitForURL("**/login*");

    // Tab B continúa intacta tras el logout de Tab A
    await tabB.reload({ waitUntil: "networkidle" });
    await tabB
      .getByText("Innovación Tecnológica UAM Test")
      .first()
      .waitFor({ state: "visible" });

    // 6. Verificar revocación real en base de datos (authVersion++) sobre Tab B
    await prisma.user.update({
      where: { id: seeded.companyApproved.id },
      data: { authVersion: { increment: 1 } },
    });
    await tabB.reload({ waitUntil: "networkidle" });
    await tabB.waitForURL("**/company-login?reason=revoked");
    await tabB
      .getByText(/Tu sesión fue revocada/i)
      .waitFor({ state: "visible" });
    const residualB = await tabB.evaluate(() => window.sessionStorage.getItem("uam.session.v2"));
    assert(residualB === null, "La sesión revocada de Tab B debe limpiar sessionStorage.");

    // 7. Verificar invalidación inmediata por JWT expirado
    const tabExpired = await context.newPage();
    await tabExpired.goto(`${WEB_BASE_URL}/role-selection`, { waitUntil: "networkidle" });
    await tabExpired.evaluate(() => {
      const h = btoa(JSON.stringify({ alg: "HS256", typ: "JWT" }));
      const p = btoa(
        JSON.stringify({
          userId: "expired-test",
          role: "STUDENT",
          authVersion: 0,
          exp: Math.floor(Date.now() / 1000) - 600,
        }),
      );
      const binding = "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";
      window.name = `uam.session.v2:${binding}`;
      window.sessionStorage.setItem(
        "uam.session.v2",
        JSON.stringify({ v: 2, binding, jwt: `${h}.${p}.expiredsig` }),
      );
    });
    await tabExpired.goto(`${WEB_BASE_URL}/student-dashboard`, { waitUntil: "networkidle" });
    await tabExpired.waitForURL("**/login?reason=expired");
    await tabExpired.getByText(/Tu sesión expiró/i).waitFor({ state: "visible" });
    await tabExpired.close();

    // 8. Verificar estados reales de error y especiales en /login y /company-login
    const tabErrors = await context.newPage();

    await tabErrors.goto(`${WEB_BASE_URL}/login`, { waitUntil: "networkidle" });
    await tabErrors.getByLabel("Correo electrónico", { exact: true }).fill("m02a.student@uamv.edu.ni");
    await tabErrors.getByLabel("Contraseña", { exact: true }).fill("ClaveIncorrecta9!");
    await tabErrors.getByRole("button", { name: "Iniciar sesión" }).click();
    await tabErrors.getByText("Credenciales inválidas.").waitFor({ state: "visible" });

    await tabErrors.getByLabel("Correo electrónico", { exact: true }).fill("m02a.disabled@uamv.edu.ni");
    await tabErrors.getByLabel("Contraseña", { exact: true }).fill("PassTest123!");
    await tabErrors.getByRole("button", { name: "Iniciar sesión" }).click();
    await tabErrors
      .getByText(/Tu cuenta está deshabilitada o fue rechazada/i)
      .waitFor({ state: "visible" });

    await tabErrors.getByLabel("Correo electrónico", { exact: true }).fill("m02a.company@empresa.ni");
    await tabErrors.getByLabel("Contraseña", { exact: true }).fill("PassTest123!");
    await tabErrors.getByRole("button", { name: "Iniciar sesión" }).click();
    await tabErrors
      .getByText("Esta cuenta no corresponde al portal de estudiantes.")
      .waitFor({ state: "visible" });

    await tabErrors.goto(`${WEB_BASE_URL}/company-login`, { waitUntil: "networkidle" });
    await tabErrors.getByLabel("Correo electrónico", { exact: true }).fill("m02a.pending@empresa.ni");
    await tabErrors.getByLabel("Contraseña", { exact: true }).fill("PassTest123!");
    await tabErrors.getByRole("button", { name: "Iniciar sesión" }).click();
    await tabErrors
      .getByText(/Tu cuenta de empresa está pendiente de aprobación/i)
      .waitFor({ state: "visible" });

    await tabErrors.getByLabel("Correo electrónico", { exact: true }).fill("m02a.rejected@empresa.ni");
    await tabErrors.getByLabel("Contraseña", { exact: true }).fill("PassTest123!");
    await tabErrors.getByRole("button", { name: "Iniciar sesión" }).click();
    await tabErrors
      .getByText(/Tu solicitud de empresa fue rechazada/i)
      .waitFor({ state: "visible" });

    await tabErrors.getByLabel("Correo electrónico", { exact: true }).fill("m02a.temp@empresa.ni");
    await tabErrors.getByLabel("Contraseña", { exact: true }).fill("PassTest123!");
    await tabErrors.getByRole("button", { name: "Iniciar sesión" }).click();
    await tabErrors
      .getByText(/Debes cambiar tu contraseña temporal antes de continuar/i)
      .waitFor({ state: "visible" });

    await tabErrors.close();

    assert(
      unhandledServerErrors.length === 0,
      `Errores 5xx inesperados detectados: ${unhandledServerErrors.join(" | ")}`,
    );
    assert(
      unexpectedPageErrors.length === 0,
      `Errores no controlados en navegador: ${unexpectedPageErrors.join(" | ")}`,
    );



    console.log(
      "[M02-A E2E] Todos los flujos reales de autenticación, aislamiento de pestañas, revocación, expiración, autorización y responsividad pasaron correctamente.",
    );
    await runDashboard();
  } finally {
    if (browser) {
      await browser.close().catch(() => {});
    }
    killChildTree(nextProc);
    killChildTree(backendProc);
    if (prisma) {
      await prisma.$disconnect().catch(() => {});
    }
    try {
      await adminClient.query(`DROP DATABASE IF EXISTS "${dbName}" WITH (FORCE)`);
    } catch {
      // Ignora si no llegó a crearse
    }
    await adminClient.end().catch(() => {});
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  runM02a().catch((error) => {
    console.error("[M02-A E2E] ERROR:", error);
    process.exitCode = 1;
  });
}
