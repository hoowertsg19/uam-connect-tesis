import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { firefox, webkit } from "playwright-core";

import { runM02a } from "./run-m02a-e2e.mjs";

const database = new URL(process.env.DATABASE_URL || "http://invalid");
assert.equal(database.protocol, "postgresql:");
assert.equal(database.hostname, "127.0.0.1");
assert.equal(database.pathname, "/postgres");
assert(database.port && database.port !== "5432", "Usa un clúster exclusivo de pruebas.");

const widths = [320, 390, 768, 1024, 1440];
const output = path.resolve(process.env.UAM_E2E_OUTPUT_DIR ?? "output/playwright", "m07");
const results = [];
const failures = [];

async function assertReflow(page, route) {
  for (const width of widths) {
    for (const zoom of [100, 200]) {
      // Aproxima el reflujo de zoom reduciendo el viewport CSS.
      await page.setViewportSize({ width: width * 100 / zoom, height: 900 * 100 / zoom });
      const dimensions = await page.evaluate(() => ({
        viewport: document.documentElement.clientWidth,
        content: document.documentElement.scrollWidth,
      }));
      assert(dimensions.content <= dimensions.viewport,
        `${route} ${width}px @ ${zoom}%: ${JSON.stringify(dimensions)}`);
    }
  }
  await page.setViewportSize({ width: 1440, height: 900 });
}

async function verifyAccount(context, webUrl, account, company) {
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  const surfaces = company
    ? [
      ["/company-dashboard", /^Hola,/],
      ["/company-gallery", "Tu galería empresarial"],
      ["/company-vacancies/new", "Define la oportunidad"],
    ]
    : [
      ["/student-dashboard", /^Hola,/],
      ["/student-vacancies", /vacantes|oportunidades/i],
      ["/student-applications", "Tu camino, paso a paso"],
      ["/student-help", "¿En qué podemos ayudarte?"],
    ];
  try {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(webUrl + (company ? "/company-login" : "/login"));
    const email = page.getByLabel("Correo electrónico", { exact: true });
    const password = page.getByLabel("Contraseña", { exact: true });
    await assertReflow(page, "inicio de sesión");
    await email.focus();
    await page.keyboard.press("Tab");
    await page.waitForFunction(() => document.activeElement?.getAttribute("type") === "password");
    await email.fill(account.email);
    await password.fill("PassTest123!");
    await page.getByRole("button", { name: "Iniciar sesión" }).press("Enter");
    await page.waitForURL("**" + surfaces[0][0]);

    for (const [route, title] of surfaces) {
      await page.goto(webUrl + route);
      await page.getByRole("heading", { level: 1, name: title }).waitFor();
      await assertReflow(page, route);
    }
    if (!company) {
      await page.goto(webUrl + "/student-vacancies");
      const profile = page.locator('main a[href^="/student-vacancies/companies/"]').first();
      await profile.click();
      await page.waitForURL(/\/student-vacancies\/companies\/[^/?]+/);
      await page.getByRole("heading", { level: 1, name: "Innovación Tecnológica UAM Test" }).waitFor();
      await page.getByRole("link", { name: "Volver al catálogo" }).click();
      await page.waitForURL(/\/student-vacancies(?:\?.*)?$/);
    }
    const oldBookmark = company ? "/company-notifications" : "/student-dashboard?tab=apps";
    const destination = company ? "/company-notifications" : "/student-applications";
    await page.goto(`${webUrl}/app/#${oldBookmark}`, { waitUntil: "commit" });
    await page.getByRole("heading", { level: 1, name: company ? "Buzón de notificaciones" : "Tu camino, paso a paso" }).waitFor();
    const resolved = new URL(page.url());
    assert.equal(resolved.pathname, destination);
    assert.equal(resolved.hash, "");
    assert.deepEqual(errors, []);
    return [...surfaces.map(([route]) => route), `/app/#${oldBookmark}`];
  } finally {
    await page.close();
  }
}

async function verifyEngine(name, browserContext, webUrl, student, company) {
  try {
    const participant = await verifyAccount(browserContext, webUrl, student, false);
    const employer = await verifyAccount(browserContext, webUrl, company, true);
    results.push({ name, version: browserContext.browser()?.version(), status: "PASS", participant, employer, widths, zoom: [100, 200] });
  } catch (cause) {
    failures.push(name);
    results.push({ name, version: browserContext.browser()?.version(), status: "FAIL", reason: String(cause) });
  }
}

await fs.mkdir(output, { recursive: true });
await runM02a(async ({ context, webUrl, student, company }) => {
  const redirects = [
    ["/student-job-compare", "/student-vacancies/compare"],
    ["/create-vacancy", "/company-vacancies/new"],
    ["/student-profile-experience-projects/new", "/student-profile/experience"],
    ["/student-profile-experience-projects/project-id/edit", "/student-profile/experience"],
    ["/student-job-detail/job-id", "/student-vacancies/job-id"],
    ["/student-company/company-id", "/student-vacancies/companies/company-id"],
    ["/student-application-detail/application-id", "/student-applications/application-id"],
    ["/student-profile-edit", "/student-profile/edit"],
    ["/student-profile-completion", "/student-profile/completion"],
    ["/student-profile-experience-projects", "/student-profile/experience"],
    ["/company-vacancies/job-id/edit", "/company-vacancies/job-id"],
  ];
  for (const [legacy, destination] of redirects) {
    const result = await context.request.get(webUrl + legacy + "?view=saved", { maxRedirects: 0 });
    assert.equal(result.status(), 307);
    assert.equal(new URL(result.headers().location, webUrl).pathname, destination);
    assert.equal(new URL(result.headers().location, webUrl).searchParams.get("view"), "saved");
  }
  console.log(`Compatibilidad Flutter: ${redirects.length} redirecciones HTTP 307 conservan la consulta.`);
  await verifyEngine("Chromium", context, webUrl, student, company);
  for (const [name, engine] of [["Firefox", firefox], ["WebKit", webkit]]) {
    let browser;
    try {
      await fs.access(engine.executablePath());
      browser = await engine.launch();
    } catch (cause) {
      results.push({ name, status: "UNAVAILABLE", reason: String(cause).split("\n")[0] });
      continue;
    }
    try {
      await verifyEngine(name, await browser.newContext(), webUrl, student, company);
    } finally {
      await browser.close();
    }
  }
}, { dashboardOnly: true });
await fs.writeFile(path.join(output, "navegadores.json"), JSON.stringify(results, null, 2));
for (const item of results) console.log(item.name, item.status, item.version ?? "", item.reason ?? "");
assert.deepEqual(failures, []);
