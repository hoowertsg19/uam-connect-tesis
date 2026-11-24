import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { runM02a } from "./run-m02a-e2e.mjs";

const catalog = "/student-vacancies";
const api = "http://127.0.0.1:5059/api";
const output = path.resolve("output/playwright/m05-2");
const key = "uam.session.v2";

async function signIn(page, webUrl, user, company = false) {
  await page.goto(`${webUrl}${company ? "/company-login" : "/login"}`);
  await page.getByLabel("Correo electrónico", { exact: true }).fill(user.email);
  await page.getByLabel("Contraseña", { exact: true }).fill("PassTest123!");
  await page.getByRole("button", { name: "Iniciar sesión" }).click();
  await page.waitForURL(company ? "**/company-dashboard" : "**/student-dashboard");
}

async function loginApi(context, user) {
  const response = await context.request.post(`${api}/auth/login`, { data: { email: user.email, password: "PassTest123!" } });
  assert.equal(response.status(), 200);
  return (await response.json()).data.token;
}

async function addBoundSession(page, token) {
  await page.addInitScript(({ key, token }) => {
    const binding = "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";
    window.name = `${key}:${binding}`;
    sessionStorage.setItem(key, JSON.stringify({ v: 2, binding, jwt: token }));
  }, { key, token });
}

async function verifyActionContrast(action) {
  const contrast = await action.evaluate((control) => {
    function luminance(color) {
      return color.match(/[\d.]+/g).slice(0, 3).map(Number).reduce((sum, channel, index) => {
        const value = channel / 255;
        const linear = value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
        return sum + [0.2126, 0.7152, 0.0722][index] * linear;
      }, 0);
    }
    const { color, backgroundColor } = getComputedStyle(control);
    const text = luminance(color);
    const background = luminance(backgroundColor);
    return (Math.max(text, background) + 0.05) / (Math.min(text, background) + 0.05);
  });
  assert(contrast >= 4.5, `Contraste de la acción: ${contrast.toFixed(2)}`);
}

async function verifyPermissions({ context, webUrl, company, admin, target }) {
  const path = `${api}/participants/companies/${target}`;
  for (const [endpoint, method] of [[path, "GET"], [`${path}/follow`, "PUT"]]) {
    const options = method === "PUT" ? { data: { following: true } } : {};
    assert.equal((await context.request.fetch(endpoint, { method, ...options })).status(), 401);
    for (const user of [company, admin]) {
      const token = await loginApi(context, user);
      assert.equal((await context.request.fetch(endpoint, { method, ...options, headers: { Authorization: `Bearer ${token}` } })).status(), 403);
    }
  }
  const anonymous = await context.newPage();
  await anonymous.goto(`${webUrl}${catalog}/companies/${target}`);
  await anonymous.waitForURL("**/login");
  await anonymous.close();

  const companyPage = await context.newPage();
  await signIn(companyPage, webUrl, company, true);
  await companyPage.goto(`${webUrl}${catalog}/compare`);
  await companyPage.waitForURL("**/route-denied?required=participant");
  await companyPage.close();

  const adminPage = await context.newPage();
  await addBoundSession(adminPage, await loginApi(context, admin));
  await adminPage.goto(`${webUrl}${catalog}/companies/${target}`);
  await adminPage.waitForURL("**/route-denied?required=participant");
  await adminPage.close();

  const expired = await context.newPage();
  const header = Buffer.from('{"alg":"HS256","typ":"JWT"}').toString("base64url");
  const payload = Buffer.from(JSON.stringify({ userId: "expired", role: "STUDENT", authVersion: 0, exp: Math.floor(Date.now() / 1000) - 600 })).toString("base64url");
  await addBoundSession(expired, `${header}.${payload}.expiredsig`);
  await expired.goto(`${webUrl}${catalog}/compare`);
  await expired.waitForURL("**/login?reason=expired");
  await expired.close();
}

async function verifyResponsive(page) {
  const device = await page.context().newCDPSession(page);
  try {
    for (const [width, height] of [[320, 700], [390, 844], [768, 1024], [1024, 768], [1440, 900]]) {
      for (const zoom of [1, 2]) {
        await page.setViewportSize({ width: width / zoom, height: height / zoom });
        await device.send("Emulation.setDeviceMetricsOverride", {
          width: width / zoom, height: height / zoom, deviceScaleFactor: zoom, mobile: false,
        });
        const overflow = await page.evaluate(() => {
          const viewport = document.documentElement.clientWidth;
          const clipped = [...document.querySelectorAll("main a, main button")]
            .filter((element) => {
              const rect = element.getBoundingClientRect();
              return rect.width > 0 && (rect.left < -1 || rect.right > viewport + 1);
            });
          return { pixels: document.documentElement.scrollWidth - viewport, clipped: clipped.length };
        });
        assert.deepEqual(overflow, { pixels: 0, clipped: 0 }, `${page.url()} ${width}×${height} al ${zoom * 100}%`);
        if (width === 320 || width === 1440) {
          const name = page.url().includes("/companies/") ? "empresa" : "comparacion";
          await page.screenshot({ path: path.join(output, `${name}-${width}-${zoom * 100}.png`), fullPage: true });
        }
      }
    }
  } finally {
    await device.send("Emulation.clearDeviceMetricsOverride");
    await device.detach();
    await page.setViewportSize({ width: 1440, height: 900 });
  }
}

async function verifyM052({ context, prisma, student, company, webUrl }) {
  fs.mkdirSync(output, { recursive: true });
  const profile = await prisma.companyProfile.findUniqueOrThrow({ where: { userId: company.id } });
  await prisma.companyProfile.update({ where: { id: profile.id }, data: { description: "Desarrollo de soluciones tecnológicas para la comunidad." } });
  const original = await prisma.job.findFirstOrThrow({ where: { companyProfileId: profile.id } });
  const second = await prisma.job.create({ data: {
    companyProfileId: profile.id, title: "Desarrollador de investigación", description: "Vacante sintética",
    requirements: "Análisis de datos", modality: "REMOTE", status: "OPEN", opportunityType: "INTERNSHIP",
  } });
  const third = await prisma.job.create({ data: {
    companyProfileId: profile.id, title: "Desarrollador de plataforma", description: "Vacante sintética",
    modality: "ON_SITE", status: "OPEN", opportunityType: "VACANCY",
  } });
  const empty = await prisma.companyProfile.create({ data: {
    companyName: "Organización sin vacantes", contactName: "Contacto sintético", nif: "J0310000991111",
    approvalStatus: "APPROVED", sector: "Educación", phone: "22780001", location: "Managua", officeAddress: "Test",
    user: { create: { email: "m052.empty@example.test", passwordHash: student.passwordHash, role: "COMPANY", approvalStatus: "APPROVED" } },
  } });
  const now = new Date();
  const [admin, alumni] = await Promise.all([
    prisma.user.create({ data: { email: "m052.admin@example.test", passwordHash: student.passwordHash, role: "ADMIN", approvalStatus: "APPROVED", verifiedAt: now, emailVerifiedAt: now } }),
    prisma.user.create({ data: {
      email: "m052.alumni@example.test", passwordHash: student.passwordHash, role: "ALUMNI", approvalStatus: "APPROVED", verifiedAt: now, emailVerifiedAt: now,
      studentProfile: { create: { cif: "20269923", firstName: "Ana", lastName: "Prueba", major: "Ingeniería en Sistemas", registrationReviewedAt: now } },
    } }),
  ]);

  await verifyPermissions({ context, webUrl, company, admin, target: profile.id });
  const page = await context.newPage();
  const issues = [];
  page.on("pageerror", (error) => issues.push(error.message));
  await page.emulateMedia({ reducedMotion: "reduce" });
  await signIn(page, webUrl, student);
  await page.goto(`${webUrl}${catalog}?search=Desarrollador`);
  const select = (job) => page.getByRole("button", { name: `Comparar ${job.title}`, exact: true });
  await select(original).click();
  await select(second).click();
  assert(await select(third).isDisabled());
  await page.getByRole("link", { name: "Comparar oportunidades" }).press("Enter");
  await page.getByRole("heading", { name: "Compara tus oportunidades" }).waitFor();
  await page.getByText("No especificado", { exact: false }).first().waitFor();
  await page.getByText("Diferente", { exact: true }).first().waitFor();
  await verifyResponsive(page);
  const secondLink = page.getByRole("link", { name: `Ver vacante: ${second.title}` });
  await verifyActionContrast(secondLink);
  await page.keyboard.press("Tab");
  await secondLink.focus();
  assert(await secondLink.evaluate((element) => element.matches(":focus-visible")));
  await page.keyboard.press("Enter");
  await page.getByRole("heading", { level: 1, name: second.title }).waitFor();
  await page.getByRole("link", { name: "Volver a la comparación" }).click();
  await secondLink.click();
  await page.getByRole("heading", { level: 1, name: second.title }).waitFor();
  await prisma.job.update({ where: { id: second.id }, data: { status: "PAUSED" } });
  await page.getByRole("link", { name: "Volver a la comparación" }).click();
  await page.getByText("Vacante no disponible", { exact: true }).waitFor();
  await prisma.job.update({ where: { id: second.id }, data: { status: "OPEN" } });
  await page.getByRole("button", { name: `Quitar ${second.title} de la comparación` }).click();
  await page.getByRole("heading", { name: "Selecciona otra oportunidad" }).waitFor();
  await page.getByRole("link", { name: "Volver al catálogo" }).click();
  assert.equal(new URL(page.url()).searchParams.get("search"), "Desarrollador");
  assert.equal(await select(original).getAttribute("aria-pressed"), "true");
  await page.getByRole("button", { name: "Limpiar selección" }).click();
  assert.equal(await select(original).getAttribute("aria-pressed"), "false");
  await page.getByRole("link", { name: `Ver vacante: ${original.title}` }).click();
  await page.getByRole("link", { name: "Ver perfil público de empresa" }).click();
  await page.getByRole("heading", { name: profile.companyName }).waitFor();
  await page.getByText("Desarrollo de soluciones tecnológicas para la comunidad.").waitFor();
  assert.equal(await page.getByText(profile.contactName, { exact: true }).count(), 0);
  await page.getByRole("heading", { name: original.title }).waitFor();
  await verifyResponsive(page);

  const followPath = `**/api/participants/companies/${profile.id}/follow`;
  await verifyActionContrast(page.getByRole("button", { name: "Seguir empresa" }));
  await page.route(followPath, (route) => route.abort(), { times: 1 });
  await page.getByRole("button", { name: "Seguir empresa" }).click();
  await page.getByRole("main").getByRole("alert").waitFor();
  await page.getByRole("button", { name: "Seguir empresa" }).click();
  await page.getByRole("button", { name: "Dejar de seguir" }).waitFor();
  const notifications = page.getByRole("checkbox", { name: "Avisos de nuevas vacantes" });
  assert(await notifications.isChecked());
  await notifications.click();
  await page.waitForFunction(() => {
    const control = document.querySelector('main input[type="checkbox"]');
    return control && !control.disabled && !control.checked;
  });
  await page.reload();
  await page.getByRole("button", { name: "Dejar de seguir" }).waitFor();
  assert.equal(await notifications.isChecked(), false);
  assert.equal(await prisma.companyFollow.count({ where: { userId: student.id, companyProfileId: profile.id } }), 1);
  await page.getByRole("button", { name: "Dejar de seguir" }).click();
  await page.getByRole("button", { name: "Seguir empresa" }).waitFor();
  assert.equal(await prisma.companyFollow.count({ where: { userId: student.id, companyProfileId: profile.id } }), 0);
  await page.getByRole("link", { name: "Volver a la vacante" }).click();
  await page.getByRole("heading", { name: original.title, level: 1 }).waitFor();
  await select(original).click();

  await page.getByRole("button", { name: "Abrir opciones de sesión" }).click();
  await page.getByRole("button", { name: "Cerrar sesión" }).click();
  await page.waitForURL("**/login?reason=logged_out");
  await signIn(page, webUrl, alumni);
  await page.goto(`${webUrl}${catalog}/compare`);
  await page.getByText("0 de 2 oportunidades seleccionadas").waitFor();
  await page.goto(`${webUrl}${catalog}/companies/${empty.id}`);
  await page.getByRole("heading", { name: "No hay vacantes abiertas" }).waitFor();
  await page.getByRole("button", { name: "Seguir empresa" }).click();
  await page.getByRole("button", { name: "Dejar de seguir" }).waitFor();
  await page.goto(`${webUrl}${catalog}/companies/inexistente`);
  await page.getByRole("alert").getByText("El perfil de esta empresa ya no está disponible.").waitFor();
  assert.deepEqual(issues, []);
  console.log("[M05.2 E2E] Comparación, perfiles, seguimiento, permisos y 20 combinaciones responsive aprobadas.");
}

runM02a(verifyM052, { dashboardOnly: true }).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
