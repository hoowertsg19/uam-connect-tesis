import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { request as httpRequest } from "node:http";
import { createServer } from "node:https";
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";
import { gzipSync } from "node:zlib";

const root = path.resolve(import.meta.dirname, "../..");
const backend = path.join(root, "backend_api");
const next = path.join(root, "app_web");
export const output = path.join(root, "output/playwright/m04");
export const origins = { next: "https://127.0.0.1:3449", flutter: "https://127.0.0.1:3448" };
const api = "https://127.0.0.1:5449/api";
const internalApi = "http://127.0.0.1:5059";
const requireBackend = createRequire(path.join(backend, "package.json"));
const { Client } = requireBackend("pg");
const { PrismaPg } = requireBackend("@prisma/adapter-pg");
const { PrismaClient } = requireBackend("@prisma/client");
const bcrypt = requireBackend("bcryptjs");
export const { chromium } = createRequire(path.join(next, "package.json"))("playwright-core");
export const password = "M04Fixture2026!";
export const person = { firstName: "Lucía", lastName: "Castillo", email: "m04.student@uamv.edu.ni", major: "Ingeniería en Sistemas", cif: "20269941" };
export const enterprise = { email: "m04.company@example.invalid", companyName: "Laboratorio UAM" };
export const recommendation = "Pasantía de análisis de datos";
export const activity = "Analista de operaciones";

async function seed(prisma) {
  const passwordHash = await bcrypt.hash(password, 10);
  const reviewed = new Date();
  const common = { passwordHash, approvalStatus: "APPROVED", verifiedAt: reviewed, emailVerifiedAt: reviewed };
  const student = await prisma.user.create({
    data: {
      ...common, role: "STUDENT", email: person.email,
      studentProfile: { create: { firstName: person.firstName, lastName: person.lastName, cif: person.cif, major: person.major,
        graduationYear: 2027, preferredCity: "Managua", availability: "Inmediata", skills: ["TypeScript", "React", "SQL"], registrationReviewedAt: reviewed } },
    },
  });
  const company = await prisma.companyProfile.create({
    data: {
      companyName: enterprise.companyName, nif: "J0310000990014", contactName: "María Suárez", sector: "Tecnología",
      location: "Managua", officeAddress: "Managua", phone: "22790000", approvalStatus: "APPROVED",
      user: { create: { ...common, role: "COMPANY", email: enterprise.email } },
    },
  });
  const job = { companyProfileId: company.id, location: "Managua", status: "OPEN", modality: "HYBRID", description: "Oportunidad sintética de evaluación.", requirements: "TypeScript y SQL.", targetCareers: [person.major] };
  const applied = await prisma.job.create({ data: { ...job, title: activity, opportunityType: "VACANCY" } });
  const saved = await prisma.job.create({ data: { ...job, title: recommendation, opportunityType: "INTERNSHIP" } });
  await prisma.job.create({ data: { ...job, title: "Asistente de desarrollo web", opportunityType: "VACANCY" } });
  await prisma.job.create({ data: { ...job, title: "Especialista en soporte técnico", opportunityType: "VACANCY" } });
  await prisma.application.create({ data: { userId: student.id, jobId: applied.id, status: "REVIEWING" } });
  await prisma.savedJob.create({ data: { userId: student.id, jobId: saved.id } });
  return { userId: student.id, jobId: saved.id };
}

const contentTypes = { ".html": "text/html", ".js": "application/javascript", ".css": "text/css", ".wasm": "application/wasm", ".woff2": "font/woff2", ".png": "image/png", ".jpg": "image/jpeg", ".svg": "image/svg+xml", ".json": "application/json", ".bin": "application/octet-stream" };

function staticServer(directory, tls) {
  const cache = new Map();
  return createServer(tls, (req, res) => {
    const pathname = decodeURIComponent(new URL(req.url, origins.flutter).pathname);
    let target = path.resolve(directory, "." + pathname);
    if (path.relative(directory, target).startsWith("..")) { res.writeHead(404).end(); return; }
    if (!path.extname(pathname)) target = path.join(directory, "index.html");
    if (!fs.existsSync(target)) { res.writeHead(404).end(); return; }
    const type = contentTypes[path.extname(target)] ?? "application/octet-stream";
    const cached = cache.get(target) ?? (() => {
      const raw = fs.readFileSync(target);
      const value = { raw, compressed: /html|javascript|css|json|wasm|svg/.test(type) ? gzipSync(raw) : null };
      cache.set(target, value);
      return value;
    })();
    const gzip = cached.compressed && /\bgzip\b/.test(req.headers["accept-encoding"] ?? "");
    const body = gzip ? cached.compressed : cached.raw;
    res.writeHead(200, { "Content-Type": type, "Content-Length": body.length, Vary: "Accept-Encoding",
      "Cache-Control": target.endsWith("index.html") ? "no-cache" : "public, max-age=3600",
      ...(gzip ? { "Content-Encoding": "gzip" } : {}),
    });
    res.end(body);
  });
}

function proxy(tls, upstream) {
  return createServer(tls, (req, res) => {
    const headers = { ...req.headers, "x-forwarded-proto": "https" };
    const forwarded = httpRequest(upstream + req.url, { method: req.method, headers }, (response) => {
      res.writeHead(response.statusCode, response.headers);
      response.pipe(res);
    });
    forwarded.on("error", () => { res.writeHead(502).end(); });
    req.pipe(forwarded);
  });
}

async function ready(url) {
  for (let attempt = 0; attempt < 100; attempt++) {
    try { if ((await fetch(url)).ok) return; } catch { /* Arranque en curso. */ }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error(`Servidor inaccesible en ${url}`);
}

export async function lab(run) {
  const flutterDir = path.resolve(process.env.M04_FLUTTER_DIST ?? ".");
  assert(fs.existsSync(path.join(flutterDir, "main.dart.js")), "Configura M04_FLUTTER_DIST con el build release.");
  assert.equal(process.env.M04_TEST_DATABASE_URL, "postgresql://uam_m04@127.0.0.1:55449/postgres", "Usa el clúster temporal M04.");
  const admin = new Client({ connectionString: process.env.M04_TEST_DATABASE_URL });
  const db = "uam_test_m04_" + process.pid;
  const target = new URL(process.env.M04_TEST_DATABASE_URL);
  target.pathname = "/" + db;
  fs.mkdirSync(output, { recursive: true });
  const children = [];
  let browser, prisma, created = false;
  const servers = [];
  const tls = { key: fs.readFileSync(process.env.M04_TLS_KEY), cert: fs.readFileSync(process.env.M04_TLS_CERT) };
  const env = { ...process.env, ...requireBackend("./scripts/test-privacy-env.cjs"), DATABASE_URL: target.href,
    DOTENV_CONFIG_PATH: path.join(backend, ".env.test-does-not-exist"), JWT_SECRET: "m04-synthetic-isolated-test-key-at-least-32",
    NODE_ENV: "test", PORT: "5059", CORS_ORIGIN: Object.values(origins).join(","), MAIL_MODE: "disabled", AI_EXTERNAL_ENABLED: "false",
    AI_MATCH_ENABLED: "false", AI_MATCH_MAX_JOBS: "0", AUTH_RATE_LIMIT_MAX: "500",
  };
  for (const key of Object.keys(env)) if (/^(SMTP_|CLOUDINARY_|GEMINI_|OPENAI_|OLLAMA_|AI_API_KEY$|MAIL_FROM$)/.test(key)) delete env[key];
  function start(args, cwd, variables) {
    const child = spawn(process.execPath, args, { cwd, env: variables, stdio: "ignore", windowsHide: true });
    children.push(child);
    return child;
  }
  try {
    await admin.connect();
    await admin.query(`CREATE DATABASE "${db}"`);
    created = true;
    const migrate = spawnSync(process.execPath, ["node_modules/prisma/build/index.js", "migrate", "deploy"], { cwd: backend, env, stdio: "ignore" });
    assert.equal(migrate.status, 0, "Migraciones en la base sintética");
    prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: target.href }) });
    const ids = await seed(prisma);
    start(["src/index.js"], backend, env);
    await ready(internalApi + "/api/health");
    start(["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", "3000"], next, { ...process.env, NEXT_PUBLIC_API_URL: api });
    await ready("http://127.0.0.1:3000/role-selection");
    servers.push(staticServer(flutterDir, tls).listen(3448, "127.0.0.1"),
      proxy(tls, "http://127.0.0.1:3000").listen(3449, "127.0.0.1"),
      proxy(tls, internalApi).listen(5449, "127.0.0.1"));
    await Promise.all(servers.map((server) => server.listening ? undefined : once(server, "listening")));
    const executablePath = process.env.M04_CHROME ?? "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
    browser = await chromium.launch({ executablePath, headless: true, args: ["--ignore-certificate-errors"] });
    await run({ browser, prisma, ids, flutterDir, next });
  } finally {
    await browser?.close();
    for (const server of servers) { server.closeAllConnections(); server.close(); }

    for (const process of children) {
      if (process.exitCode === null) { const stopped = once(process, "exit"); process.kill(); await stopped; }
    }
    await prisma?.$disconnect();
    if (created) await admin.query(`DROP DATABASE "${db}" WITH (FORCE)`);
    await admin.end();
  }
}
