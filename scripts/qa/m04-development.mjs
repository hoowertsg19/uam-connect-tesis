import { spawn } from "node:child_process";
import { once } from "node:events";
import fs from "node:fs/promises";
import path from "node:path";
import { chromium, output } from "./m04-lab.mjs";

const root = path.resolve(process.env.M04_DEV_ROOT);
const marker = "Elige cómo participar en la comunidad UAM.";
const replacement = "Elige cómo participar en el laboratorio M04.";
const records = [];
const subscriptions = new Map();

function service(command, args, cwd) {
  const started = performance.now();
  const child = spawn(command, args, { cwd, stdio: ["pipe", "pipe", "pipe"], windowsHide: true,
    shell: command === "flutter", env: { ...process.env, CI: "true", NEXT_TELEMETRY_DISABLED: "1" } });
  let log = "";
  let notify;
  const store = (chunk) => {
    log = (log + chunk.toString()).slice(-12000);
    notify?.();
  };
  child.stdout.on("data", store);
  child.stderr.on("data", store);
  subscriptions.set(child, () => log);
  return {
    child, started,
    async wait(pattern, timeout = 150000) {
      let timer;
      try {
        await new Promise((resolve, reject) => {
          notify = () => { if (pattern.test(log)) resolve(); };
          timer = setTimeout(() => reject(new Error("Tiempo de espera: " + log.slice(-2200))), timeout);
          notify();
        });
      } finally { clearTimeout(timer); notify = undefined; }
    },
  };
}

const nextDir = path.join(root, "next-copy");
const flutterDir = path.join(root, "flutter-source");
const cases = [
  { track: "next", dir: nextDir, command: process.execPath,
    args: ["node_modules/next/dist/bin/next", "dev", "-H", "127.0.0.1", "-p", "3452"],
    ready: /Ready in/, route: "http://127.0.0.1:3452/role-selection", file: "src/features/auth/components/role-selection-view.tsx" },
  { track: "flutter", dir: flutterDir, command: "flutter",
    args: ["run", "-d", "web-server", "--web-hostname", "127.0.0.1", "--web-port", "3453", "--no-pub", "--dart-define=API_BASE_URL=https://127.0.0.1:5449/api/"],
    ready: /is being served/, route: "http://127.0.0.1:3453/#/role-selection", file: "lib/features/auth/presentation/widgets/auth_workspace.dart" },
];

const browser = await chromium.launch({
  executablePath: process.env.M04_CHROME ?? "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  headless: true,
});

async function terminate(child) {
  if (child.exitCode !== null) return;
  const taskkill = spawn("taskkill", ["/PID", String(child.pid), "/T", "/F"], { stdio: "ignore", windowsHide: true });
  await once(taskkill, "exit");
}

async function visible(page, track, text) {
  if (track === "flutter") {
    await page.locator("#uam-boot").waitFor({ state: "detached", timeout: 45000 });
    const placeholder = page.locator("flt-semantics-placeholder");
    if (await placeholder.count()) await placeholder.evaluate((node) => node.click());
  }
  await page.getByText(text, { exact: false }).first().waitFor({ timeout: 30000 });
}

try {
  for (const entry of cases.filter((item) => !process.env.M04_DEV_ONLY || process.env.M04_DEV_ONLY === item.track)) {
    const source = path.join(entry.dir, entry.file);
    const original = await fs.readFile(source, "utf8");
    if (!original.includes(marker)) throw new Error("Marcador fuente no encontrado");
    for (let trial = 1; trial <= Number(process.env.M04_DEV_TRIALS ?? 3); trial++) {
      const runner = service(entry.command, entry.args, entry.dir);
      const result = { track: entry.track, trial, edits: [] };
      const page = await browser.newPage({ viewport: { width: 1440, height: 960 } });
      try {
        await runner.wait(entry.ready);
        result.readyMs = Math.round(performance.now() - runner.started);
        await page.goto(entry.route, { waitUntil: "commit", timeout: 90000 });
        await visible(page, entry.track, marker);
        result.firstUsefulMs = Math.round(performance.now() - runner.started);
        for (const changed of [true, false, true]) {
          const editStarted = performance.now();
          const desired = changed ? replacement : marker;
          await fs.writeFile(source, changed ? original.replaceAll(marker, replacement) : original);
          if (entry.track === "flutter") {
            runner.child.stdin.write("r\n");
            await new Promise((resolve) => setTimeout(resolve, 1200));
            await page.reload({ waitUntil: "commit" });
          }
          await visible(page, entry.track, desired);
          result.edits.push(Math.round(performance.now() - editStarted));
        }
      } catch (error) {
        result.error = String(error);
        result.log = subscriptions.get(runner.child)()?.slice(-1800);
      } finally {
        await page.close();
        await fs.writeFile(source, original);
        await terminate(runner.child);
      }
      records.push(result);
      console.log(JSON.stringify(result));
      await fs.writeFile(path.join(output, `development-${process.env.M04_DEV_ONLY || "all"}.json`), JSON.stringify(records, null, 2));
    }
  }
} finally { await browser.close(); }
