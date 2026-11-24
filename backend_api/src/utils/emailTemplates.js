"use strict";
const { COLORS: C, FONT_FAMILY, LOGO_CID } = require("./brand");
const escapeHtml = (value) =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const safeUrl = (value) => {
  try {
    const url = new URL(value);
    return ["http:", "https:"].includes(url.protocol) ? url.href : null;
  } catch {
    return null;
  }
};
const AUDIENCES = {
  STUDENT: "Participantes",
  ALUMNI: "Participantes",
  COMPANY: "Empresas",
  ADMIN: "Administración",
};
function emailContent({
  templateId = "notification",
  data = {},
  message = "",
  subject = "Notificación de UAM Connect",
  audience,
}) {
  const base = {
    category: AUDIENCES[audience] || "Tu comunidad profesional",
    title: subject.split("|")[0].trim(),
    paragraphs: [message],
    note: "Consulta los detalles desde UAM Connect.",
    tone: "info",
    ...data,
  };
  switch (templateId) {
    case "verify-email":
      return {
        ...base,
        category: "Seguridad de tu cuenta",
        title: "Confirma tu correo",
        intro: "Un paso más para conectar con nuevas oportunidades.",
        paragraphs: [
          "Ingresa este código en la pantalla de verificación de UAM Connect para confirmar que este correo te pertenece.",
        ],
        code: data.code,
        codeLabel: "Código de verificación",
        note: "Vence en 15 minutos. No compartas este código con nadie. Si no lo solicitaste, ignora este mensaje.",
      };
    case "password-reset":
      return {
        ...base,
        category: `Recuperación de acceso · ${AUDIENCES[audience] || "UAM Connect"}`,
        title: "Recupera tu acceso",
        intro: "Te ayudamos a volver a tu cuenta de forma segura.",
        paragraphs: [
          "Recibimos una solicitud para restablecer tu contraseña. Ingresa el siguiente código en la pantalla donde solicitaste la recuperación.",
        ],
        code: data.code,
        codeLabel: "Código de recuperación",
        note: "Vence en 15 minutos. Si no lo solicitaste, ignora este mensaje: tu contraseña no cambiará.",
      };
    case "password-reset-link":
      return {
        ...base,
        category: "Seguridad de tu cuenta",
        title: "Restablece tu contraseña",
        paragraphs: [
          "Recibimos una solicitud para recuperar el acceso a tu cuenta. Continúa con el siguiente enlace.",
        ],
        action: { label: "Restablecer contraseña", url: data.resetUrl },
        note: "El enlace vence en una hora. Si no lo solicitaste, ignora este correo.",
      };
    case "company-pending":
      return {
        ...base,
        category: "Registro de empresas",
        title: "Tu solicitud está en revisión",
        intro: "Gracias por sumar tu empresa a UAM Connect.",
        paragraphs: [
          `Hola, ${data.contactName || "equipo de reclutamiento"}. Recibimos la solicitud de ${data.companyName || "tu empresa"}.`,
          "La coordinación revisará la información enviada. Recibirás el resultado por correo antes de que se habilite el acceso.",
        ],
        detail: {
          label: "Qué sigue",
          value:
            "Revisión de datos → Resultado por correo → Acceso a la plataforma",
        },
        note: "Este mensaje confirma la recepción de la solicitud; la aprobación aún está pendiente.",
      };
    case "company-approved":
      return {
        ...base,
        category: "Registro de empresas",
        title: "Tu empresa ya forma parte",
        intro: "El siguiente talento de tu equipo puede estar aquí.",
        tone: "success",
        paragraphs: [
          `La solicitud de ${data.companyName || "tu empresa"} fue aprobada. Ya puedes ingresar a UAM Connect y preparar tus oportunidades.`,
          ...(data.email ? [`Correo de acceso: ${data.email}`] : []),
        ],
        code: data.tempPassword,
        codeLabel: "Contraseña temporal",
        action: data.loginUrl
          ? { label: "Iniciar sesión", url: data.loginUrl }
          : null,
        detail: {
          label: "Primer ingreso",
          value:
            "Abre la aplicación, elige Empresa e inicia sesión. Deberás cambiar la contraseña temporal antes de continuar.",
        },
        note: "Conserva tus credenciales en privado. UAM Connect nunca te pedirá tu contraseña por correo.",
      };
    case "company-rejected":
      return {
        ...base,
        category: "Resultado de tu solicitud",
        title: "Hay información por revisar",
        intro: "Consulta el motivo de la resolución de tu registro.",
        tone: "warning",
        paragraphs: [
          `La solicitud de ${data.companyName || "tu empresa"} no fue aprobada en esta revisión.`,
        ],
        detail: {
          label: "Motivo de la resolución",
          value:
            data.reason ||
            message ||
            "Consulta con la coordinación los detalles de tu solicitud.",
        },
        note: "Este resultado corresponde al registro de tu empresa, no a una vacante publicada.",
      };
    case "stale-job":
      return {
        ...base,
        category: "Seguimiento de oportunidades",
        title: "¿Tu oportunidad sigue vigente?",
        intro: "Mantener tus publicaciones al día ayuda a los participantes.",
        tone: "warning",
        paragraphs: [message],
        detail: {
          label: "Siguiente paso",
          value:
            "Revisa la publicación y sus candidatos. Si ya no recibes postulaciones, puedes pausarla o cerrar el proceso.",
        },
        note: "Este recordatorio no cambia el estado de la publicación.",
      };
    case "weekly-digest":
      return {
        ...base,
        category: "Administración · Resumen semanal",
        title: "La semana, en perspectiva",
        intro: "Estas solicitudes esperan revisión de la coordinación.",
        paragraphs: [],
        metrics: [
          { label: "Empresas", value: data.pendingCompanies ?? 0 },
          { label: "Egresados", value: data.pendingAlumni ?? 0 },
          { label: "Oportunidades", value: data.pendingJobs ?? 0 },
        ],
        action: data.adminUrl
          ? { label: "Abrir panel", url: data.adminUrl }
          : null,
        note: "Los recuentos corresponden al momento en que se generó este resumen. Consulta el panel para ver el estado actual.",
      };
    case "application-status":
      return {
        ...base,
        category: "Seguimiento de tu postulación",
        title: "Tu proceso tiene novedades",
        paragraphs: [message],
        note: "Abre Mis postulaciones en UAM Connect para consultar el estado y los detalles del proceso.",
      };
    default:
      return base;
  }
}
function renderEmail(options = {}) {
  const content = emailContent(options),
    e = escapeHtml;
  const preview = options.preview === true;
  const paragraphs = content.paragraphs.filter(Boolean);
  const actionUrl = safeUrl(content.action?.url);
  const logoSrc = options.logoSrc || `cid:${LOGO_CID}`;
  const paragraph = (text) =>
    `<p style="margin:0 0 18px;font-size:15px;line-height:1.8;color:${C.ink};overflow-wrap:anywhere">${e(text).replace(/\n/g, "<br>")}</p>`;
  const testBanner = preview
    ? `<tr><td style="padding:12px 28px;background:#FFF2DC;color:#805414;font-size:12px;line-height:1.6"><strong>VISTA DE PRUEBA</strong> · Datos ficticios. Los códigos, credenciales y enlaces no tienen validez.</td></tr>`
    : "";
  const detail = content.detail
    ? `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:6px 0 24px;border:1px solid ${C.border};border-radius:14px;background:${C.background}"><tr><td style="padding:20px"><p style="margin:0 0 8px;font-size:12px;font-weight:600;color:${C.dark}">${e(content.detail.label)}</p>${paragraph(content.detail.value)}</td></tr></table>`
    : "";
  const code = content.code
    ? `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:8px 0 24px;background:${C.pale};border:1px solid #BEE3E7;border-radius:16px"><tr><td align="center" style="padding:24px 12px"><p style="margin:0 0 12px;font-size:12px;font-weight:600;color:${C.dark}">${e(content.codeLabel)}</p><p style="margin:0;font-size:${String(content.code).length > 10 ? "22" : "34"}px;line-height:1.5;font-weight:700;letter-spacing:3px;color:${C.dark};word-break:break-all">${e(content.code)}</p></td></tr></table>`
    : "";
  const metrics = content.metrics
    ? `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:4px 0 24px">${content.metrics.map((m) => `<tr><td style="padding:14px 16px;border-bottom:1px solid ${C.border};color:${C.ink};font-size:14px">${e(m.label)}</td><td align="right" style="padding:14px 16px;border-bottom:1px solid ${C.border};font-size:28px;color:${C.dark};font-weight:700">${e(m.value)}</td></tr>`).join("")}</table>`
    : "";
  const action = actionUrl
    ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:8px 0 26px"><tr><td bgcolor="${C.primary}" style="border-radius:10px;mso-padding-alt:14px 24px"><a href="${e(actionUrl)}" style="display:inline-block;padding:14px 24px;color:#FFFFFF;text-decoration:none;font-family:${FONT_FAMILY};font-size:14px;font-weight:600;line-height:1.5">${e(content.action.label)}</a></td></tr></table><p style="font-size:11px;color:${C.muted};word-break:break-all">Si el botón no se abre: <a href="${e(actionUrl)}" style="color:${C.dark}">${e(actionUrl)}</a></p>`
    : "";
  const support = safeSupport(options.supportEmail);
  const html = `<!doctype html><html lang="es"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light"><title>${e(content.title)}</title><style>@import url('https://fonts.googleapis.com/css2?family=Poppins:wght@400;600;700&display=swap');body,table,td,p,a,h1{font-family:${FONT_FAMILY}}@media(max-width:480px){.email-content{padding:24px 20px!important}.email-title{font-size:27px!important}.email-outer{padding:16px 8px!important}}</style></head><body style="margin:0;padding:0;background:${C.background};font-family:${FONT_FAMILY};color:${C.ink}"><div style="display:none;max-height:0;overflow:hidden;mso-hide:all">${e(content.intro || content.title)}</div><table role="presentation" width="100%" cellspacing="0" cellpadding="0" bgcolor="${C.background}"><tr><td class="email-outer" align="center" style="padding:36px 12px"><table role="presentation" width="600" cellspacing="0" cellpadding="0" style="width:100%;max-width:600px;border:1px solid ${C.border};border-radius:20px;background:white;overflow:hidden"><tr><td style="height:6px;background:${C.primary};font-size:1px;line-height:6px">&nbsp;</td></tr>${testBanner}<tr><td style="padding:28px 28px 24px;border-bottom:1px solid ${C.border}"><table role="presentation" cellspacing="0" cellpadding="0"><tr><td width="52"><img src="${e(logoSrc)}" width="44" height="44" alt="UAM Connect" style="display:block;border:0"></td><td><p style="margin:0;font-size:21px;line-height:1.3;font-weight:700;color:${C.dark}">UAM Connect</p><p style="margin:5px 0 0;font-size:11px;line-height:1.5;color:${C.muted}">Talento que conecta oportunidades</p></td></tr></table></td></tr><tr><td class="email-content" style="padding:32px 32px 28px"><p style="margin:0 0 12px;font-size:11px;line-height:1.5;font-weight:600;letter-spacing:1px;text-transform:uppercase;color:${C.dark}">${e(content.category)}</p><h1 class="email-title" style="margin:0 0 14px;font-size:32px;line-height:1.25;font-weight:700;letter-spacing:-0.6px;color:${C.dark}">${e(content.title)}</h1>${content.intro ? `<p style="margin:0 0 26px;font-size:15px;line-height:1.8;color:${C.muted}">${e(content.intro)}</p>` : ""}${paragraphs.map(paragraph).join("")}${code}${detail}${metrics}${action}<table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td style="padding:16px 18px;border-left:3px solid ${C.primary};background:${C.background};border-radius:0 10px 10px 0;font-size:12px;line-height:1.8;color:${C.muted}">${e(content.note)}</td></tr></table></td></tr><tr><td style="padding:22px 28px;background:#EDF5F7;border-top:1px solid ${C.border}"><p style="margin:0 0 6px;font-size:12px;font-weight:600;color:${C.dark}">Universidad Americana · UAM</p><p style="margin:0;font-size:11px;line-height:1.8;color:${C.muted}">Mensaje automático de UAM Connect.${support ? ` ¿Necesitas ayuda? <a href="mailto:${e(support)}" style="color:${C.dark}">${e(support)}</a>` : " Consulta con la coordinación si necesitas ayuda."}</p></td></tr></table></td></tr></table></body></html>`;
  const text = [
    preview
      ? "PRUEBA: datos ficticios; códigos, credenciales y enlaces sin validez."
      : "",
    "UAM Connect · Universidad Americana",
    content.category,
    content.title,
    content.intro,
    ...paragraphs,
    content.code ? `${content.codeLabel}: ${content.code}` : "",
    content.detail ? `${content.detail.label}: ${content.detail.value}` : "",
    ...(content.metrics || []).map((m) => `${m.label}: ${m.value}`),
    actionUrl ? `${content.action.label}: ${actionUrl}` : "",
    content.note,
    support ? `Ayuda: ${support}` : "",
  ]
    .filter(Boolean)
    .join("\n\n");
  return { html, text };
}
function safeSupport(value) {
  return typeof value === "string" &&
    /^[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+$/.test(value)
    ? value
    : null;
}
function renderNotificationEmail(item, security, options = {}) {
  const metadata = item.metadata || {};
  let templateId = security?.templateId || metadata.emailTemplate;
  if (!templateId) {
    if (item.eventKey?.startsWith("SECURITY:EMAIL:"))
      templateId = "verify-email";
    else if (item.eventKey?.startsWith("SECURITY:RESET:") || security?.code)
      templateId = "password-reset";
    else if (item.eventKey?.startsWith("STALE_JOB:")) templateId = "stale-job";
    else if (item.eventKey?.startsWith("WEEKLY_DIGEST:"))
      templateId = "weekly-digest";
    else if (item.type === "APPLICATION_STATUS")
      templateId = "application-status";
    else templateId = "notification";
  }
  // Los datos de seguridad se descifran sólo para el envío, nunca para persistir HTML.
  return renderEmail({
    templateId,
    audience: security?.audience,
    data: { ...metadata, ...(security || {}) },
    message: security?.text || item.message,
    subject: metadata.emailSubject,
    ...options,
  });
}
module.exports = { renderEmail, renderNotificationEmail, escapeHtml };
