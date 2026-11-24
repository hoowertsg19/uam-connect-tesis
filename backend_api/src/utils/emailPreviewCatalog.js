"use strict";
// Sólo datos ficticios. No se generan desafíos, tokens ni cambios de estado reales.
const company = {
  companyName: "Horizonte Creativo · Empresa de ejemplo",
  contactName: "Equipo de talento",
  email: "empresa@example.invalid",
};
const catalog = [
  {
    id: "01-verificacion-estudiante",
    label: "Verificación de correo · Estudiante",
    templateId: "verify-email",
    audience: "STUDENT",
    data: { code: "123456" },
  },
  {
    id: "02-verificacion-egresado",
    label: "Verificación de correo · Egresado",
    templateId: "verify-email",
    audience: "ALUMNI",
    data: { code: "123456" },
  },
  {
    id: "03-recuperacion-participante",
    label: "Recuperación de acceso · Participante",
    templateId: "password-reset",
    audience: "STUDENT",
    data: { code: "123456" },
  },
  {
    id: "04-recuperacion-empresa",
    label: "Recuperación de acceso · Empresa",
    templateId: "password-reset",
    audience: "COMPANY",
    data: { code: "123456" },
  },
  {
    id: "05-recuperacion-admin",
    label: "Recuperación de acceso · Administrador",
    templateId: "password-reset",
    audience: "ADMIN",
    data: { code: "123456" },
  },
  {
    id: "06-solicitud-empresa",
    label: "Solicitud recibida · Empresa",
    templateId: "company-pending",
    data: company,
  },
  {
    id: "07-empresa-aprobada",
    label: "Registro aprobado · Empresa",
    templateId: "company-approved",
    data: { ...company, tempPassword: "Demo-UAM-2026!" },
  },
  {
    id: "08-empresa-rechazada",
    label: "Solicitud no aprobada · Empresa",
    templateId: "company-rejected",
    data: {
      ...company,
      reason:
        "Los datos de identificación de la empresa no coinciden con la información recibida. Contacta con la coordinación para aclarar el registro.",
    },
  },
  {
    id: "09-vacante-sin-movimiento",
    label: "Recordatorio · Oportunidad sin movimiento",
    templateId: "stale-job",
    message:
      "La publicación «Pasantía de diseño y comunicación digital» lleva más de 30 días abierta sin movimiento. Revisa si corresponde pausarla o cerrarla.",
  },
  {
    id: "10-resumen-semanal",
    label: "Resumen semanal · Administración",
    templateId: "weekly-digest",
    data: {
      pendingCompanies: 3,
      pendingAlumni: 8,
      pendingJobs: 12,
    },
  },
  {
    id: "11-recuperacion-enlace",
    label: "Recuperación por enlace · Compatibilidad",
    templateId: "password-reset-link",
    data: {
      resetUrl:
        "https://example.invalid/reset-password?token=demostracion-no-valida",
    },
  },
  {
    id: "12-aviso-postulacion",
    label: "Aviso de postulación · Plantilla de seguimiento",
    templateId: "application-status",
    message:
      "Tu postulación a «Pasantía de diseño y comunicación digital» pasó a revisión. La empresa está evaluando tu perfil.",
  },
  {
    id: "13-aviso-general",
    label: "Aviso general · Plantilla de respaldo",
    templateId: "notification",
    subject: "Tienes una actualización | UAM Connect",
    message:
      "Hay información nueva disponible para tu cuenta. Consulta el buzón de UAM Connect para conocer los detalles.",
  },
];
module.exports = { catalog };
