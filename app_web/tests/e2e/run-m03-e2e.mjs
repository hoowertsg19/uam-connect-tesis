import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { runM02a } from "./run-m02a-e2e.mjs";

const viewports = [
  [320, 800], [390, 844], [768, 1024], [1024, 768], [1440, 960],
];
const output = path.resolve("output/playwright/m03");
const storageKey = "uam.session.v2";

async function runDashboardQA({ context, prisma, student, company, webUrl, nextStartupMs, buildMs }) {
  fs.mkdirSync(output, { recursive: true });
  const profile = await prisma.companyProfile.findUniqueOrThrow({ where: { userId: company.id } });
  const original = await prisma.job.findFirstOrThrow({ where: { companyProfileId: profile.id } });
  const recommended = await prisma.job.create({
    data: {
      companyProfileId: profile.id, title: "Pasantía de análisis de datos",
      description: "Análisis y visualización de datos para proyectos universitarios.",
      requirements: "Conocimientos de TypeScript.", location: "Managua", modality: "HYBRID",
      opportunityType: "INTERNSHIP", status: "OPEN", targetCareers: ["Ingeniería en Sistemas"],
    },
  });
  await prisma.job.create({
    data: {
      companyProfileId: profile.id, title: "Asistente de desarrollo web",
      description: "Colabora en interfaces y servicios web.", location: "Managua",
      modality: "REMOTE", opportunityType: "VACANCY", status: "OPEN", targetCareers: ["Ingeniería en Sistemas"],
    },
  });
  await prisma.application.create({ data: { userId: student.id, jobId: original.id, status: "REVIEWING" } });
  await prisma.savedJob.create({ data: { userId: student.id, jobId: recommended.id } });

  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(webUrl);
  await page.getByRole("link", { name: "Comenzar ahora" }).click();
  await page.getByRole("link", { name: /^Participante UAM/i }).click();
  await page.getByLabel("Correo electrónico", { exact: true }).fill(student.email);
  await page.getByLabel("Contraseña", { exact: true }).fill("PassTest123!");
  await page.getByRole("button", { name: "Iniciar sesión" }).click();
  await page.getByRole("heading", { name: "Hola, Sofía" }).waitFor();
  await page.getByRole("region", { name: "Oportunidades para ti" }).getByRole("heading", { name: recommended.title }).waitFor();
  await page.getByText("20269901", { exact: true }).waitFor();
  await page.getByLabel("Postulaciones: 1", { exact: true }).waitFor();
  await page.getByLabel("Vacantes guardadas: 1", { exact: true }).waitFor();
  await page.getByLabel("Recomendadas: 2", { exact: true }).waitFor();

  const coldPage = await context.newPage();
  const priorSession = await page.evaluate((key) => ({ record: sessionStorage.getItem(key), name: window.name }), storageKey);
  assert(priorSession.record, "No se encontró la sesión por pestaña.");
  await coldPage.addInitScript(({ record, name, key }) => { window.name = name; sessionStorage.setItem(key, record); }, { ...priorSession, key: storageKey });
  await coldPage.goto(`${webUrl}/student-dashboard`);
  await coldPage.getByRole("region", { name: "Oportunidades para ti" }).getByRole("heading", { name: recommended.title }).waitFor();
  await coldPage.getByText("Desarrollador Frontend Junior", { exact: true }).waitFor();
  const performanceResult = await coldPage.evaluate(() => {
    const entries = [performance.getEntriesByType("navigation")[0], ...performance.getEntriesByType("resource")];
    const resources = { js: 0, css: 0, fonts: 0, images: 0, html: 0 };
    for (const entry of entries) {
      const pathname = new URL(entry.name).pathname;
      if (/\.js$/.test(pathname)) resources.js += entry.encodedBodySize;
      if (/\.css$/.test(pathname)) resources.css += entry.encodedBodySize;
      if (/\.woff2$/.test(pathname)) resources.fonts += entry.encodedBodySize;
      if (/\.(?:png|svg)$/.test(pathname)) resources.images += entry.encodedBodySize;
      if (entry.entryType === "navigation") resources.html += entry.encodedBodySize;
    }
    return { dashboardMs: Math.round(performance.now()), browserEncodedBytes: resources };
  });
  await coldPage.close();

  for (const [width, height] of viewports) {
    await page.setViewportSize({ width, height });
    await page.evaluate(() => document.fonts.ready);
    await page.evaluate(() => window.scrollTo(0, 0));
    const geometry = await page.evaluate(() => {
      const banner = document.querySelector('[aria-labelledby="dashboard-greeting"]').getBoundingClientRect();
      const metrics = document.getElementById("resumen-oportunidades").getBoundingClientRect();
      const recommendations = document.getElementById("oportunidades").getBoundingClientRect();
      const profile = document.getElementById("progreso-perfil").getBoundingClientRect();
      const intersects = (a, b) => a.right > b.left + 1 && b.right > a.left + 1 &&
        a.bottom > b.top + 1 && b.bottom > a.top + 1;
      return {
        overflow: document.documentElement.scrollWidth > innerWidth,
        overlap: intersects(banner, metrics) || intersects(recommendations, profile),
        broken: [...document.images].filter((img) => img.getClientRects().length && !img.naturalWidth).length,
      };
    });
    assert.deepEqual(geometry, { overflow: false, overlap: false, broken: 0 }, `Geometría a ${width} px`);
    await page.screenshot({ path: path.join(output, `dashboard-${width}.png`), fullPage: true });

    await page.evaluate(() => { document.documentElement.style.fontSize = "200%"; });
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `Desbordamiento a ${width} px con texto al 200 %`);
    await page.evaluate(() => { document.documentElement.style.fontSize = ""; });
  }
  await page.setViewportSize({ width: 320, height: 800 });
  const menu = page.getByRole("button", { name: "Abrir menú" });
  await page.getByRole("link", { name: "Saltar al contenido" }).focus();
  await page.keyboard.press("Tab");
  assert(await menu.evaluate((element) => element === document.activeElement), "Tab desde el enlace de salto debe enfocar el menú.");
  const focusVisible = await menu.evaluate((element) => {
    const style = getComputedStyle(element);
    return element.matches(":focus-visible") && (style.boxShadow !== "none" || style.outlineStyle === "solid");
  });
  assert(focusVisible, "El disparador del menú necesita un foco visible.");
  await page.keyboard.press("Enter");
  await page.getByRole("dialog", { name: "Navegación" }).waitFor();
  await page.keyboard.press("Escape");
  await page.getByRole("dialog", { name: "Navegación" }).waitFor({ state: "hidden" });
  assert(await menu.evaluate((element) => element === document.activeElement), "Escape debe devolver el foco al menú.");
  assert(await page.evaluate(() => matchMedia("(prefers-reduced-motion: reduce)").matches));
  const reducedTransition = await menu.evaluate((element) => Number.parseFloat(getComputedStyle(element).transitionDuration));
  assert(reducedTransition < 0.001, "El movimiento reducido debe desactivar la transición.");
  await page.locator("#contenido-participante").focus();
  await page.keyboard.press("Tab");
  const firstMainControl = await page.evaluate(() => document.activeElement?.textContent?.trim());
  assert.match(firstMainControl ?? "", /Explorar vacantes/, "El orden de Tab móvil debe empezar por la acción principal del banner.");
  await page.setViewportSize({ width: 1440, height: 960 });
  await page.mouse.move(0, 0);
  const account = page.getByRole("button", { name: "Abrir opciones de sesión" });
  const accountBackground = await account.evaluate((element) => getComputedStyle(element).backgroundColor);
  await account.hover();
  await page.waitForFunction((before) => getComputedStyle(document.querySelector(".participant-account")).backgroundColor !== before, accountBackground);
  await page.setViewportSize({ width: 320, height: 800 });

  await page.getByRole("button", { name: "Explorar vacantes" }).click();
  const explore = page.getByRole("dialog", { name: "Explorar vacantes" });
  await explore.getByLabel("Tipo de oportunidad").selectOption("INTERNSHIP");
  await explore.getByRole("heading", { name: recommended.title }).waitFor();
  await explore.getByRole("button", { name: `Ver vacante: ${recommended.title}` }).click();
  await page.getByRole("dialog", { name: recommended.title }).getByText(recommended.description).waitFor();
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: `Guardar ${recommended.title}` }).click();
  await page.getByLabel("Vacantes guardadas: 0", { exact: true }).waitFor();
  assert.equal(await prisma.savedJob.count({ where: { userId: student.id } }), 0);

  await page.getByRole("button", { name: "Completar perfil" }).click();
  const completion = page.getByRole("dialog", { name: "Completar perfil" });
  await completion.getByLabel("Departamento").selectOption("Managua");
  await completion.getByLabel("Disponibilidad").selectOption("Inmediata");
  await completion.getByRole("button", { name: "Guardar preferencias" }).click();
  await completion.getByRole("status").filter({ hasText: "Preferencias guardadas." }).waitFor();
  await page.keyboard.press("Escape");
  assert.equal(await page.getByRole("progressbar").getAttribute("value"), "40");

  await page.reload();
  await page.getByRole("heading", { name: "Hola, Sofía" }).waitFor();
  await page.getByRole("region", { name: "Oportunidades para ti" }).getByRole("heading", { name: recommended.title }).waitFor();
  await page.getByRole("button", { name: "Abrir opciones de sesión" }).click();
  await page.getByRole("button", { name: "Cerrar sesión" }).click();
  await page.waitForURL("**/login?reason=logged_out");
  assert.equal(await page.getByRole("heading", { name: recommended.title }).count(), 0);
  assert.equal(await page.evaluate((key) => sessionStorage.getItem(key), storageKey), null);

  const companyTab = await context.newPage();
  await companyTab.goto(`${webUrl}/company-login`);
  await companyTab.getByLabel("Correo electrónico", { exact: true }).fill(company.email);
  await companyTab.getByLabel("Contraseña", { exact: true }).fill("PassTest123!");
  await companyTab.getByRole("button", { name: "Iniciar sesión" }).click();
  await companyTab.waitForURL("**/company-dashboard");
  await companyTab.goto(`${webUrl}/student-dashboard`);
  await companyTab.waitForURL("**/route-denied?required=participant");
  assert.equal(await companyTab.getByRole("heading", { name: "Hola, Sofía" }).count(), 0);
  await companyTab.close();

  await prisma.application.deleteMany({ where: { userId: student.id } });
  await prisma.job.updateMany({ where: { companyProfileId: profile.id }, data: { status: "CLOSED" } });
  await page.getByLabel("Correo electrónico", { exact: true }).fill(student.email);
  await page.getByLabel("Contraseña", { exact: true }).fill("PassTest123!");
  await page.getByRole("button", { name: "Iniciar sesión" }).click();
  await page.getByRole("status").filter({ hasText: "Aún no hay oportunidades recomendadas" }).waitFor();
  await page.getByText("Todavía no tienes postulaciones.").waitFor();
  await page.getByLabel("Vacantes guardadas: 0", { exact: true }).waitFor();
  await page.screenshot({ path: path.join(output, "dashboard-vacio-320.png"), fullPage: true });
  assert.deepEqual(errors, [], "No debe haber errores de ejecución en el dashboard.");
  await page.close();
  fs.writeFileSync(path.join(output, "metrics.json"), JSON.stringify({ nextStartupMs, buildMs, ...performanceResult }, null, 2));
  console.log("[M03 E2E] PAR-01, PostgreSQL aislado, vistas vacías y cinco tamaños verificados.");
}

runM02a(runDashboardQA, { dashboardOnly: !process.argv.includes("--with-m02a") }).catch((error) => {
  console.error("[M03 E2E]", error);
  process.exitCode = 1;
});
