import { ApiError, apiClient } from "@/lib/api";
import type { Disclosure, SensitiveField } from "@/features/participant/personal-profile-api";
import type {
  AcademicStatus,
  ApprovalStatus,
  PublicPrivacyPolicy,
  Role,
  StudentProfileSummary,
} from "@/types/api";

export interface InstitutionalCheckResult {
  eligible: boolean;
  academicStatus: AcademicStatus | null;
  mayRequestAlumniReview: boolean;
  fullName?: string | null;
  major?: string | null;
  institutionalEmail?: string | null;
}

export interface ParticipantRegisterPayload {
  email: string;
  password: string;
  prefillFromRoster: boolean;
  cif: string;
  role: "STUDENT" | "ALUMNI";
  consentAccepted: true;
  consentVersion: string;
  firstName?: string;
  lastName?: string;
  major?: string;
  gender?: string;
  graduationYear?: number;
  personalInformation?: Partial<Record<SensitiveField, Disclosure>>;
}

export interface ParticipantRegisterResult {
  requiresEmailVerification: boolean;
  verificationRequestId: string;
  email: string;
  role: Role;
  approvalStatus: ApprovalStatus;
  personalInformationStatus?: "SAVED" | "DEFERRED";
}

export type RegistrationPersonalOptions = { enabled: false } | {
  enabled: true;
  purposes: Record<SensitiveField, string | null>;
};

export async function getRegistrationPersonalOptions(signal: AbortSignal): Promise<RegistrationPersonalOptions> {
  const raw = await apiClient.get<unknown>("/auth/register/student/personal-information", { auth: "none", signal });
  if (!isRecord(raw) || raw.enabled !== true || !isRecord(raw.purposes)) return { enabled: false };
  const purpose = (value: unknown) => typeof value === "string" ? value.trim() || null : null;
  return { enabled: true, purposes: { ethnicity: purpose(raw.purposes.ethnicity), disability: purpose(raw.purposes.disability) } };
}

export interface EmailVerificationConfirmPayload {
  requestId: string;
  code: string;
  reviewRegistration?: boolean;
}

export interface EmailVerificationConfirmResult {
  verified: boolean;
  emailVerified: boolean;
  approvalStatus: ApprovalStatus;
  canApply: boolean;
  reviewToken?: string | null;
}

export interface RegistrationReviewData {
  cif: string;
  firstName: string;
  lastName: string;
  major: string;
  gender: string | null;
  graduationYear: number | null;
  role: Role;
  email: string;
  approvalStatus: ApprovalStatus;
}

export interface CompleteRegistrationReviewPayload {
  firstName: string;
  lastName: string;
  major: string;
  gender?: string;
  graduationYear?: number;
}

export interface CompleteRegistrationReviewResult {
  completed: boolean;
  approvalStatus: ApprovalStatus;
  canApply?: boolean;
}

export interface CompanyRegisterPayload {
  companyName: string;
  email: string;
  nif: string;
  sector: string;
  phone: string;
  recruiterAcademicLevel: string;
  recruiterJobTitle: string;
  corporatePhone: string;
  phoneExtension?: string | null;
  location: string;
  officeAddress: string;
  description: string;
  contactName: string;
  consentAccepted: true;
  consentVersion: string;
}

export interface CompanyRegisterResult {
  approvalStatus: ApprovalStatus;
  mustChangePassword: boolean;
  email: string;
  companyName: string;
}

export interface StudentOnboardingProfilePayload {
  skills: string[];
  preferredTracks?: string[];
  preferredModalities?: string[];
  preferredCity?: string | null;
  availability?: string | null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function asString(
  record: Record<string, unknown>,
  key: string,
  fallback = "",
): string {
  const value = record[key];
  return typeof value === "string" ? value : fallback;
}

function asOptionalNullableString(
  record: Record<string, unknown>,
  key: string,
): string | null {
  const value = record[key];
  if (typeof value === "string") return value;
  return null;
}

function asBoolean(
  record: Record<string, unknown>,
  key: string,
  fallback = false,
): boolean {
  const value = record[key];
  return typeof value === "boolean" ? value : fallback;
}

function asApprovalStatus(
  value: unknown,
  fallback: ApprovalStatus = "PENDING",
): ApprovalStatus {
  if (value === "PENDING" || value === "APPROVED" || value === "REJECTED") {
    return value;
  }
  return fallback;
}

function asRole(value: unknown, fallback: Role = "STUDENT"): Role {
  if (
    value === "STUDENT" ||
    value === "ALUMNI" ||
    value === "COMPANY" ||
    value === "ADMIN"
  ) {
    return value;
  }
  return fallback;
}

export async function fetchPrivacyPolicy(
  signal?: AbortSignal,
): Promise<PublicPrivacyPolicy> {
  const raw = await apiClient.get<unknown>("/auth/privacy-policy", {
    auth: "none",
    signal,
  });

  if (!isRecord(raw)) {
    throw new ApiError({
      kind: "invalid_response",
      code: "INVALID_PRIVACY_POLICY",
      message: "No fue posible interpretar el aviso de privacidad institucional.",
    });
  }

  return {
    status: raw.status === "approved" || raw.status === "academic-pilot" ? raw.status : "pending",
    registrationAvailable: asBoolean(raw, "registrationAvailable", false),
    version: asOptionalNullableString(raw, "version"),
    responsible: asString(
      raw,
      "responsible",
      "Universidad Americana (UAM) — UAM Connect",
    ),
    contact: asString(raw, "contact"),
    purpose: asString(raw, "purpose"),
    retention: asString(raw, "retention"),
    retentionDays:
      typeof raw.retentionDays === "number" ? raw.retentionDays : null,
    content: asString(raw, "content"),
  };
}

export async function checkInstitutionalCif(
  cif: string,
  signal?: AbortSignal,
): Promise<InstitutionalCheckResult> {
  const raw = await apiClient.post<unknown>(
    "/auth/institutional-check",
    { cif: cif.trim() },
    { auth: "none", signal },
  );

  if (!isRecord(raw)) {
    throw new ApiError({
      kind: "invalid_response",
      code: "INVALID_INSTITUTIONAL_CHECK",
      message: "La verificación de CIF devolvió una respuesta inesperada.",
    });
  }

  const academicStatus =
    raw.academicStatus === "STUDENT" || raw.academicStatus === "ALUMNI"
      ? raw.academicStatus
      : null;

  return {
    eligible: asBoolean(raw, "eligible", false),
    academicStatus,
    mayRequestAlumniReview: asBoolean(raw, "mayRequestAlumniReview", false),
    fullName: asOptionalNullableString(raw, "fullName"),
    major: asOptionalNullableString(raw, "major"),
    institutionalEmail: asOptionalNullableString(raw, "institutionalEmail"),
  };
}

export async function registerParticipant(
  payload: ParticipantRegisterPayload,
  signal?: AbortSignal,
): Promise<ParticipantRegisterResult> {
  const raw = await apiClient.post<unknown>(
    "/auth/register/student",
    {
      ...payload,
      email: payload.email.trim(),
      cif: payload.cif.trim(),
    },
    { auth: "none", signal },
  );

  if (!isRecord(raw)) {
    throw new ApiError({
      kind: "invalid_response",
      code: "INVALID_REGISTER_PAYLOAD",
      message: "El servidor devolvió un formato inesperado al registrar la cuenta.",
    });
  }

  const verificationRequestId = asString(raw, "verificationRequestId").trim();
  if (!verificationRequestId) {
    throw new ApiError({
      kind: "invalid_response",
      code: "MISSING_VERIFICATION_REQUEST_ID",
      message:
        "No se recibió el identificador de verificación de correo. Intenta nuevamente.",
    });
  }

  const rawUser = isRecord(raw.user) ? raw.user : raw;

  return {
    requiresEmailVerification: asBoolean(
      raw,
      "requiresEmailVerification",
      true,
    ),
    verificationRequestId,
    email: asString(rawUser, "email", payload.email.trim()),
    role: asRole(rawUser.role, payload.role),
    approvalStatus: asApprovalStatus(
      rawUser.approvalStatus,
      payload.role === "ALUMNI" ? "PENDING" : "APPROVED",
    ),
    ...(raw.personalInformationStatus === "SAVED" || raw.personalInformationStatus === "DEFERRED"
      ? { personalInformationStatus: raw.personalInformationStatus }
      : {}),
  };
}

export async function confirmEmailVerification(
  payload: EmailVerificationConfirmPayload,
  signal?: AbortSignal,
): Promise<EmailVerificationConfirmResult> {
  const raw = await apiClient.post<unknown>(
    "/auth/email-verification/confirm",
    {
      requestId: payload.requestId.trim(),
      code: payload.code.trim(),
      reviewRegistration: payload.reviewRegistration ?? true,
    },
    { auth: "none", signal },
  );

  if (!isRecord(raw)) {
    throw new ApiError({
      kind: "invalid_response",
      code: "INVALID_EMAIL_VERIFY_PAYLOAD",
      message: "No fue posible procesar la confirmación del correo.",
    });
  }

  return {
    verified: asBoolean(raw, "verified", true),
    emailVerified: asBoolean(raw, "emailVerified", true),
    approvalStatus: asApprovalStatus(raw.approvalStatus, "PENDING"),
    canApply: asBoolean(raw, "canApply", false),
    reviewToken: asOptionalNullableString(raw, "reviewToken"),
  };
}

export async function resendEmailVerification(
  requestId: string,
  signal?: AbortSignal,
): Promise<{ requestId: string }> {
  const raw = await apiClient.post<unknown>(
    "/auth/email-verification/request",
    { requestId: requestId.trim() },
    { auth: "none", signal },
  );

  const nextRequestId =
    isRecord(raw) && typeof raw.requestId === "string" && raw.requestId.trim()
      ? raw.requestId.trim()
      : requestId.trim();

  return { requestId: nextRequestId };
}

export async function fetchRegistrationReview(
  reviewToken: string,
  signal?: AbortSignal,
): Promise<RegistrationReviewData> {
  const raw = await apiClient.get<unknown>("/auth/registration-review", {
    auth: "none",
    headers: { Authorization: `Bearer ${reviewToken}` },
    signal,
  });

  if (!isRecord(raw)) {
    throw new ApiError({
      kind: "invalid_response",
      code: "INVALID_REVIEW_PAYLOAD",
      message: "No se pudieron leer los datos de revisión de registro.",
    });
  }

  return {
    cif: asString(raw, "cif"),
    firstName: asString(raw, "firstName"),
    lastName: asString(raw, "lastName"),
    major: asString(raw, "major"),
    gender: asOptionalNullableString(raw, "gender"),
    graduationYear:
      typeof raw.graduationYear === "number" ? raw.graduationYear : null,
    role: asRole(raw.role, "STUDENT"),
    email: asString(raw, "email"),
    approvalStatus: asApprovalStatus(raw.approvalStatus, "PENDING"),
  };
}

export async function completeRegistrationReview(
  reviewToken: string,
  payload: CompleteRegistrationReviewPayload,
  signal?: AbortSignal,
): Promise<CompleteRegistrationReviewResult> {
  const body: Record<string, unknown> = {
    firstName: payload.firstName.trim(),
    lastName: payload.lastName.trim(),
    major: payload.major.trim(),
  };

  if (payload.gender?.trim()) {
    body.gender = payload.gender.trim();
  }
  if (
    typeof payload.graduationYear === "number" &&
    Number.isFinite(payload.graduationYear)
  ) {
    body.graduationYear = payload.graduationYear;
  }

  const raw = await apiClient.put<unknown>("/auth/registration-review", body, {
    auth: "none",
    headers: { Authorization: `Bearer ${reviewToken}` },
    signal,
  });

  if (!isRecord(raw)) {
    throw new ApiError({
      kind: "invalid_response",
      code: "INVALID_REVIEW_COMPLETE_PAYLOAD",
      message: "La confirmación de registro devolvió una respuesta inesperada.",
    });
  }

  return {
    completed: asBoolean(raw, "completed", true),
    approvalStatus: asApprovalStatus(raw.approvalStatus, "APPROVED"),
    canApply: typeof raw.canApply === "boolean" ? raw.canApply : undefined,
  };
}

export async function resumeRegistrationReview(
  transientLoginToken: string,
  signal?: AbortSignal,
): Promise<{ reviewToken: string }> {
  const raw = await apiClient.post<unknown>(
    "/auth/registration-review/resume",
    {},
    {
      auth: "none",
      headers: { Authorization: `Bearer ${transientLoginToken}` },
      signal,
    },
  );

  if (!isRecord(raw) || typeof raw.reviewToken !== "string" || !raw.reviewToken.trim()) {
    throw new ApiError({
      kind: "invalid_response",
      code: "INVALID_REVIEW_RESUME",
      message:
        "No fue posible reanudar la revisión de registro. Inicia sesión nuevamente.",
    });
  }

  return { reviewToken: raw.reviewToken.trim() };
}

export async function requestPasswordRecovery(
  email: string,
  signal?: AbortSignal,
): Promise<{ requested: boolean }> {
  const raw = await apiClient.post<unknown>(
    "/auth/forgot-password",
    { email: email.trim() },
    { auth: "none", signal },
  );

  if (isRecord(raw) && typeof raw.requested === "boolean") {
    return { requested: raw.requested };
  }

  return { requested: true };
}

export async function verifyRecoveryOtp(
  email: string,
  otp: string,
  signal?: AbortSignal,
): Promise<{ valid: boolean }> {
  const raw = await apiClient.post<unknown>(
    "/auth/verify-otp",
    { email: email.trim(), otp: otp.trim() },
    { auth: "none", signal },
  );

  if (isRecord(raw) && typeof raw.valid === "boolean") {
    return { valid: raw.valid };
  }

  return { valid: true };
}

export async function resetPasswordWithOtp(
  payload: { email: string; otp: string; newPassword: string },
  signal?: AbortSignal,
): Promise<{ updated: boolean }> {
  await apiClient.post<unknown>(
    "/auth/reset-password",
    {
      email: payload.email.trim(),
      token: payload.otp.trim(),
      newPassword: payload.newPassword,
    },
    { auth: "none", signal },
  );

  return { updated: true };
}

export async function changeInitialPassword(
  transientToken: string,
  newPassword: string,
  signal?: AbortSignal,
): Promise<{ requiresLogin: boolean }> {
  const raw = await apiClient.patch<unknown>(
    "/auth/change-password",
    { newPassword },
    {
      auth: "none",
      headers: { Authorization: `Bearer ${transientToken}` },
      signal,
    },
  );

  if (isRecord(raw) && typeof raw.requiresLogin === "boolean") {
    return { requiresLogin: raw.requiresLogin };
  }

  return { requiresLogin: true };
}

export async function registerCompany(
  payload: CompanyRegisterPayload,
  signal?: AbortSignal,
): Promise<CompanyRegisterResult> {
  const raw = await apiClient.post<unknown>(
    "/auth/register/company",
    {
      ...payload,
      companyName: payload.companyName.trim(),
      email: payload.email.trim(),
      nif: payload.nif.trim().toUpperCase(),
      contactName: payload.contactName.trim(),
      location: payload.location.trim(),
      officeAddress: payload.officeAddress.trim(),
      description: payload.description.trim(),
    },
    { auth: "none", signal },
  );

  const record = isRecord(raw) ? raw : {};
  const userRecord = isRecord(record.user) ? record.user : record;
  const companyRecord = isRecord(record.company) ? record.company : record;

  return {
    approvalStatus: asApprovalStatus(
      companyRecord.approvalStatus ?? userRecord.approvalStatus,
      "PENDING",
    ),
    mustChangePassword: asBoolean(userRecord, "mustChangePassword", true),
    email: asString(userRecord, "email", payload.email.trim()),
    companyName: asString(
      companyRecord,
      "companyName",
      payload.companyName.trim(),
    ),
  };
}

export async function updateStudentOnboardingProfile(
  payload: StudentOnboardingProfilePayload,
  signal?: AbortSignal,
): Promise<StudentProfileSummary> {
  return apiClient.put<StudentProfileSummary>(
    "/profile/student",
    {
      skills: payload.skills,
      ...(payload.preferredTracks !== undefined
        ? { preferredTracks: payload.preferredTracks }
        : {}),
      ...(payload.preferredModalities !== undefined
        ? { preferredModalities: payload.preferredModalities }
        : {}),
      ...(payload.preferredCity !== undefined
        ? { preferredCity: payload.preferredCity }
        : {}),
      ...(payload.availability !== undefined
        ? { availability: payload.availability }
        : {}),
    },
    { auth: "required", signal },
  );
}

export async function markStudentCompletionAnimationShown(
  signal?: AbortSignal,
): Promise<{ shown: boolean }> {
  await apiClient.post<unknown>(
    "/profile/student/completion-animation-shown",
    {},
    { auth: "required", signal },
  );
  return { shown: true };
}
