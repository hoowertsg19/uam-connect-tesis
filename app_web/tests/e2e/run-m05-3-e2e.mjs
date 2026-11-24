import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { runM02a } from "./run-m02a-e2e.mjs";

const requireBackend = createRequire(new URL("../../../backend_api/package.json", import.meta.url));
const makePdf = requireBackend("./tests/corePdfFixture");
const { makeCvFixtures } = requireBackend("./tests/cvFormatFixtures");
const route = "/student-profile";
const api = "http://127.0.0.1:5059/api";
const output = path.resolve("output/playwright/m05-3");
const storage = fs.mkdtempSync(path.join(os.tmpdir(), "uam-m053-cv-"));
process.env.CV_LOCAL_DIR = storage;
process.env.CV_STORAGE_DRIVER = "local";

async function login(page, webUrl, user) {
  await page.goto(`${webUrl}/login`);
  await page.getByLabel("Correo electrónico", { exact: true }).fill(user.email);
  await page.getByLabel("Contraseña", { exact: true }).fill("PassTest123!");
  await page.getByRole("button", { name: "Iniciar sesión" }).click();
  await page.waitForURL("**/student-dashboard");
}

async function token(context, user) {
  const response = await context.request.post(`${api}/auth/login`, { data: { email: user.email, password: "PassTest123!" } });
  assert.equal(response.status(), 200);
  return (await response.json()).data.token;
}

async function bind(page, token) {
  await page.addInitScript((jwt) => {
    const binding = "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";
    window.name = `uam.session.v2:${binding}`;
    sessionStorage.setItem("uam.session.v2", JSON.stringify({ v: 2, binding, jwt }));
  }, token);
}

async function visuals(page, webUrl) {
  const device = await page.context().newCDPSession(page);
  try {
    for (const [name, suffix] of [["perfil", ""], ["edicion", "/edit"], ["completitud", "/completion"], ["proyectos", "/experience"], ["formulario", "/experience?new=project"]]) {
      await page.goto(`${webUrl}${route}${suffix}`);
      await page.getByRole("heading", { level: 1 }).waitFor();
      await page.evaluate(() => document.fonts.ready);
      for (const [width, height] of [[320, 700], [390, 844], [768, 1024], [1024, 768], [1440, 900]]) {
        for (const zoom of [1, 2]) {
          await page.setViewportSize({ width: width / zoom, height: height / zoom });
          await device.send("Emulation.setDeviceMetricsOverride", {
            width: width / zoom, height: height / zoom, deviceScaleFactor: zoom, mobile: false,
          });
          const layout = await page.evaluate(() => {
            const viewport = document.documentElement.clientWidth;
            const clipped = [...document.querySelectorAll("main a, main input, main button, main textarea, main select")].some((control) => {
              const box = control.getBoundingClientRect();
              return box.width > 0 && (box.left < -1 || box.right > viewport + 1);
            });
            return { overflow: document.documentElement.scrollWidth - viewport, clipped };
          });
          assert.deepEqual(layout, { overflow: 0, clipped: false }, `${name} ${width}×${height} ${zoom * 100}%`);
          if ((width === 320 || width === 1440) && zoom === 1) {
            await page.screenshot({ path: path.join(output, `${name}-${width}.png`), fullPage: true });
          }
        }
      }
    }
  } finally {
    await device.send("Emulation.clearDeviceMetricsOverride");
    await device.detach();
    await page.setViewportSize({ width: 1440, height: 900 });
  }
}

async function verifyProfile({ context, prisma, student, company, webUrl }) {
  fs.mkdirSync(output, { recursive: true });
  const now = new Date();
  const [alumni, admin] = await Promise.all([
    prisma.user.create({ data: {
      email: "m053.alumni@example.test", passwordHash: student.passwordHash, role: "ALUMNI",
      approvalStatus: "APPROVED", verifiedAt: now, emailVerifiedAt: now,
      studentProfile: { create: { cif: "20269927", firstName: "Andrea", lastName: "Prueba", major: "Ingeniería en Sistemas", registrationReviewedAt: now } },
    } }),
    prisma.user.create({ data: {
      email: "m053.admin@example.test", passwordHash: student.passwordHash, role: "ADMIN",
      approvalStatus: "APPROVED", verifiedAt: now, emailVerifiedAt: now,
    } }),
  ]);

  const download = `${api}/profile/student/cv/download`;
  assert.equal((await context.request.get(download)).status(), 401);
  const anonymous = await context.newPage();
  await anonymous.goto(`${webUrl}${route}`);
  await anonymous.waitForURL("**/login");
  await anonymous.close();
  for (const user of [company, admin]) {
    const jwt = await token(context, user);
    assert.equal((await context.request.get(download, { headers: { Authorization: `Bearer ${jwt}` } })).status(), 403);
    const denied = await context.newPage();
    await bind(denied, jwt);
    await denied.goto(`${webUrl}${route}`);
    await denied.waitForURL("**/route-denied?required=participant");
    await denied.close();
  }

  const page = await context.newPage();
  const pageErrors = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  await page.emulateMedia({ reducedMotion: "reduce" });
  await login(page, webUrl, student);
  await page.goto(`${webUrl}${route}`);
  await page.getByRole("heading", { name: "Tu historia profesional" }).waitFor();
  await page.getByText("Aún no tienes un CV cargado.").waitFor();
  const photo = page.getByRole("button", { name: "Añadir foto" });
  await photo.focus();
  await page.keyboard.press("Enter");
  const photoDialog = page.getByRole("dialog", { name: "Selecciona tu foto de perfil" });
  await photoDialog.getByLabel("Archivo de imagen").setInputFiles({ name: "foto.png", mimeType: "image/png", buffer: Buffer.from("no es una imagen") });
  await photoDialog.getByRole("button", { name: "Guardar archivo" }).click();
  await photoDialog.getByText("Selecciona una imagen PNG o JPEG válida.").waitFor();
  await page.keyboard.press("Escape");
  await photoDialog.waitFor({ state: "hidden" });
  await page.waitForFunction(() => document.activeElement?.textContent?.trim() === "Añadir foto");
  await page.getByRole("link", { name: "Editar perfil" }).click();
  const summary = page.getByLabel("Resumen profesional");
  await summary.fill("Perfil sintético para las pruebas de integración.");
  await page.getByLabel("Departamento").selectOption("Managua");
  await page.getByLabel("Disponibilidad").selectOption("Flexible");
  await page.getByLabel("Inglés").selectOption("ADVANCED");
  await page.route("**/api/profile/student", (request) => request.abort(), { times: 1 });
  await page.getByRole("button", { name: "Guardar cambios" }).click();
  await page.locator("main").getByRole("alert").waitFor();
  assert.equal(await summary.inputValue(), "Perfil sintético para las pruebas de integración.");
  await page.getByRole("button", { name: "Guardar cambios" }).click();
  await page.getByText("Perfil actualizado correctamente.").waitFor();
  await page.reload();
  assert.equal(await summary.inputValue(), "Perfil sintético para las pruebas de integración.");
  assert.equal(await page.getByLabel("Inglés").inputValue(), "ADVANCED");
  assert.equal(await prisma.studentProfile.findUnique({ where: { userId: student.id } }).then((value) => value.major), "Ingeniería en Sistemas");

  await page.goto(`${webUrl}${route}/experience`);
  await page.getByText("Aún no tienes experiencias ni proyectos").waitFor();
  for (const [label, title] of [["Agregar experiencia", "Experiencia sintética"], ["Agregar proyecto", "Proyecto sintético"]]) {
    await page.getByRole("link", { name: label }).click();
    await page.getByRole("button", { name: "Guardar registro" }).click();
    const titleInput = page.locator('input[name="title"]');
    await page.waitForFunction(() => document.activeElement?.getAttribute("name") === "title");
    assert.equal(await titleInput.getAttribute("aria-invalid"), "true");
    await titleInput.fill(title);
    await page.getByLabel("Organización o institución").fill("Organización de prueba");
    await page.getByLabel("Fecha de inicio").fill("2024-01-01");
    await page.getByLabel("Fecha de finalización").fill("2023-12-31");
    await page.getByLabel("Descripción", { exact: true }).fill("Registro de prueba.");
    await page.getByRole("button", { name: "Guardar registro" }).click();
    await page.getByText("La fecha final debe ser igual o posterior al inicio.").waitFor();
    await page.getByLabel("Continúa actualmente").check();
    await page.getByLabel("Enlace", { exact: true }).fill("https://example.test/proyecto");
    await page.getByRole("button", { name: "Guardar registro" }).click();
    await page.getByRole("heading", { name: title }).waitFor();
    await page.getByRole("link", { name: `Editar ${title}` }).click();
    await page.locator('input[name="title"]').fill(`${title} actualizado`);
    await page.getByRole("button", { name: "Guardar registro" }).click();
    await page.getByRole("heading", { name: `${title} actualizado` }).waitFor();
    if (label === "Agregar experiencia") {
      await page.getByRole("button", { name: `Eliminar ${title} actualizado` }).click();
      const dialog = page.getByRole("dialog", { name: "¿Eliminar este registro?" });
      await dialog.getByRole("button", { name: "Confirmar eliminación" }).click();
      await page.getByText("Registro eliminado correctamente.").waitFor();
    }
  }
  await page.reload();
  await page.getByRole("heading", { name: "Proyecto sintético actualizado" }).waitFor();

  const firstPdf = makePdf();
  // Cambia el contenido con la misma longitud para conservar los offsets xref.
  const secondPdf = Buffer.from(firstPdf.toString().replace("612 792", "600 792"));
  assert.notDeepEqual(firstPdf, secondPdf);
  await page.goto(`${webUrl}${route}`);
  await page.getByRole("button", { name: "Subir CV" }).click();
  const upload = page.getByRole("dialog", { name: "Actualiza tu CV privado" });
  await upload.getByLabel("Archivo de CV").setInputFiles({ name: "invalido.pdf", mimeType: "application/pdf", buffer: Buffer.from("no es PDF") });
  await upload.getByRole("button", { name: "Guardar archivo" }).click();
  await upload.getByRole("alert").filter({ hasText: "El contenido del archivo no coincide con su formato." }).waitFor();
  const studentToken = await token(context, student);
  const headers = { Authorization: `Bearer ${studentToken}` };
  assert.equal((await context.request.post(`${api}/profile/student/cv`, { headers,
    multipart: { cv: { name: "invalido.pdf", mimeType: "application/pdf", buffer: Buffer.from("falso") } },
  })).status(), 400);
  await upload.getByLabel("Archivo de CV").setInputFiles({ name: "cv-sintetico.pdf", mimeType: "application/pdf", buffer: firstPdf });
  await upload.getByRole("button", { name: "Guardar archivo" }).click();
  await page.getByText("CV guardado correctamente.").waitFor();
  await page.getByRole("button", { name: "Reemplazar CV" }).click();
  await upload.getByLabel("Archivo de CV").setInputFiles({ name: "cv-sintetico-v2.pdf", mimeType: "application/pdf", buffer: secondPdf });
  await upload.getByRole("button", { name: "Guardar archivo" }).click();
  await page.getByText("cv-sintetico-v2.pdf").waitFor();
  await page.reload();
  await page.getByText("cv-sintetico-v2.pdf").waitFor();
  const downloadEvent = page.waitForEvent("download");
  await page.getByRole("button", { name: "Descargar mi CV" }).click();
  const file = await downloadEvent;
  assert.equal(file.suggestedFilename(), "cv-sintetico-v2.pdf");
  const chunks = [];
  for await (const chunk of await file.createReadStream()) chunks.push(chunk);
  assert.deepEqual(Buffer.concat(chunks), secondPdf);
  for (const [name, mimeType, buffer] of (await makeCvFixtures()).slice(1)) {
    await page.getByRole("button", { name: "Reemplazar CV" }).click();
    const picker = upload.getByLabel("Archivo de CV");
    assert.match(await picker.getAttribute("accept"), /\.docx.*\.jpeg.*\.png/);
    await picker.setInputFiles({ name, mimeType, buffer });
    await upload.getByRole("button", { name: "Guardar archivo" }).click();
    await page.getByText(name, { exact: true }).waitFor();
    if (mimeType.startsWith("image/")) {
      await page.getByRole("button", { name: "Ver imagen" }).click();
      const preview = page.getByRole("img", { name: "Vista previa de tu CV" });
      await preview.waitFor();
      assert.match(await preview.getAttribute("src"), /^blob:/);
      await page.getByRole("button", { name: "Cerrar vista previa" }).click();
      await preview.waitFor({ state: "detached" });
    }
    const pendingDownload = page.waitForEvent("download");
    await page.getByRole("button", { name: "Descargar mi CV" }).click();
    const saved = await pendingDownload;
    assert.equal(saved.suggestedFilename(), name);
    const received = [];
    for await (const chunk of await saved.createReadStream()) received.push(chunk);
    assert.deepEqual(Buffer.concat(received), buffer);
  }
  const downloaded = await context.request.get(download, { headers });
  assert.match(downloaded.headers()["cache-control"], /no-store/);
  const alumniToken = await token(context, alumni);
  assert.equal((await context.request.get(`${download}?userId=${student.id}`, { headers: { Authorization: `Bearer ${alumniToken}` } })).status(), 404);

  await page.goto(`${webUrl}/student-dashboard`);
  await page.getByRole("progressbar", { name: "Completitud del perfil" }).waitFor();
  await page.waitForFunction(() => document.querySelector("progress")?.value === 85);
  await visuals(page, webUrl);

  await page.goto(`${webUrl}${route}/experience`);
  await page.getByRole("button", { name: "Eliminar Proyecto sintético actualizado" }).click();
  await page.getByRole("button", { name: "Confirmar eliminación" }).click();
  await page.getByText("Aún no tienes experiencias ni proyectos").waitFor();
  await page.reload();
  await page.getByText("Aún no tienes experiencias ni proyectos").waitFor();

  await page.getByRole("button", { name: "Abrir opciones de sesión" }).click();
  await page.getByRole("button", { name: "Cerrar sesión" }).click();
  await page.waitForURL("**/login?reason=logged_out");
  await login(page, webUrl, alumni);
  await page.goto(`${webUrl}${route}`);
  await page.getByRole("heading", { name: "Andrea Prueba" }).waitFor();
  await page.getByText("Aún no tienes un CV cargado.").waitFor();
  assert.equal(await page.getByRole("button", { name: "Descargar mi CV" }).count(), 0);

  const expired = await context.newPage();
  const header = Buffer.from('{"alg":"HS256","typ":"JWT"}').toString("base64url");
  const payload = Buffer.from(JSON.stringify({ userId: "expired", role: "STUDENT", authVersion: 0, exp: Math.floor(Date.now() / 1000) - 600 })).toString("base64url");
  await bind(expired, `${header}.${payload}.expiredsig`);
  await expired.goto(`${webUrl}${route}`);
  await expired.waitForURL("**/login?reason=expired");
  assert.deepEqual(pageErrors, []);
  console.log("[M05.3 E2E] Perfil, CRUD, descarga privada, roles y 50 combinaciones responsive aprobadas.");
}

try {
  await runM02a(verifyProfile, { dashboardOnly: true });
} finally {
  if (path.dirname(storage) === path.resolve(os.tmpdir()) && path.basename(storage).startsWith("uam-m053-cv-")) {
    fs.rmSync(storage, { recursive: true, force: true });
  }
}
