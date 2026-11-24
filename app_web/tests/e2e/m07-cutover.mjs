import assert from "node:assert/strict";
import { createReadStream } from "node:fs";
import fs from "node:fs/promises";
import http from "node:http";
import https from "node:https";
import crypto from "node:crypto";
import path from "node:path";

export const origin = "https://127.0.0.1:3048";

export async function readTestCertificate() {
  const directory = process.env.UAM_M07_CUTOVER_TLS_DIR;
  assert(directory, "Indica el directorio del certificado HTTPS desechable.");
  const [key, cert] = await Promise.all([
    fs.readFile(path.join(directory, "key.pem")),
    fs.readFile(path.join(directory, "cert.pem")),
  ]);
  const publicKey = new crypto.X509Certificate(cert).publicKey.export({ type: "spki", format: "der" });
  return { key, cert, pin: crypto.createHash("sha256").update(publicKey).digest("base64") };
}
const password = "PassTest123!";
const mime = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript",
  ".mjs": "application/javascript",
  ".wasm": "application/wasm",
  ".json": "application/json",
  ".css": "text/css",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".webp": "image/webp",
  ".ttf": "font/ttf",
  ".otf": "font/otf",
};

function flutterRoute(url) {
  const catalog = { "/student-vacancies": "vacancies", "/student-applications": "apps", "/student-profile": "profile" };
  if (catalog[url.pathname]) {
    const query = url.searchParams;
    query.set("tab", catalog[url.pathname]);
    for (const [current, legacy] of [["opportunityType", "type"], ["publishedWithinDays", "published"]]) {
      const value = query.get(current);
      if (value) query.set(legacy, value);
      query.delete(current);
    }
    return `/student-dashboard?${query}`;
  }
  for (const [pattern, legacy] of [
    [/^\/student-vacancies\/compare$/, "/student-job-compare"],
    [/^\/student-vacancies\/companies\/([^/]+)$/, "/student-company/$1"],
    [/^\/student-vacancies\/([^/]+)$/, "/student-job-detail/$1"],
    [/^\/student-applications\/([^/]+)$/, "/student-application-detail/$1"],
    [/^\/company-vacancies\/new$/, "/create-vacancy"],
  ]) {
    if (pattern.test(url.pathname)) return url.pathname.replace(pattern, legacy) + url.search;
  }
  const legacyPage = /^\/(?:login|company-login|welcome|student-[\w/-]+|company-[\w/-]+|create-vacancy)$/;
  return legacyPage.test(url.pathname) ? url.pathname + url.search : null;
}

export function flutterUrl(route) {
  return `${origin}/#${route}`;
}

function flutterPath(url) {
  return url.hash.slice(1).split("?")[0];
}

export async function startProxy(flutterDir, webUrl, apiUrl, tls) {
  const root = await fs.realpath(flutterDir);
  await fs.access(path.join(root, "flutter_bootstrap.js"));
  let client = "flutter";
  const server = https.createServer(tls, async (req, res) => {
    try {
      const requestUrl = new URL(req.url, origin);
      const isApi = requestUrl.pathname.startsWith("/api/");
      if (isApi || client === "next") {
        const upstream = new URL(isApi ? apiUrl : webUrl);
        const forwarded = http.request({
          hostname: upstream.hostname, port: upstream.port, path: req.url, method: req.method,
          headers: { ...req.headers, "x-forwarded-host": new URL(origin).host },
        }, (response) => {
          if (res.destroyed) {
            response.destroy();
            return;
          }
          res.writeHead(response.statusCode, { ...response.headers, "cache-control": "no-store" });
          response.on("error", () => res.destroy());
          response.pipe(res);
        });
        forwarded.on("error", () => {
          if (res.destroyed) return;
          if (res.headersSent) res.destroy();
          else res.writeHead(502).end("Servicio local de prueba no disponible");
        });
        res.once("close", () => forwarded.destroy());
        req.pipe(forwarded);
        return;
      }
      const translated = flutterRoute(requestUrl);
      if (translated) {
        res.writeHead(307, { location: `/#${translated}`, "cache-control": "no-store" }).end();
        return;
      }
      const filename = decodeURIComponent(requestUrl.pathname);
      const target = filename === "/" || !path.extname(filename)
        ? path.join(root, "index.html") : path.resolve(root, `.${filename}`);
      const relative = path.relative(root, target);
      if (!relative || relative.startsWith("..") || path.isAbsolute(relative)) {
        res.writeHead(404).end();
        return;
      }
      const info = await fs.stat(target);
      if (!info.isFile()) { res.writeHead(404).end(); return; }
      res.writeHead(200, {
        "content-type": mime[path.extname(target)] ?? "application/octet-stream",
        "content-length": info.size,
        "cache-control": "no-store",
      });
      createReadStream(target).pipe(res);
    } catch {
      res.writeHead(404).end();
    }
  });
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(3048, "127.0.0.1", resolve);
  });
  return {
    select(next) { client = next; },
    async close() {
      server.closeAllConnections();
      await new Promise((resolve) => server.close(resolve));
    },
  };
}

export async function flutterSemantics(page) {
  const placeholder = page.locator("flt-semantics-placeholder");
  await placeholder.or(page.locator("flt-semantics").first()).first().waitFor({ state: "attached" });
  if (await placeholder.count()) {
    await placeholder.evaluate((element) => element.click());
  }
  await page.locator("flt-semantics").first().waitFor({ state: "attached" });
}



async function flutterDirectLogin(page, account, company) {
  await page.goto(flutterUrl(company ? "/company-login" : "/login"));
  await flutterSemantics(page);
  for (const [label, value] of [[/correo/i, account.email], [/contraseña/i, password]]) {
    const field = page.getByRole("textbox", { name: label });
    // Flutter activa su editor DOM al recibir los primeros eventos de teclado.
    await field.pressSequentially("inicio", { delay: 70 });
    await page.keyboard.press("Control+A");
    await page.keyboard.press("Backspace");
    await page.keyboard.type(value, { delay: 45 });
  }
  const auth = page.waitForResponse((response) => new URL(response.url()).pathname === "/api/auth/login");
  await page.getByRole("group").getByRole("button", { name: /^Iniciar sesión$/i }).click();
  assert.equal((await auth).status(), 200);
  await page.waitForURL((url) => flutterPath(url) === (company ? "/company-dashboard" : "/student-dashboard"));
}

export async function nextLogin(page, user, company = false) {
  await page.goto(`${origin}${company ? "/company-login" : "/login"}`);
  await page.getByLabel("Correo electrónico", { exact: true }).fill(user.email);
  await page.getByLabel("Contraseña", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Iniciar sesión" }).click();
  await page.waitForURL(company ? "**/company-dashboard" : "**/student-dashboard");
}

export async function expectFlutterText(page, text) {
  await flutterSemantics(page);
  await page.waitForFunction((value) => Array.from(document.querySelectorAll("flt-semantics"))
    .some((el) => el.getAttribute("aria-label")?.includes(value) || el.textContent?.includes(value)), text);
}

async function documentBody(page, pendingClick, endpoint, cv) {
  const response = page.waitForResponse((res) => new URL(res.url()).pathname.endsWith(endpoint) && res.request().method() === "GET");
  const download = page.waitForEvent("download");
  const [, result, file] = await Promise.all([pendingClick(), response, download]);
  assert.equal(result.status(), 200);
  assert.match(result.headers()["content-type"], /^application\/pdf/);
  const contents = await fs.readFile(await file.path());
  assert.equal(crypto.createHash("sha256").update(contents).digest("hex"), crypto.createHash("sha256").update(cv).digest("hex"));
}

export async function verifyCutover({ context, prisma, student, company, data, webUrl, apiUrl, output, flutterDir, cv, tls, clockFile }) {
  const proxy = await startProxy(flutterDir, webUrl, apiUrl, tls);
  const page = await context.newPage();
  const companyPage = await context.newPage();
  const completed = [];
  const record = (label) => {
    completed.push(label);
    console.log(`[M07] OK ${label}`);
  };
  for (const p of [page, companyPage]) p.setDefaultTimeout(12_000);
  let active = page;
  try {
    const jobPath = `/student-job-detail/${data.job.id}`;
    const applicationPath = `/student-application-detail/${data.application.id}`;
    const studentDocument = `/participants/applications/${data.application.id}/cv`;
    const participantDocument = `/participants/applications/${data.application.id}/documents/${data.document.id}`;
    const companyDocument = `/company/applications/${data.application.id}/cv`;
    assert.equal((await page.request.get(`${apiUrl}${studentDocument}`)).status(), 401);
    assert.equal((await page.request.get(`${apiUrl}${companyDocument}`)).status(), 401);
    assert.equal((await page.goto(`${origin}/flutter_bootstrap.js`)).status(), 200);
    assert.equal((await page.request.get(`${webUrl}/role-selection`)).status(), 200);

    proxy.select("next");
    await nextLogin(page, student);
    proxy.select("flutter");
    await page.goto(flutterUrl(jobPath));
    await expectFlutterText(page, data.job.title);
    await page.goto(flutterUrl(applicationPath));
    await expectFlutterText(page, data.job.title);
    await documentBody(page, () => page.getByRole("button", { name: /Descargar CV/i }).click(), studentDocument, cv);
    record("Inicio de sesión del participante en Next.js; Flutter Web recupera la sesión y abre vacante, postulación y CV privado");

    proxy.select("next");
    await page.goto(`${origin}/student-dashboard?tab=vacancies&view=explore&type=VACANCY&published=7&x=ignorar`);
    await page.waitForURL((url) => url.pathname === "/student-vacancies" &&
      url.searchParams.get("opportunityType") === "VACANCY" && url.searchParams.get("publishedWithinDays") === "7" &&
      !url.searchParams.has("x"));
    await page.goto(`${origin}/app/#/student-job-compare?ids=${data.job.id},${data.otherJob.id}`);
    await page.getByRole("heading", { name: data.job.title, exact: true }).waitFor();
    await page.getByRole("heading", { name: data.otherJob.title, exact: true }).waitFor();
    await page.getByRole("link", { name: `Ver vacante: ${data.job.title}` }).click();
    await page.getByRole("link", { name: "Volver a la comparación" }).click();
    await page.getByRole("heading", { name: data.otherJob.title, exact: true }).waitFor();
    await page.goto(`${origin}/student-job-compare?ids=${data.job.id},${data.job.id}`);
    await page.getByText("Selecciona dos oportunidades", { exact: true }).waitFor();
    await page.goto(`${origin}/student-job-compare?ids=${data.job.id},00000000-0000-0000-0000-000000000000`);
    await page.getByRole("heading", { name: "Vacante no disponible" }).waitFor();
    await page.goto(`${origin}/student-profile-experience-projects/new`);
    await page.getByRole("heading", { name: "Agrega un proyecto" }).waitFor();
    await page.goto(`${origin}/student-profile-experience-projects/c000000000000000000000000/edit`);
    await page.getByText("Registro no encontrado", { exact: true }).waitFor();
    record("Next.js restaura sesión D02, filtros, comparador con ida y retorno, y formulario de proyectos");

    await page.goto(`${origin}${jobPath}`);
    const saved = page.getByRole("button", { name: `Guardar ${data.job.title}` });
    await saved.click();
    await saved.and(page.locator('[aria-pressed="true"]')).waitFor();
    await page.goto(`${origin}${applicationPath}`);
    await page.getByRole("button", { name: /Descargar CV/i }).waitFor();
    await documentBody(page, () => page.getByRole("button", { name: /Descargar CV/i }).click(), participantDocument, cv);
    const applicationUrl = page.url();
    const newTab = await context.newPage();
    try {
      await newTab.goto(applicationUrl);
      await newTab.waitForURL("**/login");
    } finally {
      await newTab.close();
    }

    proxy.select("flutter");
    await page.goto(applicationUrl);
    await page.waitForURL((url) => flutterPath(url) === applicationPath);
    await expectFlutterText(page, data.job.title);
    await documentBody(page, () => page.getByRole("button", { name: /Descargar CV/i }).click(), studentDocument, cv);
    await page.goto(`${origin}/student-vacancies?view=saved`);
    await expectFlutterText(page, data.job.title);
    record("Reversión conserva sesión, marcador guardado en Next.js, postulación y bytes del CV; pestaña nueva aislada");

    active = companyPage;
    proxy.select("next");
    await nextLogin(companyPage, company, true);
    proxy.select("flutter");
    const companyJob = `/company-vacancies/${data.job.id}`;
    const compare = `${companyJob}/compare?ids=${data.application.id},${data.secondApplication.id}`;
    const notice = `/company-notifications/${data.notifApplicant.id}`;
    await companyPage.goto(flutterUrl(`${companyJob}/preview`));
    await expectFlutterText(companyPage, data.job.title);
    proxy.select("next");
    await companyPage.goto(`${origin}/company-vacancy-preview?jobId=${data.job.id}`);
    await companyPage.waitForURL(`**${companyJob}/preview`);
    await companyPage.getByText(data.job.title, { exact: true }).waitFor();
    assert.equal(await companyPage.getByRole("button", { name: "Guardar borrador" }).count(), 0);
    await companyPage.route(`**/api/notifications/${data.notifApplicant.id}`, (route) => route.abort("failed"), { times: 1 });
    await companyPage.goto(`${origin}/app${notice}`);
    const retryNotice = companyPage.getByRole("alert").filter({ hasText: "No pudimos cargar el aviso" });
    await retryNotice.getByRole("button", { name: "Reintentar" }).press("Enter");
    await companyPage.getByText(data.notifApplicant.message, { exact: true }).waitFor();
    await companyPage.getByRole("link", { name: "Abrir recurso" }).click();
    await companyPage.waitForURL(`**/applicants/${data.application.id}`);
    await companyPage.goto(`${origin}${compare}`);
    const table = companyPage.getByRole("table", { name: "Datos de las candidaturas seleccionadas" });
    await table.getByRole("columnheader", { name: "Daniel Castillo" }).waitFor();
    await documentBody(companyPage, () => table.getByRole("button", { name: "Descargar CV de Sofía Mendoza" }).click(), companyDocument, cv);
    await companyPage.goto(`${origin}${companyJob}/compare?ids=${data.application.id},00000000-0000-0000-0000-000000000000`);
    await companyPage.getByText("Algunas postulaciones del enlace no están disponibles", { exact: false }).waitFor();
    await companyPage.goto(`${origin}${compare}`);
    proxy.select("flutter");
    await companyPage.reload();
    await expectFlutterText(companyPage, "Daniel Castillo");
    await companyPage.goto(`${origin}${notice}`);
    await expectFlutterText(companyPage, data.notifApplicant.message);
    record("Empresa conserva vista previa, comparador, notificación y expediente al alternar clientes; CV autorizado");

    proxy.select("next");
    await companyPage.goto(`${origin}/company-settings`);
    await companyPage.getByRole("button", { name: /^Cerrar sesión$/i }).click();
    const dialog = companyPage.getByRole("dialog");
    if (await dialog.isVisible()) await dialog.getByRole("button", { name: /^Cerrar sesión$/i }).click();
    await companyPage.waitForURL((url) => ["/company-login", "/role-selection", "/welcome"].includes(url.pathname));
    proxy.select("flutter");
    await companyPage.goto(`${origin}${notice}`);
    await companyPage.waitForURL((url) => flutterPath(url) === "/company-login");
    proxy.select("next");
    await nextLogin(companyPage, data.otherCompany, true);
    await companyPage.goto(`${origin}${notice}`);
    await companyPage.getByText("Aviso no disponible", { exact: true }).waitFor();
    assert.equal(await companyPage.getByText(data.notifApplicant.message, { exact: true }).count(), 0);
    await companyPage.goto(`${origin}${compare}`);
    await companyPage.getByText("No pudimos cargar las postulaciones", { exact: true }).waitFor();
    await companyPage.goto(`${origin}${companyJob}/preview`);
    await companyPage.getByText("Oportunidad no encontrada", { exact: true }).waitFor();
    record("Cierre de sesión y cambio de empresa bloquean aviso, vacante y candidaturas de la cuenta anterior");

    await prisma.user.update({ where: { id: data.otherCompany.id }, data: { authVersion: { increment: 1 } } });
    proxy.select("flutter");
    await companyPage.goto(`${origin}${notice}`);
    await companyPage.waitForURL((url) => flutterPath(url) === "/company-login");
    proxy.select("next");
    await companyPage.goto(`${origin}${notice}`);
    await companyPage.waitForURL((url) => url.pathname === "/company-login");
    record("Revocación en PostgreSQL de prueba invalida sesión en el cliente que recibe la reversión");

    active = page;
    assert.equal(await page.evaluate(() => sessionStorage.getItem("uam.session.v2") !== null), true);
    await fs.writeFile(clockFile, "");
    proxy.select("flutter");
    const expiredMe = page.waitForResponse((response) => new URL(response.url()).pathname === "/api/auth/me");
    await page.goto(`${origin}${applicationPath}`);
    assert.equal((await expiredMe).status(), 401);
    await page.waitForURL((url) => flutterPath(url) === "/login");
    assert.equal(await page.evaluate(() => sessionStorage.getItem("uam.session.v2") === null), true);
    proxy.select("next");
    await page.goto(`${origin}${applicationPath}`);
    await page.waitForURL((url) => url.pathname === "/login");
    record("Flutter descarta el JWT tras vencer en el reloj del backend aislado; Next.js exige volver a iniciar sesión");
    await fs.rm(clockFile);
    if (process.env.UAM_M07_NATIVE_LOGIN_SMOKE === "1") {
      proxy.select("flutter");
      for (const [account, isCompany] of [[student, false], [company, true]]) {
        const signInPage = await context.newPage();
        signInPage.setDefaultTimeout(8_000);
        try {
          await flutterDirectLogin(signInPage, account, isCompany);
        } catch (error) {
          const tree = await signInPage.locator("body").ariaSnapshot().catch(() => "");
          throw new Error(tree.replaceAll(password, "[redactado]"), { cause: error });
        } finally {
          await signInPage.close();
        }
      }
      record("Flutter Web inicia una sesión nueva desde sus formularios, con los dos roles");
    }

    await Promise.all([
      fs.rm(path.join(output, "fallo.txt"), { force: true }),
      fs.rm(path.join(output, "fallo.png"), { force: true }),
    ]);
  } catch (error) {
    await active.screenshot({ path: path.join(output, "fallo.png"), fullPage: true }).catch(() => {});
    const snapshot = await active.locator("body").ariaSnapshot({ timeout: 3000 }).catch(() => "");
    await fs.writeFile(path.join(output, "fallo.txt"), `${active.url()}\n${String(error)}\n${snapshot.replaceAll(password, "[redactado]")}`);
    await fs.writeFile(path.join(output, "resultado.json"), JSON.stringify({ status: "FAIL", origin, apiUrl, completed }, null, 2));
    throw error;
  } finally {
    await Promise.all([page.close(), companyPage.close()]);
    await proxy.close();
  }
  await fs.writeFile(path.join(output, "resultado.json"), JSON.stringify({ status: "PASS", origin, apiUrl, completed }, null, 2));
}
