import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:net";
import path from "node:path";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";

const target = new URL(process.env.T17_DATABASE_URL || "http://invalid");
assert.equal(target.protocol, "postgresql:");
assert.equal(target.hostname, "127.0.0.1");
assert.equal(target.username, "t17_owner");
assert.match(target.pathname, /^\/uam_t17_[a-f0-9]{8}$/);
assert.ok(target.port && target.port !== "5432");
const backend = createRequire(new URL("../../../backend_api/package.json", import.meta.url));
Object.assign(process.env, backend("./scripts/test-privacy-env.cjs"), {
  DATABASE_URL: target.href, MAIL_MODE: "disabled", PUSH_ENABLED: "false", AI_EXTERNAL_ENABLED: "false",
  ACADEMIC_SCHEDULE_AI_ENABLED: "false",
});

const listener = createServer().listen(0, "127.0.0.1");
await once(listener, "listening");
const port = listener.address().port;
await new Promise((resolve) => listener.close(resolve));
const adminUrl = "http://127.0.0.1:" + port;
const adminDir = path.resolve("..", "web_admin");
const cli = path.join(adminDir, "node_modules", "next", "dist", "bin", "next");
const launch = (args, apiUrl) => spawn(process.execPath, [cli, ...args], {
  cwd: adminDir, env: { ...process.env, NODE_ENV: "production", NEXT_PUBLIC_API_URL: apiUrl },
  stdio: ["ignore", "inherit", "inherit"],
});

const { runM02a } = await import("./run-m02a-e2e.mjs");
await runM02a(async ({ context, prisma, company, student, webUrl, apiUrl }) => {
  const built = launch(["build"], apiUrl);
  const [buildCode] = await once(built, "exit");
  assert.equal(buildCode, 0);
  const adminApp = launch(["start", "-H", "127.0.0.1", "-p", String(port)], apiUrl);
  try {
    const deadline = Date.now() + 25000;
    while (true) {
      const ready = await fetch(adminUrl).then((response) => response.ok).catch(() => false);
      if (ready) break;
      assert.ok(Date.now() < deadline, "El panel administrativo no se inició.");
      await new Promise((resolve) => setTimeout(resolve, 200));
    }

    const admin = await prisma.user.create({ data: {
      role: "ADMIN", email: "t17-admin@example.invalid", passwordHash: company.passwordHash,
      adminProfile: { create: { firstName: "QA", lastName: "Administración", isActive: true } },
    } });
    const auth = async (email) => {
      const response = await context.request.post(apiUrl + "/auth/login", { data: { email, password: "PassTest123!" } });
      assert.equal(response.status(), 200);
      return (await response.json()).data;
    };
    const ownerSession = await auth(company.email);
    const adminSession = await auth(admin.email);
    const owner = await context.newPage();
    const staff = await context.newPage();
    const crashes = [];
    for (const page of [owner, staff]) page.on("pageerror", (error) => crashes.push(error.message));
    await owner.addInitScript((token) => {
      const binding = "DDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDD";
      window.name = "uam.session.v2:" + binding;
      sessionStorage.setItem("uam.session.v2", JSON.stringify({ v: 2, binding, jwt: token }));
    }, ownerSession.token);
    await staff.addInitScript(({ token, user }) => {
      sessionStorage.setItem("uam_admin_token", token);
      sessionStorage.setItem("uam_admin_user", JSON.stringify({ ...user, mustChangePassword: false }));
    }, adminSession);

    const initial = await prisma.companyProfile.findUniqueOrThrow({ where: { userId: company.id } });
    const job = await prisma.job.findFirstOrThrow({ where: { companyProfileId: initial.id, status: "OPEN" } });
    const staffCase = "/dashboard/empresas/" + initial.id;
    await staff.goto(adminUrl + staffCase);
    await owner.goto(webUrl + "/company-vacancies");
    await owner.getByText(job.title, { exact: true }).first().waitFor();
    const suspend = staff.getByRole("button", { name: "Suspender empresa", exact: true });
    await suspend.press("Enter");
    const confirmation = staff.getByRole("dialog", { name: "Confirmar suspensión" });
    await confirmation.getByText(/postulaciones pendientes/).waitFor();
    assert.equal(await confirmation.getByRole("button", { name: "Confirmar suspensión" }).isDisabled(), true);
    await confirmation.getByLabel("Motivo obligatorio").fill("Motivo administrativo T17 QA");
    await confirmation.getByRole("button", { name: "Confirmar suspensión" }).click();
    await staff.getByText("Suspensión registrada.", { exact: true }).waitFor();

    await owner.goto(webUrl + "/company-vacancies/new");
    await owner.getByRole("heading", { name: "Empresa suspendida" }).waitFor();
    for (const width of [320, 390, 768, 1024, 1440]) {
      await owner.setViewportSize({ width, height: 850 });
      assert.equal(await owner.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, "Suspensión a " + width);
    }
    await owner.getByRole("link", { name: "Consultar avisos" }).click();
    await owner.getByText(/Tu empresa fue suspendida administrativamente/).first().waitFor();
    assert.equal(await owner.getByText("Motivo administrativo T17 QA").count(), 0);

    const participantSession = await auth(student.email);
    const participant = await context.newPage();
    participant.on("pageerror", (error) => crashes.push(error.message));
    await participant.addInitScript((token) => {
      const binding = "EEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEE";
      window.name = "uam.session.v2:" + binding;
      sessionStorage.setItem("uam.session.v2", JSON.stringify({ v: 2, binding, jwt: token }));
    }, participantSession.token);
    await participant.goto(webUrl + "/student-vacancies/" + job.id);
    await participant.getByText(/oportunidad no está disponible|no se pudo cargar|oportunidad no encontrada/i).first().waitFor();

    await owner.goto(webUrl + "/company-vacancies");
    await owner.getByRole("heading", { name: "Empresa suspendida" }).waitFor();
    await staff.getByRole("button", { name: "Reactivar empresa" }).click();
    const reactivation = staff.getByRole("dialog", { name: "Confirmar reactivación" });
    await reactivation.getByText(/Motivo administrativo T17 QA/).waitFor();
    await reactivation.getByLabel("Motivo obligatorio").fill("Reactivación administrativa T17 QA");
    await reactivation.getByRole("button", { name: "Confirmar reactivación" }).click();
    await staff.getByText("Reactivación registrada.", { exact: true }).waitFor();
    await reactivation.waitFor({ state: "hidden" });
    await staff.getByText("Reactivación administrativa T17 QA", { exact: true }).waitFor();
    await owner.getByRole("button", { name: "Actualizar estado" }).press("Enter");
    await owner.getByText("Requiere revisión para volver al catálogo", { exact: true }).first().waitFor();
    const hide = await context.request.get(apiUrl + "/participants/jobs/" + job.id, {
      headers: { Authorization: "Bearer " + participantSession.token },
    });
    assert.equal(hide.status(), 404);
    assert.deepEqual(crashes, []);
    console.log("[T17] Chromium aprobó el flujo completo de suspensión y reactivación con historial, enlace directo y aviso en cinco anchos.");
  } finally {
    if (adminApp.exitCode === null) {
      const ended = once(adminApp, "exit");
      adminApp.kill();
      await ended;
    }
  }
}, { dashboardOnly: true, additionalWebOrigin: adminUrl });
