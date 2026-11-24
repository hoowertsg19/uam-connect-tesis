"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { createMailer } = require("../src/utils/mailer");

test("verificación Gmail usa TLS465 y autentica sin enviar correo", async () => {
  let options;
  let verified = 0;
  const mailer = createMailer({
    env: {
      MAIL_MODE: "smtp",
      SMTP_HOST: "smtp.gmail.com",
      SMTP_PORT: "465",
      SMTP_USER: "demo@example.test",
      SMTP_PASS: "synthetic-new-password",
      MAIL_FROM: "UAM Connect <demo@example.test>",
    },
    createTransport: (value) => {
      options = value;
      return {
        async verify() {
          verified++;
          return true;
        },
        sendMail() {
          assert.fail("La comprobación nunca debe enviar un mensaje");
        },
      };
    },
  });
  assert.equal(await mailer.verify(), true);
  assert.equal(verified, 1);
  assert.equal(options.secure, true);
  assert.equal(options.port, 465);
  assert.equal(options.auth.pass, "synthetic-new-password");
});

test("correo desactivado rechaza verificación sin abrir conexión", async () => {
  const mailer = createMailer({
    env: { MAIL_MODE: "disabled" },
    createTransport() {
      assert.fail("Sin configuración no se crea conexión");
    },
  });
  await assert.rejects(
    mailer.verify(),
    (error) => error.code === "MAIL_BLOCKED",
  );
});

test("CLI clasifica autenticación fallida sin divulgar respuesta ni credenciales", async () => {
  const { verifyMail } = require("../scripts/verify-mail.cjs");
  const logs = [];
  let closed = false;
  const exit = await verifyMail({
    mailer: {
      ready: true,
      async verify() {
        throw Object.assign(
          new Error("private-user@example.test private-password smtp-response"),
          { code: "EAUTH", response: "private-password" },
        );
      },
      close() {
        closed = true;
      },
    },
    write: (line) => logs.push(line),
  });
  assert.equal(exit, 1);
  assert.equal(JSON.parse(logs[0]).code, "SMTP_AUTH_FAILED");
  assert.equal(closed, true);
  assert.doesNotMatch(
    logs.join(""),
    /private-user|private-password|smtp-response/,
  );
});

test("entrada CLI no interactiva nunca imprime el objeto dotenv ni valores privados", () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "uam-mail-verify-"));
  try {
    fs.writeFileSync(
      path.join(directory, ".env"),
      "MAIL_MODE=disabled\nSMTP_PASS=private-file-secret\nSMTP_USER=private-user@example.test\n",
    );
    const result = spawnSync(
      process.execPath,
      [path.resolve(__dirname, "../scripts/verify-mail.cjs")],
      {
        cwd: directory,
        env: { ...process.env, MAIL_MODE: "disabled" },
        encoding: "utf8",
      },
    );
    assert.equal(result.status, 1);
    assert.equal(JSON.parse(result.stdout.trim()).code, "MAIL_DISABLED");
    assert.doesNotMatch(
      result.stdout + result.stderr,
      /private-file-secret|private-user|parsed:|SMTP_PASS/,
    );
  } finally {
    // Sólo se retira el directorio exacto creado por esta prueba.
    fs.rmSync(directory, { recursive: true, force: true });
  }
});
