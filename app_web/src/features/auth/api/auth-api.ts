import { ApiError, apiClient } from "@/lib/api";
import type {
  ApprovalStatus,
  AuthMeData,
  AuthPortalTrack,
  AuthenticatedSessionUser,
  CompanyDashboardSummary,
  CompanyProfileSummary,
  LoginPayload,
  LoginResponseData,
  Role,
  SessionTerminationReason,
  StudentProfileSummary,
} from "@/types/api";

const VALID_ROLES: ReadonlySet<Role> = new Set([
  "ADMIN",
  "STUDENT",
  "ALUMNI",
  "COMPANY",
]);

const VALID_APPROVAL_STATUSES: ReadonlySet<ApprovalStatus> = new Set([
  "PENDING",
  "APPROVED",
  "REJECTED",
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readRequiredString(
  record: Record<string, unknown>,
  key: string,
): string {
  const value = record[key];
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new ApiError({
      kind: "invalid_response",
      code: "INVALID_AUTH_PAYLOAD",
      message: "La respuesta del servidor no contiene una sesión válida.",
    });
  }
  return value;
}

function readOptionalNullableString(
  record: Record<string, unknown>,
  key: string,
): string | null {
  const value = record[key];
  if (value === undefined || value === null) return null;
  if (typeof value === "string") return value;
  throw new ApiError({
    kind: "invalid_response",
    code: "INVALID_AUTH_PAYLOAD",
    message: "La respuesta del servidor no tiene el formato esperado.",
  });
}

function readBoolean(
  record: Record<string, unknown>,
  key: string,
  fallback?: boolean,
): boolean {
  const value = record[key];
  if (typeof value === "boolean") return value;
  if (value === undefined && fallback !== undefined) return fallback;
  throw new ApiError({
    kind: "invalid_response",
    code: "INVALID_AUTH_PAYLOAD",
    message: "La respuesta del servidor no tiene el formato esperado.",
  });
}

function readRole(record: Record<string, unknown>): Role {
  const value = record.role;
  if (typeof value === "string" && VALID_ROLES.has(value as Role)) {
    return value as Role;
  }
  throw new ApiError({
    kind: "invalid_response",
    code: "INVALID_AUTH_ROLE",
    message: "El servidor devolvió un rol de usuario no reconocido.",
  });
}

function readApprovalStatus(record: Record<string, unknown>): ApprovalStatus {
  const value = record.approvalStatus;
  if (
    typeof value === "string" &&
    VALID_APPROVAL_STATUSES.has(value as ApprovalStatus)
  ) {
    return value as ApprovalStatus;
  }
  return "PENDING";
}

export function isParticipantRole(role: Role): boolean {
  return role === "STUDENT" || role === "ALUMNI";
}

export function isCompanyRole(role: Role): boolean {
  return role === "COMPANY";
}

export function isRoleAllowedInTrack(
  role: Role,
  track: AuthPortalTrack,
): boolean {
  return track === "participant" ? isParticipantRole(role) : isCompanyRole(role);
}

export function resolveDashboardPathForRole(role: Role): string | null {
  if (isParticipantRole(role)) return "/student-dashboard";
  if (isCompanyRole(role)) return "/company-dashboard";
  return null;
}

export function resolveLoginPathForTrack(track: AuthPortalTrack): string {
  return track === "company" ? "/company-login" : "/login";
}

export function resolveRoleLabel(role: Role): string {
  switch (role) {
    case "STUDENT":
      return "Estudiante UAM";
    case "ALUMNI":
      return "Egresado UAM";
    case "COMPANY":
      return "Empresa aliada";
    case "ADMIN":
      return "Administración UAM";
  }
}

export function parseLoginResponseData(raw: unknown): LoginResponseData {
  if (!isRecord(raw) || !isRecord(raw.user)) {
    throw new ApiError({
      kind: "invalid_response",
      code: "INVALID_AUTH_PAYLOAD",
      message: "La respuesta de inicio de sesión no es válida.",
    });
  }

  const user = raw.user;

  return {
    token: readRequiredString(raw, "token"),
    requiresEmailVerification: readBoolean(raw, "requiresEmailVerification", false),
    verificationRequestId: readOptionalNullableString(raw, "verificationRequestId"),
    requiresRegistrationReview: readBoolean(
      raw,
      "requiresRegistrationReview",
      false,
    ),
    mustChangePassword: readBoolean(raw, "mustChangePassword", false),
    user: {
      id: readRequiredString(user, "id"),
      email: readRequiredString(user, "email"),
      role: readRole(user),
      approvalStatus: readApprovalStatus(user),
      verified: readBoolean(user, "verified", false),
      emailVerified: readBoolean(user, "emailVerified", true),
      canApply: readBoolean(user, "canApply", false),
      profilePictureUrl: readOptionalNullableString(user, "profilePictureUrl"),
      firstName: readOptionalNullableString(user, "firstName"),
      lastName: readOptionalNullableString(user, "lastName"),
      sharedReviewAccount: readBoolean(user, "sharedReviewAccount", false),
    },
  };
}

export function parseAuthMeData(raw: unknown): AuthMeData {
  if (!isRecord(raw)) {
    throw new ApiError({
      kind: "invalid_response",
      code: "INVALID_AUTH_ME_PAYLOAD",
      message: "La respuesta de verificación de sesión no es válida.",
    });
  }

  const authVersion =
    typeof raw.authVersion === "number" && Number.isFinite(raw.authVersion)
      ? raw.authVersion
      : 0;

  return {
    id: readRequiredString(raw, "id"),
    email: readRequiredString(raw, "email"),
    role: readRole(raw),
    mustChangePassword: readBoolean(raw, "mustChangePassword", false),
    approvalStatus: readApprovalStatus(raw),
    verified: readBoolean(raw, "verified", false),
    emailVerified: readBoolean(raw, "emailVerified", true),
    canApply: readBoolean(raw, "canApply", false),
    authVersion,
    firstName: readOptionalNullableString(raw, "firstName"),
    lastName: readOptionalNullableString(raw, "lastName"),
    sharedReviewAccount: readBoolean(raw, "sharedReviewAccount", false),
    requiresEmailVerification: readBoolean(raw, "requiresEmailVerification", false),
    requiresRegistrationReview: readBoolean(
      raw,
      "requiresRegistrationReview",
      false,
    ),
    verificationRequestId: readOptionalNullableString(raw, "verificationRequestId"),
  };
}

export function toSessionUserFromLogin(
  data: LoginResponseData,
): AuthenticatedSessionUser {
  return {
    id: data.user.id,
    email: data.user.email,
    role: data.user.role,
    approvalStatus: data.user.approvalStatus,
    verified: data.user.verified,
    emailVerified: data.user.emailVerified,
    canApply: data.user.canApply,
    mustChangePassword: data.mustChangePassword,
    requiresEmailVerification: data.requiresEmailVerification,
    requiresRegistrationReview: data.requiresRegistrationReview,
    verificationRequestId: data.verificationRequestId,
    firstName: data.user.firstName,
    lastName: data.user.lastName,
    sharedReviewAccount: Boolean(data.user.sharedReviewAccount),
    profilePictureUrl: data.user.profilePictureUrl,
  };
}

export function toSessionUserFromMe(
  data: AuthMeData,
  previousProfilePictureUrl: string | null = null,
): AuthenticatedSessionUser {
  return {
    id: data.id,
    email: data.email,
    role: data.role,
    approvalStatus: data.approvalStatus,
    verified: data.verified,
    emailVerified: data.emailVerified,
    canApply: data.canApply,
    mustChangePassword: data.mustChangePassword,
    requiresEmailVerification: data.requiresEmailVerification,
    requiresRegistrationReview: data.requiresRegistrationReview,
    verificationRequestId: data.verificationRequestId,
    firstName: data.firstName,
    lastName: data.lastName,
    sharedReviewAccount: Boolean(data.sharedReviewAccount),
    profilePictureUrl: previousProfilePictureUrl,
    authVersion: data.authVersion,
  };
}

/**
 * Evalúa si la cuenta autenticada tiene bloqueos de estado que impiden
 * habilitar una sesión activa de dashboard dentro de M02-A.
 */
export function evaluateAccountSessionBlock(
  user: AuthenticatedSessionUser,
): { reason: SessionTerminationReason; message: string } | null {
  if (user.mustChangePassword) {
    return {
      reason: "password_change_required",
      message:
        "Debes cambiar tu contraseña temporal antes de continuar. Utiliza el botón inferior para definir tu contraseña definitiva.",
    };
  }

  if (user.approvalStatus === "REJECTED") {
    return {
      reason: "disabled",
      message:
        "Tu cuenta está deshabilitada o fue rechazada por administración UAM. Contacta a soporte institucional.",
    };
  }

  if (isCompanyRole(user.role) && user.approvalStatus !== "APPROVED") {
    return {
      reason: "disabled",
      message:
        "Tu cuenta de empresa no se encuentra habilitada en este momento. Verifica el estado de aprobación institucional.",
    };
  }

  if (
    isParticipantRole(user.role) &&
    (user.requiresEmailVerification || !user.emailVerified)
  ) {
    return {
      reason: "email_verification_required",
      message:
        "Debes confirmar tu correo electrónico antes de ingresar al portal. Puedes completar la verificación con tu código OTP ahora.",
    };
  }

  if (isParticipantRole(user.role) && user.requiresRegistrationReview) {
    return {
      reason: "registration_review_required",
      message:
        "Tu cuenta requiere completar la revisión inicial de datos de registro antes de ingresar.",
    };
  }

  return null;
}

export async function loginWithCredentials(
  payload: LoginPayload,
  signal?: AbortSignal,
  portalTrack?: AuthPortalTrack,
): Promise<LoginResponseData> {
  const raw = await apiClient.post<unknown>(
    "/auth/login",
    {
      ...(payload.cif !== undefined ? { cif: payload.cif.trim() } : { email: payload.email.trim() }),
      password: payload.password,
      portalTrack,
    },
    { auth: "none", signal },
  );
  return parseLoginResponseData(raw);
}

export async function fetchCurrentSession(
  signal?: AbortSignal,
): Promise<AuthMeData> {
  const raw = await apiClient.get<unknown>("/auth/me", {
    auth: "required",
    signal,
  });
  return parseAuthMeData(raw);
}

export async function fetchStudentProfileSummary(
  signal?: AbortSignal,
): Promise<StudentProfileSummary> {
  return apiClient.get<StudentProfileSummary>("/profile/student", {
    auth: "required",
    signal,
  });
}

export async function fetchCompanyProfileSummary(
  signal?: AbortSignal,
): Promise<CompanyProfileSummary> {
  return apiClient.get<CompanyProfileSummary>("/company/profile", {
    auth: "required",
    signal,
  });
}

export async function fetchCompanyDashboardSummary(
  signal?: AbortSignal,
): Promise<CompanyDashboardSummary> {
  return apiClient.get<CompanyDashboardSummary>("/company/dashboard", {
    auth: "required",
    signal,
  });
}
