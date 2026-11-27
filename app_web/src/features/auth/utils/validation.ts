import { ApiError } from "@/lib/api";

export const CIF_REGEX = /^\d{8}$/;
export const MAX_EMAIL_LENGTH = 254;
export const INSTITUTIONAL_EMAIL_DOMAIN = "uamv.edu.ni";
export const INVALID_EMAIL_MESSAGE =
  "Ingresa un correo electrónico válido al que tengas acceso.";
export const INVALID_INSTITUTIONAL_EMAIL_MESSAGE =
  "Debes utilizar tu correo institucional @uamv.edu.ni";
export const OTP_CODE_REGEX = /^\d{6}$/;
export const NIF_REGEX = /^(?:[JNRE]\d{13}|(?!0000)\d{13}[A-Z]|[A-Z]{3}\d{7}-[A-Z])$/i;
export const PASSWORD_POLICY_REGEX =
  /^(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9\s]).{8,128}$/;

const EMAIL_LOCAL_PART_REGEX = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+$/;
const EMAIL_DOMAIN_LABEL_REGEX = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
const EMAIL_DOMAIN_TLD_REGEX = /^(?:[a-z]{2,63}|xn--[a-z0-9-]{2,59})$/;
const EMAIL_DISALLOWED_CHARS_REGEX = /[\s\u0000-\u001f\u007f<>]/;

export interface PasswordStrengthReport {
  score: 0 | 1 | 2 | 3 | 4;
  label: "Muy débil" | "Básica" | "Media" | "Fuerte";
  isValid: boolean;
  checks: {
    minLength: boolean;
    uppercase: boolean;
    number: boolean;
    symbol: boolean;
  };
}

export function normalizeCifInput(raw: string): string {
  return raw.replace(/\D/g, "").slice(0, 8);
}

export function normalizeOtpInput(raw: string): string {
  return raw.replace(/\D/g, "").slice(0, 6);
}

/**
 * Normaliza un correo electrónico sin eliminar alias `+` ni puntos locales.
 */
export function normalizeEmailInput(email: string): string {
  return email.trim().toLowerCase();
}

/**
 * Valida la sintaxis de cualquier correo electrónico sin restringir el dominio.
 */
export function isValidGeneralEmail(email: string): boolean {
  const normalized = normalizeEmailInput(email);
  if (normalized.length < 3 || normalized.length > MAX_EMAIL_LENGTH) {
    return false;
  }
  if (EMAIL_DISALLOWED_CHARS_REGEX.test(normalized)) return false;

  const atIndex = normalized.indexOf("@");
  if (atIndex <= 0 || atIndex !== normalized.lastIndexOf("@")) return false;

  const local = normalized.slice(0, atIndex);
  const domain = normalized.slice(atIndex + 1);

  if (local.length < 1 || local.length > 64) return false;
  if (local.startsWith(".") || local.endsWith(".") || local.includes("..")) {
    return false;
  }
  if (!EMAIL_LOCAL_PART_REGEX.test(local)) return false;

  if (domain.length < 3 || domain.length > 253) return false;
  const labels = domain.split(".");
  if (labels.length < 2) return false;
  if (labels.some((label) => !EMAIL_DOMAIN_LABEL_REGEX.test(label))) {
    return false;
  }
  const tld = labels[labels.length - 1] ?? "";
  return EMAIL_DOMAIN_TLD_REGEX.test(tld);
}

/**
 * Valida sintaxis y exige coincidencia exacta con el dominio institucional `@uamv.edu.ni`.
 */
export function isInstitutionalParticipantEmail(email: string): boolean {
  if (!isValidGeneralEmail(email)) return false;
  const normalized = normalizeEmailInput(email);
  const atIndex = normalized.indexOf("@");
  return atIndex > 0 && normalized.slice(atIndex + 1) === INSTITUTIONAL_EMAIL_DOMAIN;
}

export const isInstitutionalStudentEmail = isInstitutionalParticipantEmail;

export function evaluatePasswordStrength(password: string): PasswordStrengthReport {
  const checks = {
    minLength: password.length >= 8 && password.length <= 128,
    uppercase: /[A-Z]/.test(password),
    number: /\d/.test(password),
    symbol: /[^A-Za-z0-9\s]/.test(password),
  };

  const passedCount = Object.values(checks).filter(Boolean).length;
  const isValid = PASSWORD_POLICY_REGEX.test(password);

  if (password.length === 0) {
    return { score: 0, label: "Muy débil", isValid: false, checks };
  }
  if (passedCount <= 1) {
    return { score: 1, label: "Muy débil", isValid, checks };
  }
  if (passedCount === 2) {
    return { score: 2, label: "Básica", isValid, checks };
  }
  if (passedCount === 3 || !isValid) {
    return { score: 3, label: "Media", isValid, checks };
  }
  return { score: 4, label: "Fuerte", isValid: true, checks };
}

export interface FacultyMajorGroup {
  faculty: string;
  majors: readonly string[];
}

export const UAM_FACULTY_MAJORS: readonly FacultyMajorGroup[] = [
  {
    faculty: "Facultad de Ingeniería y Arquitectura",
    majors: [
      "Ingeniería en Sistemas de Información",
      "Ingeniería Industrial",
      "Ingeniería Civil",
      "Arquitectura",
    ],
  },
  {
    faculty: "Facultad de Ciencias Administrativas y Económicas",
    majors: [
      "Administración de Empresas",
      "Economía Empresarial",
      "Contabilidad y Finanzas",
      "Negocios Internacionales",
    ],
  },
  {
    faculty: "Facultad de Marketing, Diseño y Ciencias de la Comunicación",
    majors: [
      "Marketing y Publicidad",
      "Diseño y Comunicación Visual",
      "Comunicación y Relaciones Públicas",
    ],
  },
  {
    faculty: "Facultad de Ciencias Jurídicas, Humanidades y Relaciones Internacionales",
    majors: [
      "Derecho",
      "Relaciones Internacionales",
      "Diplomacia y Ciencias Políticas",
    ],
  },
  {
    faculty: "Facultad de Medicina y Ciencias de la Salud",
    majors: [
      "Medicina y Cirugía",
      "Odontología",
      "Psicología",
      "Nutrición",
    ],
  },
] as const;

export const GENDER_OPTIONS = [
  { value: "", label: "Prefiero no especificar" },
  { value: "Femenino", label: "Femenino" },
  { value: "Masculino", label: "Masculino" },
  { value: "Otro", label: "Otro" },
] as const;

export const CENTRAL_AMERICA_DIAL_CODES = [
  { code: "+505", label: "NI (+505)" },
  { code: "+506", label: "CR (+506)" },
  { code: "+504", label: "HN (+504)" },
  { code: "+503", label: "SV (+503)" },
  { code: "+502", label: "GT (+502)" },
  { code: "+507", label: "PA (+507)" },
  { code: "+501", label: "BZ (+501)" },
] as const;

export const NICARAGUA_DEPARTMENTS = [
  "Managua",
  "Masaya",
  "Granada",
  "León",
  "Chinandega",
  "Carazo",
  "Rivas",
  "Matagalpa",
  "Jinotega",
  "Estelí",
  "Madriz",
  "Nueva Segovia",
  "Boaco",
  "Chontales",
  "Río San Juan",
  "Costa Caribe Norte",
  "Costa Caribe Sur",
] as const;

export interface SkillCategoryCatalog {
  category: string;
  skills: readonly string[];
}

export const STUDENT_SKILL_CATALOG: readonly SkillCategoryCatalog[] = [
  {
    category: "Tecnología",
    skills: [
      "Desarrollo Web",
      "Flutter",
      "React / Next.js",
      "Node.js",
      "Python",
      "Bases de Datos SQL",
      "Cloud & DevOps",
      "Ciberseguridad",
    ],
  },
  {
    category: "Datos",
    skills: [
      "Excel Avanzado",
      "Power BI",
      "Análisis de Datos",
      "Estadística Aplicada",
      "SQL Analítico",
      "Machine Learning",
    ],
  },
  {
    category: "Negocio",
    skills: [
      "Gestión de Proyectos",
      "Finanzas Corporativas",
      "Marketing Digital",
      "Ventas B2B",
      "Emprendimiento",
      "Comercio Internacional",
    ],
  },
  {
    category: "Soft skills",
    skills: [
      "Liderazgo",
      "Comunicación Efectiva",
      "Trabajo en Equipo",
      "Resolución de Problemas",
      "Oratoria",
      "Inglés B2/C1",
    ],
  },
] as const;

export const STUDENT_TRACK_OPTIONS = [
  "Desarrollo de Software",
  "Datos e Inteligencia de Negocios",
  "Marketing y Comunicación",
  "Finanzas y Administración",
  "Ingeniería Industrial y Operaciones",
  "Derecho y Relaciones Internacionales",
  "Diseño y Producto",
  "Salud y Ciencias Biomédicas",
] as const;

export const STUDENT_MODALITY_OPTIONS = [
  "Remoto",
  "Híbrido",
  "Presencial",
] as const;

export function mapRegistrationApiErrorMessage(
  error: unknown,
  fallback: string,
): string {
  if (!(error instanceof ApiError)) {
    return fallback;
  }

  switch (error.code) {
    case "CHALLENGE_USED":
      return "Este código ya fue utilizado anteriormente. Solicita un nuevo envío si necesitas verificar otra vez.";
    case "VERIFICATION_ATTEMPTS_EXCEEDED":
      return "Superaste el límite de intentos permitidos. Solicita un código nuevo para continuar.";
    case "VERIFICATION_COOLDOWN":
      return "Debes esperar unos segundos antes de solicitar otro código de verificación.";
    case "VERIFICATION_RATE_LIMIT":
      return "Alcanzaste el límite temporal de envíos de código. Intenta nuevamente más tarde.";
    case "INSTITUTIONAL_RECORD_CHANGED":
      return "Tu registro en el padrón institucional UAM cambió. Vuelve al paso inicial e ingresa tu CIF nuevamente.";
    default:
      return error.message || fallback;
  }
}
