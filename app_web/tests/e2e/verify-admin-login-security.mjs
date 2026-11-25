import assert from "node:assert/strict";
import { chromium } from "playwright-core";

const origin = process.env.UAM_ADMIN_TEST_URL ?? "http://127.0.0.1:3051";
const browser = await chromium.launch({ channel: "chrome" });
const submitted = [];
const invalid = "contraseña-sintética-inválida";

async function checkBlocked(page) {
  await page.goto(origin, { waitUntil: "commit" });
  const form = page.locator("form");
  await form.waitFor();
  assert.equal(await form.getAttribute("method"), "post");
  for (const control of await form.locator("input, button[type=submit]").all()) {
    assert.equal(await control.isDisabled(), true);
  }
  await page.keyboard.press("Enter");
  assert.equal(new URL(page.url()).search, "");
}

try {
  const noJs = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 390, height: 860 } });
  const staticPage = await noJs.newPage();
  staticPage.on("request", request => {
    if (request.url().includes("/api/session/login") || request.url().includes(encodeURIComponent(invalid))) {
      submitted.push(request.method());
    }
  });
  await checkBlocked(staticPage);
  assert.deepEqual(submitted, []);
  await noJs.close();

  const page = await browser.newPage({ viewport: { width: 390, height: 860 } });
  let releaseScripts;
  const scripts = new Promise(resolve => { releaseScripts = resolve; });
  await page.route("**/_next/static/**/*.js", async route => {
    await scripts;
    await route.continue();
  });
  await page.route("**/api/session/login", async route => {
    const request = route.request();
    submitted.push(request.method());
    assert.equal(new URL(request.url()).search, "");
    assert.equal(request.headers()["x-uam-session"], "1");
    assert.equal(request.postDataJSON().password, invalid);
    await route.fulfill({
      status: 401, contentType: "application/json",
      body: JSON.stringify({ success: false, message: "Credenciales inválidas." }),
    });
  });

  try {
    await checkBlocked(page);
    assert.deepEqual(submitted, []);
  } finally {
    releaseScripts();
  }

  const email = page.getByLabel("Correo Electrónico");
  const button = page.getByRole("button", { name: "Iniciar Sesión" });
  await email.fill("qa@example.invalid");
  await page.getByLabel("Contraseña", { exact: true }).fill(invalid);
  await button.evaluate(control => {
    const form = control.closest("form");
    form?.requestSubmit();
    form?.requestSubmit();
  });
  await page.getByRole("alert").filter({ hasText: "Credenciales inválidas." }).waitFor();
  assert.deepEqual(submitted, ["POST"]);
  assert.equal(await button.isEnabled(), true);
  assert.equal(new URL(page.url()).search, "");
  assert.equal(await page.getByRole("heading", { level: 1 }).textContent(), "Panel de Administración Académica");

  const csrf = await page.request.post(new URL("/api/session/login", origin).href, {
    headers: { Origin: "https://example.invalid", "Content-Type": "application/json", "X-Uam-Session": "1" },
    data: {},
  });
  assert.equal(csrf.status(), 403);
  assert.equal((await csrf.json()).code, "CSRF_REJECTED");
  console.log("PASS: sin JavaScript, hidratación retenida, POST de credenciales inválidas, doble envío, encabezado y CSRF.");
} finally {
  await browser.close();
}
