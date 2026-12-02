import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { runM02a } from "./run-m02a-e2e.mjs";

const route = "/student-vacancies";
const output = path.resolve("output/playwright/m05-1");
const catalogRoute = "**/api/participants/jobs/catalog?**";

async function signIn(page, webUrl, email, track = "participant") {
  await page.goto(`${webUrl}${track === "participant" ? "/login" : "/company-login"}`);
  await page.getByLabel("Correo electrónico", { exact: true }).fill(email);
  await page.getByLabel("Contraseña", { exact: true }).fill("PassTest123!");
  await page.getByRole("button", { name: "Iniciar sesión" }).click();
  await page.waitForURL(track === "participant" ? "**/student-dashboard" : "**/company-dashboard");
}

async function verifyVacancies({ context, prisma, student, company, webUrl }) {
  fs.mkdirSync(output, { recursive: true });
  const companyProfile = await prisma.companyProfile.findUniqueOrThrow({ where: { userId: company.id } });
  const shared = {
    companyProfileId: companyProfile.id, description: "Desarrollo de soluciones para proyectos de práctica.",
    requirements: "Conocimientos de TypeScript", location: "Managua", sector: "Tecnología",
    opportunityType: "INTERNSHIP", status: "OPEN", targetCareers: ["Ingeniería en Sistemas"],
  };
  const jobs = [];
  for (let index = 0; index < 6; index++) {
    jobs.push(await prisma.job.create({ data: {
      ...shared, title: `Pasantía de datos ${index + 1}`, modality: index < 4 ? "REMOTE" : "HYBRID",
      createdAt: new Date(Date.now() + index * 1000),
    } }));
  }
  const last = jobs.at(-1);
  await prisma.application.create({ data: { userId: student.id, jobId: last.id, status: "PENDING" } });
  const alumni = await prisma.user.create({ data: {
    email: "m051.alumni@example.test", passwordHash: student.passwordHash, role: "ALUMNI",
    approvalStatus: "APPROVED", verifiedAt: new Date(), emailVerifiedAt: new Date(),
    studentProfile: { create: { cif: "20269918", firstName: "Pablo", lastName: "Prueba", major: "Ingeniería en Sistemas", registrationReviewedAt: new Date() } },
  } });

  const anonymous = await context.newPage();
  await anonymous.goto(`${webUrl}${route}/${last.id}`);
  await anonymous.waitForURL("**/login");
  await anonymous.close();

  const employer = await context.newPage();
  await signIn(employer, webUrl, company.email, "company");
  await employer.goto(`${webUrl}${route}`);
  await employer.waitForURL("**/route-denied?required=participant");
  await employer.close();

  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await signIn(page, webUrl, student.email);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  const topbar = await page.locator(".participant-topbar").elementHandle();
  await page.getByRole("navigation", { name: "Navegación de participante" }).getByRole("link", { name: "Vacantes" }).click();
  await page.getByRole("heading", { name: "7 oportunidades" }).waitFor();
  const workspace = page.locator("main .campus-workspace");
  assert.equal(await workspace.evaluate((element) => getComputedStyle(element).animationName), "campus-section-enter");
  assert(await topbar.evaluate((element) => element === document.querySelector(".participant-topbar")));
  await page.emulateMedia({ reducedMotion: "reduce" });
  assert.equal(await workspace.evaluate((element) => getComputedStyle(element).animationName), "none");
  const nextRequest = page.waitForRequest((request) => request.url().includes("/jobs/catalog") && new URL(request.url()).searchParams.get("page") === "2");
  await page.getByRole("link", { name: "Siguiente página" }).click();
  assert.equal(new URL((await nextRequest).url()).searchParams.get("limit"), "5");
  await page.getByText("Mostrando 6–7 de 7").waitFor();

  const search = page.getByRole("textbox", { name: "Buscar vacantes" });
  await search.fill("datos");
  await search.press("Enter");
  await page.getByRole("heading", { name: "6 oportunidades" }).waitFor();
  if (!await page.getByLabel("Modalidad").isVisible()) await page.getByText("Filtrar", { exact: true }).click();
  await page.getByLabel("Modalidad").selectOption("REMOTE");
  await page.getByLabel("Tipo de oportunidad").selectOption("INTERNSHIP");
  await page.getByLabel("Ordenar por").selectOption("closing");
  await page.getByRole("button", { name: "Aplicar filtros" }).click();
  await page.getByRole("heading", { name: "4 oportunidades" }).waitFor();
  const filters = new URL(page.url()).searchParams;
  assert.equal(filters.get("search"), "datos");
  assert.equal(filters.get("modality"), "REMOTE");
  assert.equal(filters.get("sort"), "closing");
  await page.reload();
  await page.getByRole("heading", { name: "4 oportunidades" }).waitFor();
  assert.equal(await page.getByRole("textbox", { name: "Buscar vacantes" }).inputValue(), "datos");

  await page.getByRole("textbox", { name: "Buscar vacantes" }).fill("resultado inexistente");
  await page.getByRole("button", { name: "Buscar", exact: true }).click();
  await page.getByText("No hay oportunidades para esta búsqueda").waitFor();

  await page.route(catalogRoute, (request) => request.abort(), { times: 1 });
  await page.goto(`${webUrl}${route}`);
  await page.getByRole("heading", { name: "No se pudo cargar las oportunidades" }).waitFor();
  await page.getByRole("button", { name: "Reintentar" }).click();
  await page.getByRole("heading", { name: "7 oportunidades" }).waitFor();

  const tabs = page.getByRole("navigation", { name: "Vistas de vacantes" });
  await tabs.getByRole("link", { name: "Recomendadas" }).click();
  await page.getByRole("heading", { name: "6 oportunidades" }).waitFor();
  await page.getByRole("heading", { name: jobs[4].title }).waitFor();
  assert.equal(await page.getByRole("heading", { name: last.title }).count(), 0);
  await page.getByRole("list", { name: "Motivos de compatibilidad" }).first().waitFor();

  const selected = jobs[4];
  const detail = page.getByRole("link", { name: `Ver vacante: ${selected.title}` });
  await page.getByRole("heading", { name: "6 oportunidades" }).focus();
  for (let step = 0; step < 12; step++) {
    await page.keyboard.press("Tab");
    if (await detail.evaluate((link) => link === document.activeElement)) break;
  }
  assert(await detail.evaluate((link) => link === document.activeElement));
  assert(await detail.evaluate((link) => link.matches(":focus-visible")));
  await page.keyboard.press("Enter");
  await page.getByRole("heading", { name: selected.title, level: 1 }).waitFor();
  await page.getByRole("button", { name: "Consultar orientación" }).click();
  const coach = page.getByRole("region", { name: "Matriz de requisitos y evidencia" });
  await coach.getByText("Guía de preparación", { exact: true }).waitFor();
  assert((await coach.getByRole("listitem").count()) > 0, "El backend debe devolver requisitos orientativos.");
  await page.getByRole("navigation", { name: "Navegación de participante" }).getByRole("link", { name: "Centro de ayuda" }).click();
  await page.getByRole("heading", { name: "¿En qué podemos ayudarte?" }).waitFor();
  await page.goBack();
  await page.getByRole("heading", { name: selected.title, level: 1 }).waitFor();
  await page.getByText(shared.requirements, { exact: true }).waitFor();
  assert.equal(await page.getByRole("button", { name: "Postularme" }).count(), 0);
  const back = page.getByRole("link", { name: "Volver al catálogo" });
  assert.equal(await back.getAttribute("href"), `${route}?view=recommended`);
  const saveDetail = { name: `Guardar vacante: ${selected.title}`, exact: true };
  const removeDetail = { name: `Quitar de guardadas: ${selected.title}`, exact: true };
  await page.getByRole("button", saveDetail).click();
  await page.getByRole("button", removeDetail).waitFor();
  await page.goto(`${webUrl}${route}?view=saved`);
  await page.getByRole("heading", { name: selected.title }).waitFor();
  await page.reload();
  await page.getByRole("heading", { name: selected.title }).waitFor();
  await page.goto(`${webUrl}/student-dashboard`);
  await page.getByLabel("Vacantes guardadas: 1", { exact: true }).waitFor();
  await page.goto(`${webUrl}${route}?view=saved`);
  await page.getByRole("button", { name: `Guardar ${selected.title}`, pressed: true }).click();
  await page.getByText("No hay oportunidades guardadas en esta vista").waitFor();
  await page.reload();
  await page.getByText("No hay oportunidades guardadas en esta vista").waitFor();
  await page.goto(`${webUrl}${route}/${selected.id}`);
  await page.getByRole("button", saveDetail).click();
  await page.getByRole("button", removeDetail).waitFor();

  const session = await page.evaluate(() => ({ storage: sessionStorage.getItem("uam.session.v2"), name: window.name }));
  for (const [width, height] of [[320, 700], [390, 844], [768, 1024], [1024, 768], [1440, 900]]) {
    for (const zoom of [1, 2]) {
      const view = await context.browser().newContext({
        viewport: { width: width / zoom, height: height / zoom }, deviceScaleFactor: zoom, reducedMotion: "reduce",
      });
      const visual = await view.newPage();
      await visual.addInitScript(({ storage, name }) => { window.name = name; sessionStorage.setItem("uam.session.v2", storage); }, session);
      try {
        for (const [name, suffix, heading] of [
          ["catalogo", "", "Oportunidades que conectan contigo"],
          ["recomendadas", "?view=recommended", "Recomendadas para ti"],
          ["guardadas", "?view=saved", "Tus vacantes guardadas"],
          ["detalle", `/${selected.id}`, selected.title],
        ]) {
          await visual.goto(`${webUrl}${route}${suffix}`);
          await visual.getByRole("heading", { name: heading, level: 1 }).waitFor();
          if (name !== "detalle") await visual.getByRole("heading", { name: /^\d+ oportunidad(?:es)?$/ }).waitFor();
          await visual.evaluate(() => document.fonts.ready);
          const overflow = await visual.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
          assert(overflow <= 0, `${name} ${width}×${height} al ${zoom * 100}%: ${overflow}px de desborde`);
          if (width === 320 || width === 1440) {
            await visual.screenshot({ path: path.join(output, `${name}-${width}-${zoom * 100}.png`), fullPage: true });
          }
        }
      } finally {
        await view.close();
      }
    }
  }

  await page.goto(`${webUrl}${route}?view=saved`);
  await page.getByRole("button", { name: "Abrir opciones de sesión" }).click();
  await page.getByRole("button", { name: "Cerrar sesión" }).click();
  await page.waitForURL("**/login?reason=logged_out");
  await signIn(page, webUrl, alumni.email);
  await page.goto(`${webUrl}${route}?view=saved`);
  await page.getByText("No hay oportunidades guardadas en esta vista").waitFor();
  await page.goto(`${webUrl}${route}/${selected.id}`);
  await page.getByRole("heading", { name: selected.title, level: 1 }).waitFor();
  await prisma.user.update({ where: { id: alumni.id }, data: { authVersion: { increment: 1 } } });
  await page.reload();
  await page.waitForURL("**/login?reason=revoked");
  assert.deepEqual(errors, []);
  console.log("[M05.1 E2E] Catálogo, filtros, paginación, recomendaciones, detalle, guardadas, roles, revocación, teclado y 40 combinaciones visuales aprobadas.");
}

runM02a(verifyVacancies, { dashboardOnly: true }).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
