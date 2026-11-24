import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { activity, enterprise, lab, origins, output, password, person, recommendation } from "./m04-lab.mjs";

const widths = [[320, 800], [390, 844], [768, 1024], [1024, 768], [1440, 960]];
const tracks = ["next", "flutter"];
const screens = { role: "/role-selection", login: "/login", company: "/company-login", dashboard: "/student-dashboard" };
const routeUrl = (track, route) => origins[track] + (track === "flutter" ? "/#" : "") + route;
const routePath = (url) => url.hash.startsWith("#/") ? url.hash.slice(1).split("?")[0] : url.pathname;
const stats = [];
const qa = [];
const viewport = { width: 1440, height: 960 };
const capturePath = (...segments) => path.join(output, ...segments);

async function setupContext(browser, options = {}) {
  const context = await browser.newContext({ viewport, deviceScaleFactor: 1, reducedMotion: "reduce", ...options });
  await context.addInitScript(() => {
    window.m04Timing = { cls: 0, lcp: null, events: [], canvasFrame: null };
    addEventListener("flutter-first-frame", () => { window.m04Timing.canvasFrame = performance.now(); }, { once: true });
    const observe = (type, callback, extra) => {
      try { new PerformanceObserver((list) => list.getEntries().forEach(callback)).observe({ type, buffered: true, ...extra }); } catch {}
    };
    observe("largest-contentful-paint", (entry) => { window.m04Timing.lcp = { ms: entry.startTime, tag: entry.element?.tagName ?? null }; });
    observe("layout-shift", (entry) => { if (!entry.hadRecentInput) window.m04Timing.cls += entry.value; });
    observe("event", (entry) => { window.m04Timing.events.push({ duration: entry.duration, id: entry.interactionId }); }, { durationThreshold: 16 });
  });
  return context;
}

async function semantics(page, track) {
  if (track !== "flutter") return;
  await page.locator("#uam-boot").waitFor({ state: "detached", timeout: 25000 });
  const placeholder = page.locator("flt-semantics-placeholder");
  if (await placeholder.count()) await placeholder.evaluate((node) => node.click(), undefined, { timeout: 2000 });
}

function roleChoice(page, track, company = false) {
  const label = company ? /Entrar como empresa|Empresa/i : /Entrar como participante|Participante UAM|Soy participante/i;
  return track === "next" ? page.getByRole("link", { name: label }).first() : page.getByRole("button", { name: label }).first();
}

async function go(page, track, screen) {
  if (track === "flutter" && new URL(page.url()).origin === origins.flutter) await page.goto("about:blank");
  await page.goto(routeUrl(track, screens[screen]), { waitUntil: "commit" });
  await semantics(page, track);
}

const emailField = (page) => page.getByRole("textbox", { name: /Correo electr[oó]nico|Correo institucional/i }).first();
const passwordField = (page) => page.getByRole("textbox", { name: /Contraseña/i }).first();
const loginButton = (page) => page.getByRole("button", { name: /^Iniciar sesi[oó]n/i }).last();

async function authenticate(page, track, isCompany = false, beforeSubmit = () => {}) {
  const email = isCompany ? enterprise.email : person.email;
  const input = emailField(page);
  await input.waitFor({ timeout: 12000 });
  const secret = track === "next" ? page.locator("input[type=password]") : passwordField(page);
  if (track === "next") {
    await input.fill(email);
    await secret.fill(password);
  } else {
    await input.click();
    const editor = page.locator("input").and(page.locator(":focus"));
    await editor.fill(email);
    await secret.click();
    await editor.fill(password);
    assert.equal(await editor.inputValue(), password);
  }
  beforeSubmit();
  const response = page.waitForResponse((res) => new URL(res.url()).pathname === "/api/auth/login" && res.request().method() === "POST");
  const [loginResponse] = await Promise.all([response, loginButton(page).click()]);
  if (!loginResponse.ok()) {
    const sent = loginResponse.request().postDataJSON();
    throw new Error(`Login ${loginResponse.status()}, correo coincide: ${sent?.email === email}, clave coincide: ${sent?.password === password}`);
  }
  await page.waitForURL((url) => routePath(url) === (isCompany ? "/company-dashboard" : "/student-dashboard"));
}

function textNode(page, phrase) {
  return page.getByText(phrase, { exact: false }).first();
}

function dashboardMarker(page, track) {
  return track === "next" ? page.getByRole("heading", { name: recommendation }) : page.getByRole("group", { name: new RegExp(recommendation, "i") });
}

async function waitDashboard(page, track) {
  await dashboardMarker(page, track).waitFor({ timeout: 15000 });
  await (track === "flutter" ? page.getByRole("button", { name: new RegExp(activity, "i") }).first() : textNode(page, activity)).waitFor({ timeout: 12000 });
}

async function pageSample(page) {
  return page.evaluate(() => {
    const nav = performance.getEntriesByType("navigation")[0];
    const resources = performance.getEntriesByType("resource");
    const totals = { encoded: 0, transfer: 0, js: 0, wasm: 0, api: 0, external: 0 };
    for (const entry of [nav, ...resources]) {
      if (!entry) continue;
      const url = new URL(entry.name);
      totals.transfer += entry.transferSize;
      totals.encoded += entry.encodedBodySize;
      if (/\.js$/.test(url.pathname)) totals.js += entry.encodedBodySize;
      if (/\.wasm$/.test(url.pathname)) totals.wasm += entry.encodedBodySize;
      if (url.pathname.startsWith("/api/")) totals.api += 1;
      if (url.origin !== location.origin && !url.pathname.startsWith("/api/")) totals.external += 1;
    }
    return {
      usefulMs: Math.round(performance.now()),
      fcpMs: performance.getEntriesByName("first-contentful-paint")[0]?.startTime ?? null,
      ...window.m04Timing, ...totals,
    };
  });
}

async function collect(browser, track, trial) {
  const context = await setupContext(browser);
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  await cdp.send("Performance.enable");
  async function sample(screen, cache) {
    if (routePath(new URL(page.url())) === screens[screen]) {
      await page.reload({ waitUntil: "commit" });
      await semantics(page, track);
    } else await go(page, track, screen);
    if (screen === "role") await roleChoice(page, track).waitFor({ timeout: 12000 });
    else await waitDashboard(page, track);
    const result = await pageSample(page);
    const { metrics } = await cdp.send("Performance.getMetrics");
    stats.push({ track, trial, screen, cache, ...result, jsHeapBytes: metrics.find((entry) => entry.name === "JSHeapUsedSize")?.value ?? null });
  }
  try {
    await sample("role", "cold");
    await sample("role", "warm");
    const start = performance.now();
    await roleChoice(page, track).click();
    await page.waitForURL((url) => routePath(url) === "/login");
    await emailField(page).waitFor();
    stats.push({ track, trial, screen: "role-to-login", cache: "warm", usefulMs: Math.round(performance.now() - start) });
    let authStarted;
    await authenticate(page, track, false, () => { authStarted = performance.now(); });
    await waitDashboard(page, track);
    stats.push({ track, trial, screen: "login-to-dashboard", cache: "warm", usefulMs: Math.round(performance.now() - authStarted) });
    await sample("dashboard", "warm");
    await cdp.send("Network.enable");
    await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });
    await sample("dashboard", "cold");
  } finally { await context.close(); }
}

async function geometry(page) {
  return page.evaluate(() => ({
    horizontalOverflow: document.documentElement.scrollWidth > innerWidth + 1,
    brokenImages: [...document.images].filter((image) => image.getClientRects().length && !image.naturalWidth).length,
    language: document.documentElement.lang,
    focus: { tag: document.activeElement?.tagName, label: document.activeElement?.getAttribute("aria-label") },
  }));
}

async function screenshots(page, track, screen) {
  for (const [width, height] of widths) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(170);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: capturePath(track, `${screen}-${width}.png`), animations: "disabled" });
    qa.push({ type: "viewport", track, screen, width, height, ...(await geometry(page)) });
  }
  for (const [width, height] of widths) {
    await page.setViewportSize({ width: width / 2, height: height / 2 });
    await page.waitForTimeout(220);
    await page.screenshot({ path: capturePath(track, `${screen}-${width}-200.png`), animations: "disabled" });
    qa.push({ type: "scale200", track, screen, width, effectiveWidth: await page.evaluate(() => innerWidth), ...(await geometry(page)) });
  }
}

async function check(name, track, fn) {
  try {
    const evidence = await fn();
    qa.push({ type: "check", name, track, status: "PASS", evidence });
  } catch (error) {
    qa.push({ type: "check", name, track, status: "FAIL", evidence: String(error).split("\n").slice(0, 7).join("\n") });
    console.error(track, name, error.message);
  }
}

async function verify(browser, track, prisma, ids) {
  const context = await setupContext(browser);
  const page = await context.newPage();
  page.setDefaultTimeout(9000);
  for (const screen of ["role", "login", "company"]) {
    await check(`capturas ${screen}`, track, async () => {
      await go(page, track, screen);
      await (screen === "role" ? roleChoice(page, track) : emailField(page)).waitFor();
      await screenshots(page, track, screen);
      return "5 tamaños y 5 ampliaciones";
    });
  }
  await page.setViewportSize(viewport);
  await check("protección sin sesión", track, async () => {
    await go(page, track, "dashboard");
    await page.waitForURL((url) => ["/login", "/role-selection", "/session-check", "/welcome", "/student-welcome"].includes(routePath(url)));
    assert.equal(await dashboardMarker(page, track).count(), 0);
    return routePath(new URL(page.url()));
  });
  await check("selección de rol con teclado", track, async () => {
    await go(page, track, "role");
    const snapshot = await page.locator("body").ariaSnapshot();
    const focusTrace = [];
    for (let index = 0; index < 18; index++) {
      await page.keyboard.press("Tab");
      const focus = await page.evaluate(() => {
        let target = document.activeElement;
        while (target?.shadowRoot?.activeElement) target = target.shadowRoot.activeElement;
        return target?.getAttribute("aria-label") || target?.textContent?.trim().slice(0, 220) || target?.localName;
      });
      focusTrace.push(focus);
      if (index === 0) await page.screenshot({ path: capturePath(track, "focus-role.png") });
      if (!/Soy participante|Participante UAM|Entrar como participante/i.test(focus ?? "")) continue;
      await page.keyboard.press("Enter");
      await page.waitForURL((url) => routePath(url) === "/login", { timeout: 2500 });
      return { focusTrace, snapshot: snapshot.slice(0, 850) };
    }
    assert.fail(`No se encontró un foco identificable para el acceso participante: ${focusTrace.join(" | ")}`);
  });
  await check("login participante y datos reales", track, async () => {
    await go(page, track, "login");
    await authenticate(page, track);
    await waitDashboard(page, track);
    await (track === "flutter" ? page.getByRole("button", { name: /Lucía Castillo/i }).first() : textNode(page, person.firstName)).waitFor();
    const majorOnDashboard = await textNode(page, person.major).count();
    return { majorVisible: majorOnDashboard > 0, recommendation, activity };
  });
  await check("capturas dashboard", track, async () => {
    await waitDashboard(page, track);
    await screenshots(page, track, "dashboard");
    return "5 tamaños y 5 ampliaciones";
  });
  await page.setViewportSize(viewport);
  await check("restauración", track, async () => {
    await page.reload();
    await semantics(page, track);
    await waitDashboard(page, track);
    return "Sugerencia y actividad recuperadas en la misma pestaña";
  });
  await check("guardado persistido", track, async () => {
    if (track === "flutter") {
      await dashboardMarker(page, track).getByRole("button", { name: /Ver vacante/i }).click();
    }
    const saved = page.waitForResponse((res) => /\/api\/participants\/jobs\/[^/]+\/save$/.test(new URL(res.url()).pathname) && res.request().method() === "POST");
    const button = track === "next" ? page.getByRole("button", { name: `Guardar ${recommendation}` }) : page.getByRole("button", { name: /Quitar de guardadas|Quitar.*guardado|Guardada/i }).first();
    const [response] = await Promise.all([saved, button.click()]);
    assert(response.ok());
    assert.equal(await prisma.savedJob.count({ where: { userId: ids.userId, jobId: ids.jobId } }), 0);
    await prisma.savedJob.create({ data: { userId: ids.userId, jobId: ids.jobId } });
    if (track === "flutter") { await go(page, track, "dashboard"); await waitDashboard(page, track); }
    return "El cambio se validó en PostgreSQL y se restauró el fixture";
  });
  let companyTab;
  await check("cuenta empresa en otra pestaña y rechazo cruzado", track, async () => {
    companyTab = await context.newPage();
    await go(companyTab, track, "company");
    await authenticate(companyTab, track, true);
    await go(companyTab, track, "dashboard");
    await companyTab.waitForURL((url) => ["/route-denied", "/company-dashboard", "/session-check", "/role-selection"].includes(routePath(url)));
    assert.equal(await dashboardMarker(companyTab, track).count(), 0);
    await waitDashboard(page, track);
    return "La empresa no recibió interfaz privada del estudiante. La primera pestaña conservó su cuenta.";
  });
  await check("cierre de sesión", track, async () => {
    if (track === "next") await page.getByRole("button", { name: "Abrir opciones de sesión" }).click();
    else {
      await page.getByRole("button", { name: /^Configuración$/i }).click();
      await page.waitForURL((url) => routePath(url) === "/student-settings");
    }
    await page.getByRole("button", { name: /^Cerrar sesi[oó]n(?:\s|$)/i }).first().click();
    const confirm = page.getByRole("button", { name: /^Cerrar sesi[oó]n$/i }).last();
    if (track === "flutter") await confirm.click();
    await page.waitForURL((url) => ["/login", "/role-selection", "/welcome", "/session-check"].includes(routePath(url)));
    await go(page, track, "dashboard");
    await page.waitForURL((url) => ["/login", "/role-selection", "/welcome", "/session-check", "/student-welcome"].includes(routePath(url)));
    assert.equal(await dashboardMarker(page, track).count(), 0);
    return "El acceso directo después de salir no recuperó datos privados";
  });
  await context.close();
}

await lab(async ({ browser, prisma, ids }) => {
  fs.mkdirSync(output, { recursive: true });
  for (const track of tracks) {
    fs.mkdirSync(capturePath(track), { recursive: true });
    if (!process.env.M04_ONLY || process.env.M04_ONLY === track) await verify(browser, track, prisma, ids);
    fs.writeFileSync(capturePath("qa.json"), JSON.stringify(qa, null, 2));
  }
  for (let trial = 1; trial <= Number(process.env.M04_TRIALS ?? 5); trial++) {
    const order = trial % 2 ? tracks : tracks.toReversed();
    for (const track of order.filter((item) => !process.env.M04_ONLY || process.env.M04_ONLY === item)) {
      try { await collect(browser, track, trial); }
      catch (error) { console.error(track, trial, error.message); stats.push({ track, trial, error: String(error) }); }
      fs.writeFileSync(capturePath("browser-raw.json"), JSON.stringify(stats, null, 2));
    }
  }
});
