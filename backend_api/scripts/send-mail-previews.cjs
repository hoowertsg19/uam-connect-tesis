"use strict";
const { catalog } = require("../src/utils/emailPreviewCatalog");
const { renderEmail } = require("../src/utils/emailTemplates");
const { brandAttachments } = require("../src/utils/brand");
async function sendMailPreviews({ to, mailer, write = console.log } = {}) {
  // Un único destinatario explícito. Nunca se consultan usuarios ni la cola de producción.
  if (
    typeof to !== "string" ||
    !/^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+$/.test(
      to,
    )
  )
    throw Object.assign(new Error("Se requiere un único correo válido."), {
      code: "RECIPIENT_REQUIRED",
    });
  const transport = mailer || require("../src/utils/mailer").getMailer();
  const results = [];
  try {
    if (!transport.ready)
      throw Object.assign(new Error("Correo no configurado."), {
        code: "MAIL_BLOCKED",
      });
    await transport.verify();
    for (const [index, item] of catalog.entries()) {
      const subject = `[PRUEBA ${String(index + 1).padStart(2, "0")}/${catalog.length}] UAM Connect · ${item.label}`;
      try {
        const info = await transport.sendMail({
          to,
          subject,
          ...renderEmail({ ...item, preview: true }),
          attachments: brandAttachments(),
          headers: { "X-UAM-Preview": item.id },
          disableFileAccess: true,
          disableUrlAccess: true,
        });
        const accepted = (info.accepted || []).some(
          (email) => String(email).toLowerCase() === to.toLowerCase(),
        );
        const result = {
          id: item.id,
          status: accepted ? "SMTP_ACCEPTED" : "NOT_ACCEPTED",
        };
        results.push(result);
        write(JSON.stringify(result));
      } catch (error) {
        const result = {
          id: item.id,
          status: "FAILED",
          code: [
            "EAUTH",
            "ETIMEDOUT",
            "ESOCKET",
            "ECONNECTION",
            "EENVELOPE",
          ].includes(error.code)
            ? error.code
            : "MAIL_DELIVERY_FAILED",
        };
        results.push(result);
        write(JSON.stringify(result));
        break;
      }
    }
    return {
      ok:
        results.length === catalog.length &&
        results.every((r) => r.status === "SMTP_ACCEPTED"),
      results,
    };
  } finally {
    transport.close?.();
  }
}
if (require.main === module) {
  void require("dotenv").config({ quiet: true });
  const args = process.argv.slice(2),
    at = args.indexOf("--to");
  if (!args.includes("--send") || at < 0) {
    console.log(
      "Uso: npm run mail:previews -- --send --to tu-correo@ejemplo.com",
    );
    process.exitCode = 1;
  } else
    sendMailPreviews({ to: args[at + 1] })
      .then((r) => {
        console.log(
          JSON.stringify({
            ok: r.ok,
            total: r.results.length,
            accepted: r.results.filter((x) => x.status === "SMTP_ACCEPTED")
              .length,
          }),
        );
        process.exitCode = r.ok ? 0 : 1;
      })
      .catch((error) => {
        console.error(
          JSON.stringify({
            ok: false,
            code: [
              "MAIL_BLOCKED",
              "RECIPIENT_REQUIRED",
              "EAUTH",
              "ETIMEDOUT",
            ].includes(error.code)
              ? error.code
              : "MAIL_PREVIEW_FAILED",
          }),
        );
        process.exitCode = 1;
      });
}
module.exports = { sendMailPreviews };
