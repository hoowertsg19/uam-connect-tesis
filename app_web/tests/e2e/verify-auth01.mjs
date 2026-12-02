import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright-core";

const BASE_URL = process.env.APP_WEB_URL ?? "http://127.0.0.1:3000";
const OUTPUT_DIR = path.resolve(process.cwd(), "output", "playwright");

const BROWSER_CANDIDATES = [
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
];

const VIEWPORTS = [
  { name: "320", width: 320, height: 800 },
  { name: "390", width: 390, height: 844 },
  { name: "768", width: 768, height: 1024 },
  { name: "1024", width: 1024, height: 768 },
  { name: "1440", width: 1440, height: 900 },
];

function findBrowserExecutable() {
  for (const candidate of BROWSER_CANDIDATES) {
    if (fs.existsSync(candidate)) return candidate;
  }
  throw new Error(
    `No se encontró Chrome o Edge en las rutas esperadas: ${BROWSER_CANDIDATES.join(", ")}`,
  );
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

async function main() {
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });
  const executablePath = findBrowserExecutable();
  const browser = await chromium.launch({
    executablePath,
    headless: true,
    args: ["--no-sandbox", "--disable-gpu"],
  });

  const consoleErrors = [];
  const pageErrors = [];

  try {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
    });
    const page = await context.newPage();

    const failedRequests = [];
    page.on("response", (res) => {
      if (res.status() >= 400) {
        failedRequests.push(`${res.status()} ${res.url()}`);
      }
    });
    page.on("console", (msg) => {
      if (msg.type() === "error") {
        consoleErrors.push(msg.text());
      }
    });
    page.on("pageerror", (err) => {
      pageErrors.push(String(err));
    });

    // 1. Verificar que la portada pública conduce a la selección de rol.
    await page.goto(BASE_URL, { waitUntil: "networkidle" });
    await page.getByRole("link", { name: "Comenzar ahora" }).click();
    await page.waitForURL("**/role-selection");
    assert(
      page.url().endsWith("/role-selection"),
      `El acceso de la portada debía abrir /role-selection, pero cargó: ${page.url()}`,
    );

    // 2. Verificar cada viewport requerido y capturar pantallas
    for (const vp of VIEWPORTS) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.waitForTimeout(150);

      const layoutReport = await page.evaluate(() => {
        const doc = document.documentElement;
        const imgs = Array.from(document.querySelectorAll("img"));
        const brokenImgs = imgs
          .filter((img) => {
            const style = window.getComputedStyle(img);
            if (style.display === "none" || style.visibility === "hidden") return false;
            const parentHidden = img.closest(".hidden");
            if (parentHidden && window.getComputedStyle(parentHidden).display === "none") {
              return false;
            }
            return !img.complete || img.naturalWidth === 0;
          })
          .map((img) => img.getAttribute("src"));

        const roleLinks = Array.from(
          document.querySelectorAll('a[href="/login"], a[href="/company-login"]'),
        );

        const rects = roleLinks.map((el) => {
          const r = el.getBoundingClientRect();
          return {
            href: el.getAttribute("href"),
            top: r.top,
            bottom: r.bottom,
            left: r.left,
            right: r.right,
            width: r.width,
            height: r.height,
          };
        });

        return {
          scrollWidth: doc.scrollWidth,
          innerWidth: window.innerWidth,
          brokenImgs,
          roleLinksCount: roleLinks.length,
          rects,
          bodyText: document.body.innerText.slice(0, 200),
        };
      });

      assert(
        layoutReport.scrollWidth <= layoutReport.innerWidth,
        `Desbordamiento horizontal detectado en ${vp.name}px: scrollWidth=${layoutReport.scrollWidth} > innerWidth=${layoutReport.innerWidth}`,
      );
      assert(
        layoutReport.brokenImgs.length === 0,
        `Imágenes rotas en ${vp.name}px: ${layoutReport.brokenImgs.join(", ")}`,
      );
      assert(
        layoutReport.roleLinksCount === 2,
        `Se esperaban 2 enlaces de rol en ${vp.name}px, encontrados: ${layoutReport.roleLinksCount}`,
      );

      if (vp.width < 896) {
        const intro = await page.getByText("Conecta con tu próximo paso.").boundingBox();
        const access = await page.getByRole("heading", { name: "¿Cómo quieres ingresar?" }).boundingBox();
        assert(intro && access && intro.y + intro.height < access.y,
          `En ${vp.name}px, el mensaje del campus debe aparecer antes de los accesos.`);
      }

      await page.screenshot({
        path: path.join(OUTPUT_DIR, `auth01-${vp.name}.png`),
        fullPage: true,
      });
    }

    // 3. Verificar escalado de texto al 200% en móvil (320px) y escritorio (1440px)
    for (const vp of [
      { name: "320", width: 320, height: 800 },
      { name: "1440", width: 1440, height: 900 },
    ]) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.evaluate(() => {
        document.documentElement.style.fontSize = "200%";
      });
      await page.waitForTimeout(150);

      const zoomReport = await page.evaluate(() => {
        const doc = document.documentElement;
        const cards = Array.from(
          document.querySelectorAll('a[href="/login"], a[href="/company-login"]'),
        );
        const cardMetrics = cards.map((card) => {
          const rect = card.getBoundingClientRect();
          return {
            href: card.getAttribute("href"),
            top: rect.top,
            bottom: rect.bottom,
            scrollWidth: card.scrollWidth,
            clientWidth: card.clientWidth,
            scrollHeight: card.scrollHeight,
            clientHeight: card.clientHeight,
          };
        });
        const overlaps =
          cardMetrics.length === 2 && cardMetrics[0].bottom > cardMetrics[1].top + 1;

        return {
          scrollWidth: doc.scrollWidth,
          innerWidth: window.innerWidth,
          overlaps,
          cardMetrics,
        };
      });

      assert(
        zoomReport.scrollWidth <= zoomReport.innerWidth,
        `Desbordamiento horizontal al 200% en ${vp.name}px: scrollWidth=${zoomReport.scrollWidth} > innerWidth=${zoomReport.innerWidth}`,
      );
      assert(
        !zoomReport.overlaps,
        `Las tarjetas de rol se superponen al 200% en ${vp.name}px.`,
      );

      await page.screenshot({
        path: path.join(OUTPUT_DIR, `auth01-${vp.name}-zoom200.png`),
        fullPage: true,
      });

      await page.evaluate(() => {
        document.documentElement.style.fontSize = "";
      });
    }

    // 4. Navegación con teclado (Tab + Enter) y verificación de foco visible
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`${BASE_URL}/role-selection`, { waitUntil: "networkidle" });

    let reachedParticipant = false;
    for (let i = 0; i < 8; i += 1) {
      await page.keyboard.press("Tab");
      const active = await page.evaluate(() => {
        const el = document.activeElement;
        if (!el) return null;
        const style = window.getComputedStyle(el);
        return {
          tag: el.tagName,
          href: el.getAttribute("href"),
          outlineStyle: style.outlineStyle,
          outlineWidth: style.outlineWidth,
          boxShadow: style.boxShadow,
        };
      });
      if (active?.href === "/login") {
        assert(
          active.boxShadow !== "none" || active.outlineWidth !== "0px",
          "El enlace de participante no mostró foco visible al navegar con Tab.",
        );
        reachedParticipant = true;
        break;
      }
    }
    assert(reachedParticipant, "Tab no alcanzó el destino /login.");

    await page.keyboard.press("Enter");
    await page.waitForURL("**/login");
    await page.waitForLoadState("networkidle");
    const loginHeading = await page.locator("h1, [data-slot='card-title']").first().innerText();
    assert(
      /\bInicia sesión en\s+UAM Connect\b/u.test(loginHeading),
      `La ruta /login debe mostrar la vista de acceso AUTH-02. Texto: ${loginHeading}`,
    );

    await page.setViewportSize({ width: 1516, height: 728 });
    const loginFits = await page.evaluate(async () => {
      await document.fonts.ready;
      return document.documentElement.scrollHeight <= innerHeight;
    });
    assert(loginFits, "El acceso de participante debe caber en una ventana de escritorio de 1516 × 728.");
    await page.setViewportSize({ width: 1440, height: 900 });

    // Regresar y navegar con teclado a /company-login
    await page.goto(`${BASE_URL}/role-selection`, { waitUntil: "networkidle" });
    let reachedCompany = false;
    for (let i = 0; i < 10; i += 1) {
      await page.keyboard.press("Tab");
      const href = await page.evaluate(() => document.activeElement?.getAttribute("href") ?? null);
      if (href === "/company-login") {
        reachedCompany = true;
        break;
      }
    }
    assert(reachedCompany, "Tab no alcanzó el destino /company-login.");
    await page.keyboard.press("Enter");
    await page.waitForURL("**/company-login");
    await page.waitForLoadState("networkidle");
    const companyHeading = await page
      .locator("h1, [data-slot='card-title']")
      .first()
      .innerText();
    assert(
      /\bInicia sesión en\s+UAM Connect\b/u.test(companyHeading),
      `La ruta /company-login debe mostrar la vista de acceso AUTH-03. Texto: ${companyHeading}`,
    );

    // 5. Verificar aislamiento real por pestaña entre dos páginas del mismo contexto
    const tab1 = await context.newPage();
    const tab2 = await context.newPage();
    await tab1.goto(`${BASE_URL}/role-selection`, { waitUntil: "networkidle" });
    await tab2.goto(`${BASE_URL}/role-selection`, { waitUntil: "networkidle" });

    await tab1.evaluate(() => {
      window.sessionStorage.setItem(
        "uam.session.v2",
        JSON.stringify({ v: 2, binding: "TAB1_TEST_BINDING", jwt: "tab1-only-jwt" }),
      );
      window.name = "uam.session.v2:TAB1_TEST_BINDING";
    });

    const tab2Isolation = await tab2.evaluate(() => ({
      sessionRecord: window.sessionStorage.getItem("uam.session.v2"),
      localStorageKeys: Object.keys(window.localStorage),
      cookies: document.cookie,
    }));

    assert(tab2Isolation.sessionRecord === null, "La pestaña 2 leyó sesión de la pestaña 1.");
    assert(tab2Isolation.localStorageKeys.length === 0, "Se escribió algo inesperado en localStorage.");
    assert(tab2Isolation.cookies === "", "Se escribieron cookies compartidas no permitidas.");

    await tab1.close();
    await tab2.close();

    const hydrationIssues = [...consoleErrors, ...pageErrors].filter((err) =>
      /hydrat|did not match|minified react error/i.test(err),
    );
    assert(
      hydrationIssues.length === 0,
      `Errores de hidratación detectados: ${hydrationIssues.join(" | ")}`,
    );
    assert(
      consoleErrors.length === 0 && pageErrors.length === 0,
      `Errores en navegador detectados: console=${consoleErrors.join(" | ")} page=${pageErrors.join(" | ")} failedRequests=${failedRequests.join(" | ")}`,
    );

    console.log(
      JSON.stringify(
        {
          ok: true,
          viewportsChecked: VIEWPORTS.map((v) => v.name),
          zoom200Checked: ["320", "1440"],
          keyboardNavigationChecked: ["/login", "/company-login"],
          tabIsolationChecked: true,
          consoleErrors: consoleErrors.length,
          pageErrors: pageErrors.length,
        },
        null,
        2,
      ),
    );
  } finally {
    await browser.close();
  }
}

main().catch((error) => {
  console.error("VERIFY_AUTH01_FAILED:", error);
  process.exit(1);
});
