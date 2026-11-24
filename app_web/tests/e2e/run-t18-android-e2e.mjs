import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
import { runM02a } from "./run-m02a-e2e.mjs";

const url = new URL(process.env.DATABASE_URL ?? "http://invalid");
assert.equal(url.protocol, "postgresql:");
assert.equal(url.hostname, "127.0.0.1");
assert.equal(url.pathname, "/postgres");
assert(url.port && url.port !== "5432");
const serial = process.env.UAM_T18_ANDROID_SERIAL;
assert.match(serial ?? "", /^emulator-\d+$/);
const adb = process.env.UAM_T18_ADB || "adb";
const run = (...args) => execFileSync(adb, ["-s", serial, ...args], { encoding: "utf8", timeout: 30000, stdio: ["ignore", "pipe", "pipe"] });
assert.equal(run("emu", "avd", "name").split(/\r?\n/)[0].trim(), "Pixel_3a");
assert.equal(run("shell", "getprop", "sys.boot_completed").trim(), "1");
const xmlPath = "/data/local/tmp/uam-t18-smoke.xml";
const androidPackage = "com.example.bolsa_trabajo_uam";
const output = path.resolve(process.env.UAM_E2E_OUTPUT_DIR ?? "output/playwright", "t18-android");
const fixturePassword = "PassTest123!";

function nodes() {
  const dumped = run("shell", "uiautomator", "dump", xmlPath);
  if (!dumped.includes("dumped to")) return [];
  return Array.from(run("shell", "cat", xmlPath).matchAll(/<node\s+([^>]*?)\/?>(?=\s*<)/g), ([, raw]) => {
    const fields = Object.fromEntries(Array.from(raw.matchAll(/([\w-]+)="([^"]*)"/g), ([, key, value]) => [key, value]));
    return { ...fields, label: [fields.text, fields["content-desc"]].filter(Boolean).join(" ").replaceAll("&#10;", " ") };
  });
}

async function waitFor(find, label) {
  let last = [];
  for (let attempt = 0; attempt < 7; attempt++) {
    try { last = nodes(); } catch { last = []; }
    const result = find(last);
    if (result) return result;
    await delay(700);
  }
  assert.fail(label + " · " + last.filter((node) => node.password !== "true").map((node) => node.label).filter(Boolean).join(" / "));
}

function tap(node) {
  const coordinates = node.bounds?.match(/\d+/g)?.map(Number);
  assert.equal(coordinates?.length, 4);
  const [left, top, right, bottom] = coordinates;
  run("shell", "input", "tap", Math.round((left + right) / 2), Math.round((top + bottom) / 2));
}

const named = (text) => (list) => list.find((item) => text.test(item.label));
const editable = (list) => list.filter((item) => item.class === "android.widget.EditText");
async function type(value) {
  assert.match(value, /^[a-zA-Z0-9@.!+-]+$/);
  await delay(400);
  run("shell", "input", "keyevent", "KEYCODE_MOVE_END");
  run("shell", "input", "keyevent", ...Array(70).fill("67"));
  for (const character of value) {
    run("shell", "input", "text", character);
    await delay(100);
  }
}

await fs.mkdir(output, { recursive: true });
await runM02a(async ({ context, prisma, company, apiUrl }) => {
  const done = [];
  const mark = (label) => { done.push(label); console.log("[T18 Android] " + label); };
  assert.equal(new URL(apiUrl).port, "5059");
  const reviewer = await prisma.user.create({ data: {
    role: "ADMIN", email: "t18-native-admin@example.invalid", passwordHash: company.passwordHash,
    adminProfile: { create: { firstName: "QA", lastName: "Android", isActive: true } },
  } });
  const profile = await prisma.companyProfile.findUniqueOrThrow({ where: { userId: company.id } });
  const auth = await context.request.post(apiUrl + "/auth/login", { data: { email: reviewer.email, password: fixturePassword } });
  assert.equal(auth.status(), 200);
  const { token } = (await auth.json()).data;
  const endpoint = apiUrl + "/admin/workspace/companies/" + profile.id + "/operation-status";
  const change = async (target, revision, reqKey) => {
    const response = await context.request.patch(endpoint, { headers: { Authorization: "Bearer " + token },
      data: { target, revision, reason: "Prueba Android sintética T18", requestKey: reqKey } });
    assert.equal(response.status(), 200, await response.text());
  };

  run("shell", "am", "start", "-n", androidPackage + "/.MainActivity");
  const fields = await waitFor((list) => editable(list).length === 2 ? editable(list) : null,
    "Abre el formulario empresarial en el emulador de pruebas");
  tap(fields[0]);
  await type(company.email);
  await waitFor((list) => editable(list).find((item) => item.text === company.email), "Correo de prueba ingresado");
  const passwords = await waitFor((list) => editable(list).find((item) => item.password === "true"),
    "Contraseña del formulario de empresa");
  tap(passwords);
  await type(fixturePassword);
  run("shell", "input", "keyevent", "4");
  tap(await waitFor(named(/^Iniciar sesión$/iu), "Acceso empresarial"));
  await waitFor(named(/Hola|Vacantes|Actividad reciente/iu), "Inicio de empresa");
  mark("Inicio de sesión y lectura del espacio empresarial desde el APK Android contra el API aislado");

  await change("SUSPENDED", 0, "18a00000000000000000000000000001");
  run("shell", "input", "keyevent", "3");
  run("shell", "am", "start", "-n", androidPackage + "/.MainActivity");
  await waitFor(named(/Empresa suspendida/i), "Estado suspendido");
  mark("La sesión iniciada en Android observa la suspensión aplicada por administración");
  await change("ENABLED", 1, "18a00000000000000000000000000002");
  tap(await waitFor(named(/Actualizar estado/iu), "Revisión de estado"));
  await waitFor(named(/Hola|Vacantes|Actividad reciente/iu), "Inicio tras reactivación");
  mark("Reactivación y recuperación en el mismo APK y sesión");
  await fs.writeFile(path.join(output, "resultado.json"), JSON.stringify({ sdk: run("shell", "getprop", "ro.build.version.sdk").trim(), completed: done }, null, 2));
}, { dashboardOnly: true });
