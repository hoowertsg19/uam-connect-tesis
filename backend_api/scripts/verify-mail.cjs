"use strict";
// Comprueba conexión/TLS/autenticación. No consulta BD ni envía mensajes.
const CONFIGURATION_CODES = new Set([
  "MAIL_DISABLED",
  "SMTP_CONFIGURATION_REQUIRED",
  "INVALID_MAIL_MODE",
  "INVALID_SMTP_PORT",
]);
const ERROR_CODES = {
  EAUTH: "SMTP_AUTH_FAILED",
  ETIMEDOUT: "SMTP_TIMEOUT",
  ESOCKET: "SMTP_CONNECTION_FAILED",
  ECONNECTION: "SMTP_CONNECTION_FAILED",
  ECONNREFUSED: "SMTP_CONNECTION_FAILED",
  EDNS: "SMTP_DNS_FAILED",
  ENOTFOUND: "SMTP_DNS_FAILED",
};
async function verifyMail({ mailer, write = console.log } = {}) {
  let transport;
  try {
    transport = mailer || require("../src/utils/mailer").getMailer();
    if (!transport.ready) {
      const code = CONFIGURATION_CODES.has(transport.reason)
        ? transport.reason
        : "MAIL_CONFIGURATION_REQUIRED";
      write(
        JSON.stringify({
          ok: false,
          code,
          message:
            "Configura el correo antes de probar la conexión. No se envió ningún mensaje.",
        }),
      );
      return 1;
    }
    await transport.verify();
    write(
      JSON.stringify({
        ok: true,
        code: "SMTP_VERIFIED",
        message:
          "Conexión y autenticación SMTP verificadas. No se envió ningún mensaje.",
      }),
    );
    return 0;
  } catch (error) {
    // Nunca imprimir error.message/response/config: el proveedor podría incluir secretos.
    write(
      JSON.stringify({
        ok: false,
        code: ERROR_CODES[error.code] || "SMTP_VERIFICATION_FAILED",
        message:
          "No se pudo verificar SMTP. Revisa la configuración local y el acceso permitido por el proveedor.",
      }),
    );
    return 1;
  } finally {
    try {
      transport?.close();
    } catch {
      /* La salida sigue siendo exclusivamente sanitizada. */
    }
  }
}
if (require.main === module) {
  // Entrada explícita de archivo, nunca REPL; no se devuelve/imprime el objeto dotenv.
  void require("dotenv").config({ quiet: true });
  verifyMail()
    .then((code) => {
      process.exitCode = code;
    })
    .catch(() => {
      console.log(
        JSON.stringify({ ok: false, code: "SMTP_VERIFICATION_FAILED" }),
      );
      process.exitCode = 1;
    });
}
module.exports = { verifyMail };
