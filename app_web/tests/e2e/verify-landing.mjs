import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright-core";

const baseUrl = process.env.APP_WEB_URL ?? "http://127.0.0.1:3000";
const screenshotDir = path.resolve(process.env.LANDING_SCREENSHOTS_DIR ?? "output/playwright/landing");
const sizes = [
  [1920, 1080], [1440, 900], [1366, 768], [1280, 720], [1024, 768],
  [768, 1024], [430, 932], [390, 844], [375, 667], [320, 640],
];
const actors = 'img[src*="/assets/landing/characters/"]';
const headline = "Tu talento merece grandes oportunidades.";
const executablePath = [
  process.env.CHROME_EXECUTABLE_PATH,
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
].find((candidate) => candidate && existsSync(candidate));

await mkdir(screenshotDir, { recursive: true });
const browser = await chromium.launch({ executablePath });
const page = await browser.newPage();
const issues = new Set();
page.on("console", (message) => {
  if (["error", "warning"].includes(message.type())) issues.add(message.text());
});
page.on("pageerror", (error) => issues.add(error.message));
page.on("response", (response) => {
  if (response.status() >= 400) issues.add(`${response.status()} ${response.url()}`);
});

const pause = page.getByRole("button", { name: "Pausar animación del campus" });
const resume = page.getByRole("button", { name: "Reanudar animación del campus" });
const firstActor = page.locator(`${actors}:visible`).first();
const transform = () => firstActor.evaluate((image) => image.parentElement.parentElement.style.transform);

async function waitForMovement(previous) {
  await page.waitForFunction(({ previous, actors }) => {
    const actor = [...document.querySelectorAll(actors)].find((image) => image.offsetWidth > 0);
    return actor?.parentElement?.parentElement?.style.transform !== previous;
  }, { previous, actors });
}

async function assertStill() {
  const previous = await transform();
  await page.evaluate(() => new Promise((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  }));
  assert.equal(await transform(), previous, "La figura siguió moviéndose cuando debía estar en pausa");
}

try {
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height });
    const response = await page.goto(baseUrl, { waitUntil: "networkidle" });
    assert.equal(response.status(), 200);
    assert.equal(new URL(page.url()).pathname, "/");
    await page.getByRole("heading", { level: 1, name: headline }).waitFor();
    const link = page.getByRole("link", { name: "Comenzar ahora" });
    assert.equal(await link.getAttribute("href"), "/role-selection");
    assert.equal(await page.locator('main a[href]').count(), 1);

    const rect = await link.boundingBox();
    assert(rect && rect.height >= 44 && rect.y >= 0 && rect.y + rect.height <= height,
      `El CTA no cabe en el primer viewport (${width} × ${height})`);
    const layout = await page.evaluate(async (actorSelector) => {
      await document.fonts.ready;
      const visible = Array.from(document.images).filter((image) => image.offsetWidth > 0);
      const decoded = await Promise.allSettled(visible.map((image) => image.decode()));
      return {
        scrollWidth: document.documentElement.scrollWidth,
        failedImages: decoded.filter(({ status }) => status === "rejected").length,
        actors: visible.filter((image) => image.matches(actorSelector)).length,
      };
    }, actors);
    assert(layout.scrollWidth <= width, `Desbordamiento horizontal a ${width}px`);
    assert.equal(layout.failedImages, 0, `Hay imágenes rotas a ${width}px`);
    assert.equal(layout.actors, width < 640 ? 4 : width < 1152 ? 6 : 8);
    await page.screenshot({ path: path.join(screenshotDir, `${width}x${height}.png`), fullPage: true });
  }

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(baseUrl, { waitUntil: "networkidle" });
  await waitForMovement(await transform());
  await pause.focus();
  await page.keyboard.press("Space");
  await resume.waitFor();
  await assertStill();
  await page.keyboard.press("Space");
  await pause.waitFor();
  await waitForMovement(await transform());

  const scene = page.locator('figure > [aria-hidden="true"]');
  for (const title of ["Postulación enviada", "Candidatura recibida", "Postulación en revisión", "Pasantía publicada"]) {
    const message = scene.getByText(title, { exact: true });
    await message.waitFor({ timeout: 6000 });
    const rect = await message.boundingBox();
    assert(rect && rect.x >= 0 && rect.x + rect.width <= 390, `"${title}" se corta en móvil`);
  }

  await page.setViewportSize({ width: 390, height: 300 });
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForFunction(() => document.querySelector("canvas").getBoundingClientRect().top > innerHeight);
  await assertStill();
  await page.locator("canvas").scrollIntoViewIfNeeded();
  await waitForMovement(await transform());

  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", { configurable: true, value: true });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await assertStill();
  await page.evaluate(() => {
    Reflect.deleteProperty(document, "hidden");
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await waitForMovement(await transform());

  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await pause.waitFor({ state: "hidden" });
  await scene.getByText("Vacante publicada", { exact: true }).waitFor();
  await assertStill();
  await page.screenshot({ path: path.join(screenshotDir, "movimiento-reducido-390x844.png"), fullPage: true });

  await page.getByRole("link", { name: "Comenzar ahora" }).focus();
  await page.keyboard.press("Enter");
  await page.waitForURL("**/role-selection");
  await page.waitForLoadState("networkidle");
  assert.equal(await page.getByRole("link", { name: /Participante UAM/ }).getAttribute("href"), "/login");
  assert.equal(await page.getByRole("link", { name: /^Empresa/ }).getAttribute("href"), "/company-login");

  await page.goBack();
  await page.waitForURL((url) => url.pathname === "/");
  await page.getByRole("link", { name: "Comenzar ahora" }).waitFor();

  await page.goto(`${baseUrl}/#/role-selection`);
  await page.waitForURL("**/role-selection");
  await page.waitForLoadState("networkidle");
  await page.getByRole("link", { name: "Volver al inicio" }).focus();
  await page.keyboard.press("Enter");
  await page.waitForURL((url) => url.pathname === "/" && !url.hash);
  await page.getByRole("link", { name: "Comenzar ahora" }).waitFor();

  assert.deepEqual([...issues], [], "La navegación reportó errores o avisos del navegador");
  console.log(`Landing validada en ${sizes.length} tamaños: CTA, narrativa, imágenes, pausa, movimiento reducido y rutas.`);
  console.log(`Capturas: ${screenshotDir}`);
} finally {
  await browser.close();
}
