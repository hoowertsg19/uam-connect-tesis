import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import { createRequire } from "node:module";
import { origin, startProxy, flutterUrl, flutterSemantics, nextLogin, expectFlutterText } from "./m07-cutover.mjs";

const phoneFromFlutter = "+506 22780000";
const phoneFromNext = "+507 88882818";
const identityName = "Razón social sintética T18";
const fixturePassword = "PassTest123!";
const backend = createRequire(new URL("../../../backend_api/package.json", import.meta.url));

function flutterItem(page, name) {
  return page.getByRole("button", { name }).or(page.getByLabel(name)).or(page.getByText(name)).first();
}

async function visibleFlutter(page, target) {
  await flutterSemantics(page);
  for (let attempt = 0; attempt < 12 && !await target.isVisible(); attempt++) {
    await page.mouse.move(760, 620);
    await page.mouse.wheel(0, attempt === 7 ? -4200 : 600);
    await target.waitFor({ timeout: 350 }).catch(() => {});
  }
  await target.waitFor({ timeout: 6000 });
  return target;
}

async function flutterTextInput(page, name, value) {
  const field = await visibleFlutter(page, page.getByRole("textbox", { name }).first());
  await field.pressSequentially("inicio", { delay: 70 });
  await page.keyboard.press("Control+A");
  await page.keyboard.press("Backspace");
  await page.keyboard.type(value, { delay: 55 });
}

const responseFor = (page, suffix, method) => page.waitForResponse(
  (response) => new URL(response.url()).pathname.endsWith(suffix) && response.request().method() === method,
);
async function assertStatus(wait, expected) {
  const response = await wait;
  assert.equal(response.status(), expected, new URL(response.url()).pathname + " " + await response.text());
}

export async function verifyCrossPlatform({ context, prisma, student, company, data, webUrl, apiUrl, output, flutterDir, tls }) {
  const proxy = await startProxy(flutterDir, webUrl, apiUrl, tls);
  const employer = await context.newPage();
  const participant = await context.newPage();
  const done = [];
  const failures = [];
  async function check(label, action, page) {
    try {
      await action();
      done.push(label);
      console.log("[T18] OK " + label);
    } catch (error) {
      const tree = (await page.locator("body").ariaSnapshot({ timeout: 2500 }).catch(() => "")).replaceAll(fixturePassword, "[redactado]");
      failures.push({ label, error: String(error), route: new URL(page.url()).pathname + new URL(page.url()).hash, tree });
      console.error("[T18] FAIL " + label + " · " + String(error).split("\n")[0]);
    }
  }
  async function login(account) {
    const response = await context.request.post(apiUrl + "/auth/login", { data: { email: account.email, password: fixturePassword } });
    assert.equal(response.status(), 200);
    return (await response.json()).data.token;
  }
  async function api(token, pathname, { method = "GET", body, status = 200 } = {}) {
    const response = await context.request.fetch(apiUrl + pathname, { method,
      headers: { Authorization: "Bearer " + token }, ...(body && { data: body }) });
    const payload = await response.json();
    assert.equal(response.status(), status, pathname + " " + JSON.stringify(payload));
    return payload.data;
  }

  async function createOpening(title) {
    const fields = { title, description: "Convocatoria sintética para confirmar sincronización de postulaciones.",
      requirements: "Pruebas de integración", location: "Managua", modality: "REMOTE", opportunityType: "VACANCY",
      targetCareers: ["Ingeniería en Sistemas de Información"], sector: "Tecnología", slotsAvailable: 2, applicationLimit: 10,
      schedule: "Tiempo completo", contactDetails: "qa@example.invalid", benefitsConditions: "Capacitación" };
    const job = await prisma.job.create({ data: { ...fields, status: "OPEN", companyProfileId: data.profile.id, publishedAt: new Date() } });
    const version = await prisma.jobVersion.create({ data: { ...fields, jobId: job.id, versionNumber: 1 } });
    return prisma.job.update({ where: { id: job.id }, data: { currentVersionId: version.id } });
  }

  try {
    await employer.setViewportSize({ width: 1500, height: 1200 });
    await participant.setViewportSize({ width: 1500, height: 1200 });
    const reviewer = await prisma.user.create({ data: { role: "ADMIN", email: "t18-admin@example.invalid",
      passwordHash: company.passwordHash, adminProfile: { create: { firstName: "Revisor", lastName: "QA", isActive: true } } } });
    const profile = await prisma.studentProfile.findUniqueOrThrow({ where: { userId: student.id } });
    const workbook = new (backend("exceljs").Workbook)();
    workbook.addWorksheet("Padron").addRows([
      ["cif", "academicStatus", "fullName", "email", "major", "active", "graduationYear", "gender", "faculty"],
      [profile.cif, "STUDENT", "Participante sintético T18", student.email, profile.major, true],
    ]);
    await backend("./src/services/institutionalRosterSource").createRosterSource({ db: prisma })
      .activateRoster({ buffer: Buffer.from(await workbook.xlsx.writeBuffer()), actorUserId: reviewer.id });
    const adminToken = await login(reviewer);
    const companyToken = await login(company);
    const companyRecord = "/admin/workspace/companies/" + data.profile.id + "/operation-status";
    const fromFlutter = await createOpening("T18 aplicación iniciada desde Flutter");
    const fromNext = await createOpening("T18 aplicación iniciada desde Next");

    proxy.select("next");
    await nextLogin(employer, company, true);
    await nextLogin(participant, student);

    await check("Solicitud T16 desde Flutter, decisión de administración y perfil actualizado en Next.js", async () => {
      proxy.select("flutter");
      await employer.goto(flutterUrl("/company-profile"));
      await (await visibleFlutter(employer, flutterItem(employer, /^Solicitar modificación/i))).click();
      await (await visibleFlutter(employer, flutterItem(employer, /^Nueva solicitud$/i))).click();
      await (await visibleFlutter(employer, employer.getByRole("checkbox", { name: /Cambiar Razón social/i }))).click();
      await flutterTextInput(employer, /Valor propuesto para Razón social/i, identityName);
      await flutterTextInput(employer, /Motivo de la solicitud/i, "Revisión cruzada sintética T18");
      await (await visibleFlutter(employer, flutterItem(employer, /^Revisar envío$/i))).click();
      const sendIdentity = await visibleFlutter(employer, flutterItem(employer, /^Confirmar envío$/i));
      const submitted = responseFor(employer, "/api/company/profile/identity-changes", "POST");
      await sendIdentity.click();
      const submission = await submitted;
      assert.equal(submission.status(), 201, await submission.text());
      const sentName = submission.request().postDataJSON().proposed.companyName;
      assert.match(sentName, /T18$/);
      const { pendingId } = await api(companyToken, "/company/profile/identity-changes");
      await api(adminToken, "/admin/workspace/companies/identity-changes/" + pendingId + "/decision",
        { method: "POST", body: { decision: "APPROVED", reason: "Revisión sintética T18" } });
      proxy.select("next");
      await employer.goto(origin + "/company-profile");
      const verified = employer.getByLabel("Razón social", { exact: true });
      await verified.waitFor();
      await employer.waitForFunction((value) => document.getElementById("company-name")?.value === value, sentName);
    }, employer);

    await check("Edición de perfil Flutter → Next.js → Flutter", async () => {
      proxy.select("flutter");
      await employer.goto(flutterUrl("/company-profile"));
      await (await visibleFlutter(employer, flutterItem(employer, /^Editar perfil$/i))).click();
      const prefix = await visibleFlutter(employer, flutterItem(employer, /\+505$/));
      await prefix.click();
      await (await visibleFlutter(employer, flutterItem(employer, /\+506$/))).click();
      const saveProfile = await visibleFlutter(employer, flutterItem(employer, /^Guardar Cambios$/i));
      await Promise.all([assertStatus(responseFor(employer, "/api/company/profile", "PATCH"), 200), saveProfile.click()]);

      proxy.select("next");
      await employer.goto(origin + "/company-profile");
      const phone = employer.getByLabel("Teléfono personal del reclutador", { exact: true });
      await phone.waitFor();
      await employer.waitForFunction((value) => Array.from(document.querySelectorAll("input"))
        .some((input) => input.value === value), phoneFromFlutter);
      assert.equal(await phone.inputValue(), phoneFromFlutter);
      await employer.getByRole("button", { name: "Editar perfil" }).click();
      await phone.fill(phoneFromNext);
      const nextSave = responseFor(employer, "/api/company/profile", "PATCH");
      await employer.getByRole("button", { name: "Guardar cambios del perfil" }).click();
      await assertStatus(nextSave, 200);

      proxy.select("flutter");
      const profileRead = responseFor(employer, "/api/company/profile", "GET");
      await employer.goto(flutterUrl("/company-profile"));
      const storedProfile = await profileRead;
      assert.equal(storedProfile.status(), 200);
      assert.equal((await storedProfile.json()).data.phone, phoneFromNext);
      await visibleFlutter(employer, employer.getByRole("button", { name: /\+507$/ }));
    }, employer);

    await check("Ambas postulaciones y su CV se conservan entre clientes", async () => {
      proxy.select("flutter");
      await participant.goto(flutterUrl("/student-job-detail/" + fromFlutter.id));
      const apply = await visibleFlutter(participant, flutterItem(participant, /^Postularme$/i));
      await apply.click();
      const savedCv = flutterItem(participant, /^Usar el CV del perfil$/i);
      if (await savedCv.isVisible()) await savedCv.click();
      const send = await visibleFlutter(participant, flutterItem(participant, /^Confirmar y enviar$/i));
      await Promise.all([assertStatus(responseFor(participant, "/api/participants/jobs/" + fromFlutter.id + "/apply", "POST"), 201), send.click()]);
      proxy.select("next");
      await participant.goto(origin + "/student-applications");
      await participant.getByText(fromFlutter.title, { exact: true }).first().waitFor();
      await participant.goto(origin + "/student-vacancies/" + fromNext.id);
      await participant.getByRole("button", { name: "Postularme", exact: true }).click();
      const dialog = participant.getByRole("dialog");
      await dialog.getByRole("radio", { name: "Usar el CV de mi perfil" }).check();
      const nextApply = responseFor(participant, "/api/participants/jobs/" + fromNext.id + "/apply", "POST");
      await dialog.getByRole("button", { name: "Confirmar y enviar" }).click();
      await assertStatus(nextApply, 201);
      proxy.select("flutter");
      await participant.goto(flutterUrl("/student-dashboard?tab=apps"));
      await expectFlutterText(participant, fromNext.title);
      const applications = await prisma.application.findMany({ where: { userId: student.id, jobId: { in: [fromFlutter.id, fromNext.id] } } });
      assert.equal(applications.length, 2);
      assert.ok(applications.every((row) => row.status === "PENDING" && row.cvDocumentId === data.document.id));
    }, participant);

    await check("Suspensión y reactivación T17 se reflejan en Flutter y Next.js con vacantes fuera del catálogo", async () => {
      proxy.select("next");
      const transition = (target, revision) => api(adminToken, companyRecord, {
        method: "PATCH", body: { target, revision, reason: "Decisión administrativa sintética T18", requestKey: crypto.randomBytes(16).toString("hex") },
      });
      await transition("SUSPENDED", 0);
      await employer.goto(origin + "/company-vacancies/new");
      await employer.getByRole("heading", { name: "Empresa suspendida" }).waitFor();
      proxy.select("flutter");
      await employer.goto(flutterUrl("/create-vacancy"));
      await expectFlutterText(employer, "Empresa suspendida");
      await transition("ENABLED", 1);
      await (await visibleFlutter(employer, flutterItem(employer, /Actualizar estado/))).click();
      await visibleFlutter(employer, employer.getByRole("button", { name: "Guardar como borrador", exact: true }));
      proxy.select("next");
      await employer.goto(origin + "/company-vacancies");
      await employer.getByText("Requiere revisión para volver al catálogo", { exact: true }).first().waitFor();
      const participantToken = await login(student);
      await api(participantToken, "/participants/jobs/" + fromFlutter.id, { status: 404 });
    }, employer);
    await fs.writeFile(path.join(output, "resultado.json"), JSON.stringify({ status: failures.length ? "FAIL" : "PASS", completed: done, failures }, null, 2));
    assert.equal(failures.length, 0, failures.map((item) => item.label).join("; "));
  } finally {
    await Promise.allSettled([employer.close(), participant.close()]);
    await proxy.close();
  }
}
