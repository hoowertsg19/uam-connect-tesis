"use strict";
const nodemailer = require("nodemailer");
const { renderEmail } = require("./emailTemplates");
const { brandAttachments } = require("./brand");
const { logFailure } = require("./logFailure");
const pilot = require("../config/academicPilot");
// ─── Transporter ─────────────────────────────────────────────────────────────
function createMailer({
  env = process.env,
  createTransport = nodemailer.createTransport,
} = {}) {
  const mode = env.MAIL_MODE || "disabled";
  let reason = null;
  let options;
  const from =
    env.MAIL_FROM ||
    (mode === "local"
      ? "UAM Connect <uam-connect@example.test>"
      : env.SMTP_USER);
  if (pilot.enabled(env) && (pilot.mailCutover(env) === null ||
    (!pilot.isLocalDemo(env) && (mode !== "smtp" ||
      env.SMTP_HOST !== "smtp.gmail.com" || String(env.SMTP_PORT) !== "465")))) reason = "ACADEMIC_PILOT_SMTP_NOT_READY";
  else if (mode === "disabled") reason = "MAIL_DISABLED";
  else if (mode === "local")
    options = {
      host: env.SMTP_HOST || "mailpit",
      port: Number(env.SMTP_PORT || 1025),
      secure: false,
      connectionTimeout: 10000,
      greetingTimeout: 10000,
      socketTimeout: 10000,
    };
  else if (mode === "smtp") {
    if (!env.SMTP_HOST || !env.SMTP_USER || !env.SMTP_PASS || !from)
      reason = "SMTP_CONFIGURATION_REQUIRED";
    else
      options = {
        host: env.SMTP_HOST,
        port: Number(env.SMTP_PORT || 587),
        secure: Number(env.SMTP_PORT || 587) === 465,
        requireTLS: Number(env.SMTP_PORT || 587) !== 465,
        auth: { user: env.SMTP_USER, pass: env.SMTP_PASS },
        connectionTimeout: 10000,
        greetingTimeout: 10000,
        socketTimeout: 10000,
      };
  } else reason = "INVALID_MAIL_MODE";
  if (
    options &&
    (!Number.isInteger(options.port) ||
      options.port < 1 ||
      options.port > 65535)
  )
    reason = "INVALID_SMTP_PORT";
  if (options)
    Object.assign(options, { disableFileAccess: true, disableUrlAccess: true });
  const transport = !reason && options ? createTransport(options) : null;
  return {
    ready: Boolean(transport),
    reason,
    from,
    mode,
    async verify() {
      if (!transport)
        throw Object.assign(new Error(reason), { code: "MAIL_BLOCKED" });
      await transport.verify();
      return true;
    },
    async sendMail(message) {
      if (!transport)
        throw Object.assign(new Error(reason), { code: "MAIL_BLOCKED" });
      if (
        (message.attachments || []).some(
          (item) =>
            /\.pdf$/i.test(item.filename || item.path || "") ||
            item.contentType === "application/pdf",
        )
      ) {
        throw Object.assign(
          new Error("No se permite adjuntar CV por correo."),
          { code: "CV_ATTACHMENT_FORBIDDEN" },
        );
      }
      if (pilot.enabled(env)) {
        const to = pilot.recipientFor(message.to, env);
        if (!to || message.cc || message.bcc || message.envelope) {
          throw Object.assign(new Error("Destinatario de piloto no autorizado."), { code: "PILOT_MAIL_RECIPIENT_FORBIDDEN" });
        }
        return transport.sendMail({ ...message, to, from });
      }
      return transport.sendMail({ ...message, from: message.from || from });
    },
    close() {
      if (transport?.close) transport.close();
    },
  };
}
let defaultMailer;
const getMailer = () => defaultMailer || (defaultMailer = createMailer());
const transporter = { sendMail: (message) => getMailer().sendMail(message) };

async function sendTemplate(email, subject, templateId, data, audience) {
  try {
    const content = renderEmail({
      templateId,
      data,
      audience,
      supportEmail: process.env.SUPPORT_EMAIL,
    });
    const info = await transporter.sendMail({
      to: email,
      subject,
      ...content,
      attachments: brandAttachments(),
    });
    return { success: true, messageId: info.messageId };
  } catch (error) {
    logFailure("[Mailer] Envío fallido", error);
    return { success: false, error: "No se pudo enviar el correo." };
  }
}
const sendPasswordResetEmail = (email, token) =>
  sendTemplate(
    email,
    "Recuperación de acceso | UAM Connect",
    "password-reset-link",
    {
      resetUrl: `${process.env.FRONTEND_URL || "http://localhost:3000"}/reset-password?token=${encodeURIComponent(token)}`,
    },
  );
const sendCompanyPasswordResetOtpEmail = (email, companyName, otp) =>
  sendTemplate(
    email,
    "Código de recuperación | UAM Connect",
    "password-reset",
    { companyName, code: otp },
    "COMPANY",
  );
const sendCompanyApprovalEmail = (email, companyName, tempPassword) =>
  sendTemplate(
    email,
    "Tu empresa fue aprobada | UAM Connect",
    "company-approved",
    { email, companyName, tempPassword },
  );
const sendCompanyPendingReviewEmail = (email, companyName, contactName) =>
  sendTemplate(email, "Solicitud recibida | UAM Connect", "company-pending", {
    companyName,
    contactName,
  });
const sendCompanyRejectionEmail = (email, companyName, reason = "") =>
  sendTemplate(
    email,
    "Resultado de solicitud | UAM Connect",
    "company-rejected",
    { companyName, reason },
  );
module.exports = {
  createMailer,
  getMailer,
  transporter,
  sendPasswordResetEmail,
  sendCompanyPasswordResetOtpEmail,
  sendCompanyApprovalEmail,
  sendCompanyPendingReviewEmail,
  sendCompanyRejectionEmail,
};
