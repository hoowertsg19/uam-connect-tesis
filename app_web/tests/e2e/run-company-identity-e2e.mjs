import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:net";
import path from "node:path";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";

const target = new URL(process.env.T16_DATABASE_URL || "http://invalid");
assert.equal(target.protocol, "postgresql:");
assert.equal(target.hostname, "127.0.0.1");
assert.equal(target.username, "t16_owner");
assert.match(target.pathname, /^\/uam_t16_[a-f0-9]{8}$/);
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
await runM02a(async ({ context, prisma, company, webUrl, apiUrl }) => {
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
      role: "ADMIN", email: "t16-admin@example.invalid", passwordHash: company.passwordHash,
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
    const profile = await prisma.companyProfile.findUniqueOrThrow({ where: { userId: company.id } });
    await owner.goto(webUrl + "/company-profile");
    await staff.goto(adminUrl + "/dashboard/empresas");
    const ownerPanel = owner.getByRole("region", { name: "Solicitudes de modificación" });
    await ownerPanel.getByRole("button", { name: "Solicitar modificación" }).press("Enter");
    await staff.getByRole("button", { name: "Ver solicitudes", exact: true }).click();

    async function submit(field, value) {
      await ownerPanel.getByRole("button", { name: "Nueva solicitud" }).click();
      await ownerPanel.getByRole("checkbox", { name: "Cambiar " + field }).check();
      await ownerPanel.getByLabel("Valor propuesto para " + field).fill(value);
      await ownerPanel.getByLabel("Motivo de la solicitud").fill("Solicitud de prueba sintética");
      await ownerPanel.getByRole("button", { name: "Revisar envío" }).press("Enter");
      await owner.getByRole("dialog", { name: "Enviar solicitud de modificación" })
        .getByRole("button", { name: "Confirmar envío" }).press("Enter");
      await ownerPanel.getByText("Solicitud registrada.", { exact: true }).waitFor();
    }

    await submit("Razón social", "Razón social aprobada T16");
    assert.equal(await owner.getByLabel("Razón social", { exact: true }).inputValue(), profile.companyName);
    await staff.getByRole("button", { name: "Actualizar lista" }).click();
    await staff.getByRole("button", { name: "Abrir expediente de " + profile.companyName }).click();
    const dossier = staff.getByRole("region", { name: "Expediente de modificación" });
    await dossier.getByText("Razón social aprobada T16", { exact: true }).waitFor();
    await dossier.getByRole("button", { name: "Aprobar", exact: true }).click();
    const approval = staff.getByRole("dialog", { name: "Confirmar aprobación" });
    await approval.getByLabel("Motivo de la decisión").fill("Conforme a la verificación sintética");
    await approval.getByRole("button", { name: "Confirmar decisión" }).click();
    await staff.getByText("Identidad aprobada y actualizada.", { exact: true }).waitFor();
    await ownerPanel.getByRole("button", { name: "Actualizar historial" }).click();
    await ownerPanel.getByRole("button", { name: /^Aprobada · Razón social/ }).click();
    await ownerPanel.getByRole("button", { name: "Actualizar perfil verificado" }).click();
    await owner.waitForFunction(() => document.getElementById("company-name")?.value === "Razón social aprobada T16");

    await submit("Responsable registrado", "Responsable propuesto QA");
    await staff.getByRole("button", { name: "Actualizar lista" }).click();
    await staff.getByRole("button", { name: "Abrir expediente de Razón social aprobada T16" }).click();
    await dossier.getByRole("button", { name: "Rechazar", exact: true }).click();
    const denial = staff.getByRole("dialog", { name: "Confirmar rechazo" });
    await denial.getByLabel("Motivo de la decisión").fill("Motivo visible de rechazo en QA");
    await denial.getByRole("button", { name: "Confirmar decisión" }).click();
    await staff.getByText("Solicitud rechazada.", { exact: true }).waitFor();
    await ownerPanel.getByRole("button", { name: "Actualizar historial" }).click();
    await ownerPanel.getByRole("button", { name: /^Rechazada · Responsable/ }).click();
    await ownerPanel.getByText("Motivo visible de rechazo en QA", { exact: true }).waitFor();

    await submit("NIF/RUC", "J0310000008123");
    await staff.getByRole("button", { name: "Actualizar lista" }).click();
    await staff.getByRole("button", { name: "Abrir expediente de Razón social aprobada T16" }).click();
    await dossier.getByText("J0310000008123", { exact: true }).waitFor();
    await ownerPanel.getByRole("button", { name: "Retirar solicitud" }).click();
    await owner.getByRole("dialog", { name: "Retirar solicitud" }).getByRole("button", { name: "Confirmar retirada" }).click();
    await ownerPanel.getByText("Solicitud cancelada.", { exact: true }).waitFor();
    await dossier.getByRole("button", { name: "Aprobar", exact: true }).click();
    const stale = staff.getByRole("dialog", { name: "Confirmar aprobación" });
    await stale.getByLabel("Motivo de la decisión").fill("La decisión concurrente debe fallar");
    await stale.getByRole("button", { name: "Confirmar decisión" }).click();
    await staff.getByText(/La solicitud ya fue resuelta/).waitFor();
    await dossier.getByRole("button", { name: "Recargar expediente" }).click();
    await dossier.getByRole("heading", { name: /Cancelada/ }).waitFor();
    const current = await prisma.companyProfile.findUniqueOrThrow({ where: { id: profile.id } });
    assert.equal(current.profileRevision, profile.profileRevision + 1);
    assert.equal(current.nif, profile.nif);
    assert.equal(current.contactName, profile.contactName);
    assert.equal(current.approvalStatus, profile.approvalStatus);
    for (const width of [320, 390, 768, 1024, 1440]) {
      await owner.setViewportSize({ width, height: 860 });
      assert.equal(await owner.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, "Perfil a " + width);
    }
    assert.deepEqual(crashes, []);
    console.log("[T16] Chromium aprobó creación, aprobación, rechazo, retirada, teclado y cinco anchos del perfil.");
  } finally {
    if (adminApp.exitCode === null) {
      const ended = once(adminApp, "exit");
      adminApp.kill();
      await ended;
    }
  }
}, { dashboardOnly: true, additionalWebOrigin: adminUrl });
