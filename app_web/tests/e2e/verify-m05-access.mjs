import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright-core";

const baseUrl = (process.env.APP_WEB_URL ?? "http://127.0.0.1:3000").replace(/\/$/, "");
const baseline = process.argv.includes("--baseline");
const output = path.resolve("output", "playwright", "m05", baseline ? "antes" : "despues");
const routes = ["role-selection", "login", "company-login"];
const viewports = [[320, 700], [390, 844], [768, 1024], [1024, 768], [1440, 900]];
const executablePath = process.env.BROWSER_PATH ?? [
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
].find((candidate) => fs.existsSync(candidate));
const failures = [];

const browser = await chromium.launch({ executablePath });
fs.mkdirSync(output, { recursive: true });

async function measure(page) {
  return page.evaluate(() => {
    const { clientWidth, clientHeight, scrollWidth } = document.documentElement;
    const firstField = document.querySelector("main form input");
    const panel = document.querySelector("main aside");
    const clipped = [...document.querySelectorAll("a, button, input")]
      .filter((element) => {
        const box = element.getBoundingClientRect();
        if (box.width <= 1) return false;
        if (box.left < -1 || box.right > clientWidth + 1) return true;
        if (element instanceof HTMLInputElement) return false;
        const content = document.createRange();
        content.selectNodeContents(element);
        return [...content.getClientRects()].some(
          (rect) => rect.left < box.left - 1 || rect.right > box.right + 1 ||
            rect.top < box.top - 1 || rect.bottom > box.bottom + 1,
        );
      })
      .map((element) => element.textContent?.trim() || element.id);
    const overflow = [...document.querySelectorAll("header, main, footer")]
      .filter((element) => element.scrollWidth > element.clientWidth + 1 && element.clientWidth)
      .map((element) => element.tagName.toLowerCase());
    return {
      clientWidth,
      clientHeight,
      scrollWidth,
      firstField: firstField ? Math.round(firstField.getBoundingClientRect().bottom) : null,
      panel: panel ? Math.round(panel.getBoundingClientRect().height) : null,
      clipped,
      overflow,
    };
  });
}

async function expectTab(page, target, direction = "Tab") {
  await page.keyboard.press(direction);
  assert(await target.evaluate((element) => {
    const style = getComputedStyle(element);
    return element === document.activeElement && element.matches(":focus-visible") &&
      (style.boxShadow !== "none" || (style.outlineStyle !== "none" && style.outlineWidth !== "0px"));
  }), `Expected visible focus on ${target}`);
}

async function expectContrast(target, minimum, property = "color") {
  const ratio = await target.evaluate((element, foregroundProperty) => {
    function luminance(color) {
      const channels = color.match(/[\d.]+/g).slice(0, 3).map(Number);
      return channels.reduce((sum, value, index) => {
        const channel = value / 255;
        const linear = channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
        return sum + linear * [0.2126, 0.7152, 0.0722][index];
      }, 0);
    }
    let surface = foregroundProperty === "color" ? element : element.parentElement;
    while (getComputedStyle(surface).backgroundColor === "rgba(0, 0, 0, 0)") {
      surface = surface.parentElement;
    }
    const foreground = luminance(getComputedStyle(element)[foregroundProperty]);
    const background = luminance(getComputedStyle(surface).backgroundColor);
    return (Math.max(foreground, background) + 0.05) / (Math.min(foreground, background) + 0.05);
  }, property);
  assert(ratio >= minimum, `${target}: contrast ${ratio.toFixed(2)} is below ${minimum}`);
}

async function checkKeyboard(page, route) {
  const skip = page.getByRole("link", { name: "Saltar al contenido" });
  const main = page.getByRole("main");
  await expectTab(page, skip);
  await page.keyboard.press("Enter");
  assert(await main.evaluate((element) => element === document.activeElement));

  if (route === "role-selection") {
    const participant = main.locator('a[href="/login"]');
    const company = main.locator('a[href="/company-login"]');
    await expectContrast(participant.getByText("Participante UAM", { exact: true }), 4.5);
    await expectContrast(company.getByText("Empresa", { exact: true }), 4.5);
    await participant.hover();
    assert.equal(await participant.evaluate((element) => getComputedStyle(element).translate), "none");
    await page.mouse.move(0, 0);
    await expectTab(page, participant);
    await expectTab(page, company);
    await expectTab(page, participant, "Shift+Tab");
    await expectTab(page, company);
    await page.keyboard.press("Enter");
    await page.waitForURL("**/company-login");
    return;
  }

  const email = main.getByLabel("Correo electrónico", { exact: true });
  const password = main.getByLabel("Contraseña", { exact: true });
  const toggle = main.getByRole("button", { name: "Mostrar contraseña", exact: true });
  const recovery = main.getByRole("link", { name: "¿Olvidaste tu contraseña?" });
  const submit = main.getByRole("button", { name: "Iniciar sesión" });
  await expectContrast(main.getByText("Correo electrónico", { exact: true }), 4.5);
  await expectContrast(email, 3, "borderTopColor");
  await expectContrast(password, 3, "borderTopColor");
  await expectContrast(recovery, 4.5);
  await expectContrast(submit, 4.5);
  await expectTab(page, email);
  await expectTab(page, password);
  await expectTab(page, toggle);
  await page.keyboard.press("Space");
  await page.locator('input[name="password"][type="text"]').waitFor();
  assert.equal(await toggle.getAttribute("aria-pressed"), "true");
  await page.keyboard.press("Enter");
  await page.locator('input[name="password"][type="password"]').waitFor();
  assert.equal(await toggle.getAttribute("aria-pressed"), "false");
  await expectTab(page, password, "Shift+Tab");
  await expectTab(page, toggle);
  await expectTab(page, recovery);
  await expectTab(page, submit);
  await page.keyboard.press("Enter");
  await main.getByRole("alert").filter({ hasText: "Ingresa tu correo electrónico." }).waitFor();
  await expectContrast(main.getByText("Ingresa tu correo electrónico.", { exact: true }), 4.5);
  await page.waitForFunction(() => document.activeElement?.getAttribute("name") === "email");
  for (const field of [email, password]) {
    assert.equal(await field.getAttribute("aria-invalid"), "true");
    assert(await field.evaluate((element) => {
      const error = document.getElementById(element.getAttribute("aria-describedby"));
      return error?.getAttribute("role") === "alert" && error.textContent.length > 0;
    }));
  }
  await email.fill("persona@example.test");
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => document.activeElement?.getAttribute("name") === "password");
  const errorsLayout = await measure(page);
  assert.equal(errorsLayout.scrollWidth, errorsLayout.clientWidth);
  assert.deepEqual(errorsLayout.clipped, []);
  console.log(`${route}: keyboard, validation and contrast passed`);
}

try {
  for (const [width, height] of viewports) {
    // Reproduce page zoom reflow and raster scale in Chromium at fixed physical dimensions.
    for (const zoom of [1, 2]) {
      const context = await browser.newContext({
        viewport: { width: width / zoom, height: height / zoom },
        deviceScaleFactor: zoom,
        reducedMotion: "reduce",
      });
      try {
        const page = await context.newPage();
        for (const route of routes) {
          const response = await page.goto(`${baseUrl}/${route}`);
          assert.equal(response.status(), 200);
          await page.locator("main h1").waitFor();
          await page.evaluate(async () => {
            await document.fonts.ready;
            await Promise.all([...document.images].map((image) => image.decode().catch(() => {})));
          });
          const id = `${route}-${width}x${height}-${zoom * 100}`;
          const result = await measure(page);
          await page.screenshot({ path: path.join(output, `${id}.png`), fullPage: true });
          console.log(id, JSON.stringify(result));
          if (baseline) continue;
          if (result.scrollWidth > result.clientWidth || result.clipped.length || result.overflow.length) {
            failures.push(`${id}: horizontal overflow or clipped controls`);
          }
          if (width === 320 && zoom === 1 && route !== "role-selection" &&
              !(result.firstField > 0 && result.firstField <= result.clientHeight)) {
            failures.push(`${id}: first field is below the fold`);
          }
          if (zoom === 1) {
            await page.evaluate(() => { document.documentElement.style.fontSize = "200%"; });
            const enlarged = await measure(page);
            if (enlarged.scrollWidth > enlarged.clientWidth || enlarged.clipped.length || enlarged.overflow.length) {
              failures.push(`${id} with text at 200%: ${JSON.stringify(enlarged)}`);
            }
          }
          if (width === 320 && zoom === 2) {
            await checkKeyboard(page, route);
          }
        }
      } finally {
        await context.close();
      }
    }
  }
} finally {
  await browser.close();
}
assert.deepEqual(failures, []);
