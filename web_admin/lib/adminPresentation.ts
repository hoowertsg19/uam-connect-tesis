// La presentación traduce los contratos internos; los valores enviados al API se conservan.
export const STATUS_LABELS: Record<string, string> = {
  PENDING_APPROVAL: "Pendiente de revisión",
  PENDING: "Pendiente",
  APPROVED: "Aprobada",
  REJECTED: "Rechazada",
  OPEN: "Activa",
  CLOSED: "Cerrada",
  ARCHIVED: "Archivada",
  DRAFT: "Borrador",
  PAUSED: "Pausada",
  REVIEWING: "En revisión",
  ACCEPTED: "Seleccionada",
  WITHDRAWN: "Retirada",
  VERIFIED: "Verificado",
  NOT_VERIFIED: "Sin verificar",
  NOT_FOUND: "No encontrado",
  MISMATCH: "Datos distintos",
  INACTIVE: "Inactivo",
  ACTIVE: "Activo",
  STUDENT: "Estudiante",
  ALUMNI: "Egresado",
  COMPANY: "Empresa",
  ADMIN: "Administrador",
  INTERNSHIP: "Pasantía",
  VACANCY: "Empleo",
  ON_SITE: "Presencial",
  HYBRID: "Híbrida",
  REMOTE: "Remota",
};
export const APPLICATION_STATUS_LABELS: Record<string, string> = {
  PENDING: "Recibidas",
  REVIEWING: "En revisión",
  ACCEPTED: "Seleccionadas",
  REJECTED: "No seleccionadas",
  WITHDRAWN: "Retiradas",
};
export const EVENT_LABELS: Record<string, string> = {
  EV_APP_01: "Postulación enviada",
  EV_APP_02: "Postulación actualizada",
  EV_APP_03: "Postulación retirada",
  EV_APP_04: "CV de postulación reemplazado",
  EV_JOB_01: "Borrador de vacante creado",
  EV_JOB_02: "Vacante enviada a revisión",
  EV_JOB_03: "Decisión sobre una vacante",
  EV_JOB_04: "Vacante publicada",
  EV_JOB_05: "Nueva revisión de una vacante",
  EV_JOB_06: "Estado de vacante actualizado",
  EV_JOB_07: "Vacante archivada",
  EV_JOB_08: "Borrador eliminado",
  EV_ID_01: "Verificación de estudiante",
  EV_ID_02: "Decisión sobre un egresado",
  EV_CO_01: "Decisión sobre una empresa",
  COMPANY_APPROVED: "Empresa aprobada",
  COMPANY_REJECTED: "Empresa rechazada",
  JOB_APPROVED: "Vacante aprobada",
  JOB_REJECTED: "Vacante rechazada",
  SETTINGS_UPDATED: "Configuración actualizada",
};
export const SOURCE_LABELS: Record<string, string> = {
  APPLICATION: "Postulaciones",
  JOB: "Vacantes",
  IDENTITY: "Participantes",
  COMPANY: "Empresas",
  SYSTEM: "Sistema",
  Application: "Postulación",
  Job: "Vacante",
  ApprovalDecision: "Decisión institucional",
  Student: "Estudiante",
  User: "Cuenta",
};
export function statusLabel(value?: string | null): string {
  return value
    ? (STATUS_LABELS[value] ?? "Sin especificar")
    : "Sin especificar";
}
export function eventLabel(value?: string | null): string {
  if (!value) return "Actividad registrada";
  const code = value.match(/EV_(?:APP|JOB|ID|CO)_\d+/)?.[0] ?? value;
  return EVENT_LABELS[code] ?? "Actividad registrada";
}
export function sourceLabel(value?: string | null): string {
  return value ? (SOURCE_LABELS[value] ?? "Sistema") : "Sistema";
}
export function readableText(value?: string | null): string {
  if (!value) return "";
  return value
    .replace(/\b(?:EV_(?:APP|JOB|ID|CO)_\d+|(?:RNF?|RF|CA)-\d+)\b/g, "")
    .replace(
      /\b(?:PENDING_APPROVAL|PENDING|APPROVED|REJECTED|OPEN|CLOSED|ARCHIVED|DRAFT|PAUSED|REVIEWING|ACCEPTED|WITHDRAWN|VERIFIED|NOT_VERIFIED|NOT_FOUND|MISMATCH|INACTIVE|ACTIVE|STUDENT|ALUMNI|COMPANY|ADMIN|INTERNSHIP|VACANCY|ON_SITE|HYBRID|REMOTE)\b/g,
      (token) => STATUS_LABELS[token] ?? token,
    )
    .replace(/\bJobVersion\b/g, "versión de la vacante")
    .replace(/\bApprovalDecision\b/g, "decisión institucional")
    .replace(/\bApplication\b/g, "postulación")
    .replace(/\bJob\b/g, "vacante")
    .replace(/\(\s*\)/g, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}
export const number = (value: number) =>
  new Intl.NumberFormat("es-NI").format(value);
export function dateTime(value: string): string {
  const date = new Date(value);
  return Number.isNaN(+date)
    ? "Fecha no disponible"
    : new Intl.DateTimeFormat("es-NI", {
        day: "numeric",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        timeZone: "America/Managua",
      }).format(date);
}
export function reportDateRange(start: string, end: string): string | null {
  const valid = (value: string) =>
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    !Number.isNaN(+new Date(value + "T12:00:00Z")) &&
    new Date(value + "T12:00:00Z").toISOString().slice(0, 10) === value;
  if (!valid(start) || !valid(end))
    return "Selecciona fechas válidas para consultar el reporte.";
  return start > end
    ? "La fecha inicial debe ser anterior o igual a la final."
    : null;
}
