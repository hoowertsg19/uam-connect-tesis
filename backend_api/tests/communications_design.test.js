"use strict";
const test = require("node:test"),
  assert = require("node:assert/strict");
const {
  renderEmail,
  renderNotificationEmail,
} = require("../src/utils/emailTemplates");
const { catalog } = require("../src/utils/emailPreviewCatalog");
test("todas las plantillas llevan identidad, alternativa de texto y prueba visible", () => {
  for (const item of catalog) {
    const content = renderEmail({ ...item, preview: true });
    assert.match(content.html, /Poppins/);
    assert.match(content.html, /#0099A8/i);
    assert.match(content.html, /lang="es"/);
    assert.match(content.html, /VISTA DE PRUEBA/);
    assert.match(content.text, /PRUEBA/);
    assert.match(content.html, /cid:uam-connect-brand/);
    assert.ok(content.text.length > 100);
    assert.ok(Buffer.byteLength(content.html) < 100 * 1024);
  }
});
test("los datos recibidos se escapan y no se crean enlaces ejecutables", () => {
  const unsafe = '<img src=x onerror="alert(1)">';
  const content = renderEmail({
    templateId: "company-rejected",
    data: { companyName: unsafe, reason: unsafe },
  });
  assert.doesNotMatch(content.html, /<img src=x|onerror="alert/);
  assert.match(content.html, /&lt;img/);
  const url = renderEmail({
    templateId: "password-reset-link",
    data: { resetUrl: "javascript:alert(1)" },
  });
  assert.doesNotMatch(url.html, /href="javascript/);
});
test("OTP, contraseña temporal y recordatorios utilizan el mismo renderizador del trabajador", () => {
  const code = renderNotificationEmail(
    { eventKey: "SECURITY:EMAIL:x", metadata: {} },
    { code: "654321", text: "Verifica tu correo" },
  );
  assert.match(code.html, /Confirma tu correo/);
  assert.match(code.text, /654321/);
  const approved = renderNotificationEmail(
    { type: "COMPANY_APPROVAL", metadata: {} },
    {
      templateId: "company-approved",
      companyName: "Empresa de prueba",
      tempPassword: "Solo-Prueba-1!",
    },
  );
  assert.match(approved.html, /Solo-Prueba-1!/);
  assert.match(approved.text, /Deberás cambiar/);
  const old = renderNotificationEmail(
    { type: "COMPANY_APPROVAL", message: "Aviso", metadata: {} },
    { text: "Contraseña temporal: mensaje legado" },
  );
  assert.match(old.html, /mensaje legado/);
  const digest = renderNotificationEmail({
    eventKey: "WEEKLY_DIGEST:x",
    metadata: { pendingCompanies: 0, pendingJobs: 2, pendingAlumni: 3 },
  });
  assert.match(digest.text, /Empresas: 0/);
  assert.match(digest.text, /Oportunidades: 2/);
});
test("el envío de vistas previas sólo usa el destinatario explícito, sin cambiar datos", async () => {
  const { sendMailPreviews } = require("../scripts/send-mail-previews.cjs");
  const sent = [];
  let closed = false;
  const mailer = {
    ready: true,
    verify: async () => true,
    sendMail: async (message) => {
      sent.push(message);
      return { accepted: ["owner@example.test"] };
    },
    close() {
      closed = true;
    },
  };
  const result = await sendMailPreviews({
    to: "owner@example.test",
    mailer,
    write() {},
  });
  assert.equal(result.ok, true);
  assert.equal(sent.length, catalog.length);
  assert.ok(closed);
  assert.ok(
    sent.every(
      (m) =>
        m.to === "owner@example.test" &&
        !m.cc &&
        !m.bcc &&
        m.subject.startsWith("[PRUEBA") &&
        m.attachments.every((a) => a.contentType === "image/png"),
    ),
  );
  await assert.rejects(
    sendMailPreviews({
      to: "a@example.test,b@example.test",
      mailer,
      write() {},
    }),
    (e) => e.code === "RECIPIENT_REQUIRED",
  );
});
test("las vistas previas se detienen ante un fallo sin imprimir respuestas privadas", async () => {
  const { sendMailPreviews } = require("../scripts/send-mail-previews.cjs");
  const logs = [];
  let calls = 0;
  const result = await sendMailPreviews({
    to: "owner@example.test",
    mailer: {
      ready: true,
      verify: async () => true,
      sendMail: async () => {
        calls++;
        throw Object.assign(new Error("private password smtp response"), {
          code: "EAUTH",
        });
      },
    },
    write: (s) => logs.push(s),
  });
  assert.equal(result.ok, false);
  assert.equal(calls, 1);
  assert.doesNotMatch(logs.join(""), /private|password|smtp response/);
});
