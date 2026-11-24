const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
if (process.env.RUN_DATABASE_TESTS !== "1") {
  test(
    "registro CIF primero requiere PostgreSQL aislado",
    { skip: true },
    () => {},
  );
} else {
  const target = new URL(process.env.TEST_DATABASE_URL || "invalid:");
  if (
    !["localhost", "127.0.0.1"].includes(target.hostname) ||
    !/^\/uam_test_[a-z0-9_]+$/.test(target.pathname)
  )
    throw Error("Base no aislada");
  process.env.DATABASE_URL = target.href;
  process.env.JWT_SECRET = "fixture-review-secret-with-at-least-32-characters";
  process.env.OTP_SECRET = "fixture-review-otp-with-at-least-32-characters";
  const dotenvPath = require.resolve("dotenv");
  require.cache[dotenvPath] = {
    id: dotenvPath,
    filename: dotenvPath,
    loaded: true,
    exports: { config: () => ({}) },
  };
  test("CIF→credenciales→OTP→precarga privada→revisión, sin aprobar egresados", async (t) => {
    const fs = require("node:fs/promises"),
      path = require("node:path"),
      os = require("node:os");
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), "uam-review-test-"));
    process.env.INSTITUTIONAL_ROSTER_DIR = path.join(dir, "rosters");
    const db = require("../src/config/prisma");
    const app = require("../src/index");
    const server = await new Promise((resolve) => {
      const s = app.listen(0, "127.0.0.1", () => resolve(s));
    });
    t.after(async () => {
      await new Promise((r) => server.close(r));
      await db.$disconnect();
      if (
        path.dirname(dir) !== path.resolve(os.tmpdir()) ||
        !path.basename(dir).startsWith("uam-review-test-")
      )
        throw Error("Ruta inesperada");
      await fs.rm(dir, { recursive: true, force: true });
    });
    const url = "http://127.0.0.1:" + server.address().port + "/api";
    async function api(endpoint, { method = "GET", body, token } = {}) {
      const res = await fetch(url + endpoint, {
        method,
        headers: {
          ...(body ? { "Content-Type": "application/json" } : {}),
          ...(token ? { Authorization: "Bearer " + token } : {}),
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
      return { status: res.status, body: await res.json() };
    }
    const run = crypto.randomUUID().replaceAll("-", "");
    const admin = await db.user.create({
      data: {
        email: run + "@example.invalid",
        role: "ADMIN",
        passwordHash: "fixture",
      },
    });
    const ExcelJS = require("exceljs");
    const book = new ExcelJS.Workbook();
    const sheet = book.addWorksheet("Padron");
    sheet.addRow([
      "cif",
      "academicStatus",
      "firstName",
      "lastName",
      "email",
      "major",
      "active",
      "graduationYear",
      "gender",
      "faculty",
    ]);
    const rows = [];
    for (const role of ["STUDENT", "ALUMNI"]) {
      const row = {
        cif: "26" + String(crypto.randomInt(0, 1000000)).padStart(6, "0"),
        role,
        email: role.toLowerCase() + run + "@uamv.edu.ni",
      };
      rows.push(row);
      sheet.addRow([
        row.cif,
        role,
        "Ana María",
        "López Pérez",
        row.email,
        "Ingeniería en Sistemas de Información",
        true,
        2027,
        "Femenino",
        "Ingeniería",
      ]);
    }
    await require("../src/services/institutionalRosterSource").activateRoster({
      buffer: Buffer.from(await book.xlsx.writeBuffer()),
      actorUserId: admin.id,
    });
    for (const row of rows) {
      const check = await api("/auth/institutional-check", {
        method: "POST",
        body: { cif: row.cif },
      });
      assert.equal(check.status, 200);
      assert.equal(check.body.data.eligible, true);
      assert.equal(JSON.stringify(check.body).includes("López"), false);
      assert.equal("email" in check.body.data, false);
      const body = {
        cif: row.cif,
        role: row.role,
        email: row.email,
        password: "PruebaClave2026!",
        consentAccepted: true,
        consentVersion: "pilot-2026-10-24",
        prefillFromRoster: true,
      };
      const registered = await api("/auth/register/student", {
        method: "POST",
        body,
      });
      assert.equal(registered.status, 201, JSON.stringify(registered.body));
      assert.equal(JSON.stringify(registered.body).includes("López"), false);
      const user = await db.user.findUnique({
        where: { email: row.email },
        include: { studentProfile: true },
      });
      assert.equal(user.studentProfile.firstName, "");
      assert.equal(user.studentProfile.major, "");
      const unverified = await api("/auth/registration-review");
      assert.equal(unverified.status, 401);
      const challenge = await db.emailVerificationChallenge.findUnique({
        where: { userId: user.id },
      });
      const message = await db.notification.findFirst({
        where: { userId: user.id, type: "SECURITY", channel: "EMAIL" },
        orderBy: { createdAt: "desc" },
      });
      const code =
        require("../src/services/securityChallengeService").decryptSecurityMail(
          message.metadata.securityPayload,
        ).code;
      const bad = await api("/auth/email-verification/confirm", {
        method: "POST",
        body: {
          requestId: challenge.id,
          code: code === "999999" ? "999998" : "999999",
          reviewRegistration: true,
        },
      });
      assert.equal(bad.status, 400);
      assert.equal(
        (await db.studentProfile.findUnique({ where: { userId: user.id } }))
          .firstName,
        "",
      );
      const confirmed = await api("/auth/email-verification/confirm", {
        method: "POST",
        body: { requestId: challenge.id, code, reviewRegistration: true },
      });
      assert.equal(confirmed.status, 200, JSON.stringify(confirmed.body));
      const token = confirmed.body.data.reviewToken;
      assert.ok(token);
      assert.equal((await api("/profile/student", { token })).status, 401);
      assert.equal(
        (await api("/auth/registration-review", { token: "wrong" })).status,
        401,
      );
      const profile = await api("/auth/registration-review", { token });
      assert.equal(profile.status, 200, JSON.stringify(profile.body));
      assert.equal(profile.body.data.firstName, "Ana María");
      assert.equal(profile.body.data.lastName, "López Pérez");
      assert.equal(profile.body.data.graduationYear, 2027);
      assert.equal(profile.body.data.email, row.email);
      const fields = {
        firstName: "Ana María",
        lastName: "López Pérez",
        major: profile.body.data.major,
        gender: "Mujer",
        graduationYear: 2028,
      };
      assert.equal(
        (
          await api("/auth/registration-review", {
            method: "PUT",
            token,
            body: { ...fields, email: "ajeno@example.invalid" },
          })
        ).status,
        400,
      );
      assert.equal(
        (
          await api("/auth/registration-review", {
            method: "PUT",
            token,
            body: fields,
          })
        ).status,
        200,
      );
      assert.equal(
        (await db.studentProfile.findUnique({ where: { userId: user.id } }))
          .graduationYear,
        2028,
      );
      assert.equal(
        (await db.user.findUnique({ where: { id: user.id } })).approvalStatus,
        row.role === "STUDENT" ? "APPROVED" : "PENDING",
      );
      const login = await api("/auth/login", {
        method: "POST",
        body: { email: row.email, password: body.password },
      });
      assert.equal(login.status, 200);
      assert.equal(login.body.data.requiresEmailVerification, false);
      await db.user.update({
        where: { id: user.id },
        data: { authVersion: { increment: 1 } },
      });
      assert.equal(
        (await api("/auth/registration-review", { token })).status,
        401,
      );
    }
  });
}
