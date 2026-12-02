/**
 * lib/apiClient.ts
 * ────────────────────────────────────────────────────────────────────────────
 * Cliente API centralizado — Bolsa de Trabajo UAM (Panel Admin)
 *
 * Responsabilidades:
 *  1. Apuntar a la URL base del backend (http://172.20.10.2:5000/api)
 *  2. Inyectar el JWT desde el almacén de sesión elegido al iniciar sesión
 *  3. Desenvolver el envelope { success, data, message } automáticamente
 *  4. Exportar funciones tipadas para cada endpoint del Contrato API v2
 * ────────────────────────────────────────────────────────────────────────────
 */

// ─── Configuración base ───────────────────────────────────────────────────────

import type { InternshipFilters, InternshipReport } from "./internshipReport";

const BASE_URL =
  process.env.NEXT_PUBLIC_API_URL ?? "http://172.20.10.2:5000/api";

export interface PublicPrivacyPolicy {
  status: "approved" | "pending" | "academic-pilot";
  registrationAvailable: boolean;
  version: string | null;
  responsible: string;
  contact: string;
  purpose: string;
  retention: string;
  retentionDays: number | null;
  content: string;
}

// Público: nunca adjunta el token de administración ni modifica su sesión.
export async function getPublicPrivacyPolicy(signal?: AbortSignal): Promise<PublicPrivacyPolicy> {
  const res = await fetch(`${BASE_URL}/auth/privacy-policy`, { cache: "no-store", credentials: "omit", signal });
  const body = await res.json();
  if (!res.ok || body.success !== true || !body.data || typeof body.data.content !== "string") throw new Error("No se pudo consultar el aviso vigente.");
  return body.data as PublicPrivacyPolicy;
}

// ─── Tipos del Dominio (Contrato de API v2 — espejo de schema.prisma) ────────

export type Role = "ADMIN" | "STUDENT" | "ALUMNI" | "COMPANY";
export type ApprovalStatus = "PENDING" | "APPROVED" | "REJECTED";
export type JobStatus =
  | "DRAFT"
  | "PENDING_APPROVAL"
  | "OPEN"
  | "PAUSED"
  | "CLOSED"
  | "ARCHIVED"
  | "REJECTED";
export type OpportunityType = "VACANCY" | "INTERNSHIP";
export type JobModality = "ON_SITE" | "HYBRID" | "REMOTE";
export type ApplicationStatus =
  "PENDING" | "REVIEWING" | "ACCEPTED" | "REJECTED" | "WITHDRAWN";
export type DashboardPeriod = "week" | "month" | "year";
export type AuditEventType =
  | "EV_APP_01"
  | "EV_APP_02"
  | "EV_APP_03"
  | "EV_APP_04"
  | "EV_JOB_01"
  | "EV_JOB_02"
  | "EV_JOB_03"
  | "EV_JOB_04"
  | "EV_JOB_05"
  | "EV_JOB_06"
  | "EV_JOB_07"
  | "EV_JOB_08"
  | "EV_ID_01"
  | "EV_ID_02"
  | "EV_CO_01";

// — Auth -----------------------------------------------------------------------
export interface LoginCredentials {
  email: string;
  password: string;
}

export interface AuthResponse {
  token: string;
  user: {
    id: string;
    email: string;
    role: Role;
    mustChangePassword: boolean;
    profilePictureUrl: string | null;
    sharedReviewAccount?: boolean;
    approvalStatus?: ApprovalStatus;
    verified?: boolean;
    canApply?: boolean;
  };
}

export interface ChangePasswordPayload {
  currentPassword: string;
  newPassword: string;
}

export interface ForgotPasswordPayload {
  email: string;
}

export interface ResetPasswordPayload {
  email: string;
  token: string;
  newPassword: string;
}

// — Perfiles ------------------------------------------------------------------
export interface CompanyProfile {
  operationStatus?: "ENABLED" | "SUSPENDED";
  lastSuspendedAt?: string | null;
  id: string;
  userId: string;
  companyName: string;
  contactName: string;
  nif: string;
  sector: string;
  phone: string;
  recruiterAcademicLevel?: string | null;
  recruiterJobTitle?: string | null;
  corporatePhone?: string | null;
  phoneExtension?: string | null;
  location: string;
  officeAddress: string;
  website?: string | null;
  description: string | null;
  approvalStatus: ApprovalStatus;
  rejectionReason?: string | null;
  _count?: { jobs: number };
  user?: { email: string; createdAt: string };
}

export interface StudentProfile {
  id: string;
  userId: string;
  cif: string;
  firstName: string;
  lastName: string;
  gender: string | null;
  major: string;
  graduationYear: number | null;
  experience: string | null;
  cvUrl: string | null;
  skills: string[];
  institutionalRecordId?: string | null;
  currentCvDocumentId?: string | null;
}

// — Padrón Institucional y Participantes (P6) ---------------------------------
export interface InstitutionalRecord {
  id: string;
  cif: string;
  fullName?: string | null;
  email?: string | null;
  institutionalEmail?: string | null;
  academicStatus: "STUDENT" | "ALUMNI";
  faculty?: string | null;
  career?: string | null;
  major?: string | null;
  isActive?: boolean;
  active?: boolean;
  graduationYear?: number | null;
  sourceBatch?: string | null;
  importedAt?: string;
  updatedAt?: string;
  enrollments?: Array<{
    programCode: string;
    programName: string;
    academicStatus: "ACTIVE" | "ALUMNI" | "GRADUATED" | "INACTIVE";
    sourceRow: number;
    verifiedGrade?: { value: string; scaleCode: string; academicPeriod: string } | null;
  }>;
}

export interface ImportInstitutionalRecordInput {
  cif: string;
  fullName?: string;
  email?: string;
  academicStatus?: "STUDENT" | "ALUMNI";
  faculty?: string;
  career?: string;
  isActive?: boolean;
  graduationYear?: number;
}

export interface ImportInstitutionalRecordsResponse {
  scope?: "academic-pilot";
  sourceVersionId: string;
  sha256: string;
  recordCount: number;
  activeStudents: number;
  activeAlumni: number;
  rejected: Array<{ row?: number; cif: string; reason: string }>;
}

export interface InstitutionalSource {
  id: string;
  sha256: string;
  activatedAt: string;
  filename: string;
  recordCount?: number;
}
export interface InstitutionalRecordsResponse {
  pilotAvailable?: boolean;
  records: InstitutionalRecord[];
  pagination: {
    total: number;
    page?: number;
    limit?: number;
    totalPages?: number;
    pages?: number;
  };
  source: InstitutionalSource | null;
}

export interface ParticipantRecord {
  deactivatedAt?: string | null;
  emailVerified?: boolean;
  verified?: boolean;
  id: string;
  email: string;
  role: "STUDENT" | "ALUMNI";
  approvalStatus: ApprovalStatus;
  verifiedAt?: string | null;
  cif: string;
  firstName: string;
  lastName: string;
  major: string;
  faculty?: string | null;
  graduationYear?: number | null;
  institutionalMatch: boolean;
  institutionalRecordId?: string | null;
  rejectionReason?: string | null;
  createdAt: string;
}

// — Dashboard -----------------------------------------------------------------
export interface DashboardStats {
  metrics: {
    pendingTasks: {
      value: number;
      trend: number;
      breakdown?: { companies: number; jobs: number; alumni: number };
    };
    activeCompanies: { value: number; trend: number };
    publishedJobs: { value: number; trend: number };
    selectedParticipants?: { value: number; trend: number };
    /** Fallback retrocompatible con versiones previas del endpoint */
    placementRate?: { value: number; trend: number };
  };
  weeklyChartData: Array<{
    name: string;
    publicadas: number;
    aplicaciones: number;
  }>;
  recentActivity: Array<{
    id: string;
    actionType: string;
    eventType?: string | null;
    entityName: string;
    createdAt: string;
    user: {
      email: string;
      adminProfile?: { firstName: string; lastName: string } | null;
    };
  }>;
}

// — Vacantes / Oportunidades (P2 y P7) ----------------------------------------
export interface Job {
  id: string;
  companyProfileId: string;
  title: string;
  description: string;
  requirements: string | null;
  status: JobStatus;
  opportunityType?: OpportunityType | string;
  modality?: JobModality | string;
  location?: string | null;
  schedule?: string | null;
  contactDetails?: string | null;
  benefitsConditions?: string | null;
  applicationDeadline?: string | null;
  targetCareers?: string[];
  offersSalary?: boolean;
  salaryRange?: string | null;
  salaryMin?: number | null;
  salaryMax?: number | null;
  slotsAvailable?: number;
  applicationLimit?: number;
  currentVersionId?: string | null;
  versionNumber?: number | null;
  isRevision?: boolean;
  nextVersionNumber?: number | null;
  reviewRequestEventId?: string | null;
  publishedAt?: string | null;
  archivedAt?: string | null;
  createdAt: string;
  updatedAt: string;
  companyProfile?: Pick<
    CompanyProfile,
    "companyName" | "location" | "officeAddress" | "sector"
  >;
  _count?: { applications: number };
}

export interface CreateJobPayload {
  title: string;
  description: string;
  requirements?: string;
  opportunityType?: OpportunityType;
  modality?: JobModality;
  location?: string;
  schedule?: string;
  contactDetails?: string;
  benefitsConditions?: string;
  applicationDeadline?: string | null;
  targetCareers?: string[];
}

export interface UpdateJobStatusPayload {
  reviewRequestEventId?: string | null;
  status: "OPEN" | "REJECTED" | "ARCHIVED";
  reason?: string;
}

// — Postulaciones (5 estados, sin INTERVIEW) ----------------------------------
export interface Application {
  id: string;
  userId: string;
  jobId: string;
  status: ApplicationStatus;
  appliedCvUrl: string | null;
  cvDocumentId?: string | null;
  jobVersionId?: string | null;
  appliedAt: string;
  withdrawnAt?: string | null;
  job?: Pick<Job, "title" | "companyProfile">;
  user?: {
    email: string;
    studentProfile?: Pick<StudentProfile, "firstName" | "lastName">;
  };
}

// — Reportes Operativos P8 (6 Grupos Tabla 9) ---------------------------------
export interface ReportsFilterParams {
  startDate?: string;
  endDate?: string;
  career?: string;
  modality?: string;
  opportunityType?: string;
  companyProfileId?: string;
  companyId?: string;
  status?: string;
}

/** Contrato P8 compartido con buildOperationalReportData y las exportaciones. */
export interface ReportsGroups {
  publishedOpportunities: {
    totalDistinctJobs: number;
    byType: { VACANCY: number; INTERNSHIP: number };
    byStatus: Record<string, number>;
  };
  applications: {
    totalAttempts: number;
    uniqueParticipants: number;
    byStatus: Record<string, number>;
  };
  opportunitiesByCareer: Array<{
    career: string;
    opportunitiesCount: number;
    applicationsCount: number;
  }>;
  companyActivity: {
    registered: number;
    approved: number;
    rejected: number;
    pending: number;
    withPublishedOpportunities: number;
  };
  selectedParticipants: {
    uniqueSelectedUsers: number;
    totalAcceptedApplications: number;
    byOpportunityType: { VACANCY: number; INTERNSHIP: number };
    scopeDisclaimer: string;
  };
  responseTimes: {
    medianHoursToFirstReview: number | null;
    medianHoursToDecision: number | null;
    sampleSizeReviews: number;
    sampleSizeDecisions: number;
  };
}
export interface ReportsResponse extends ReportsGroups {
  period?: { from: string; to: string };
  timezone?: string;
  generatedAt?: string;
}

// — Auditoría (Tabla C4) y Configuración (Tabla 8) ----------------------------
export interface AuditLogEntry {
  href?: string | null;
  id: string;
  source: "APPLICATION" | "JOB" | "IDENTITY" | "COMPANY";
  eventType: AuditEventType | string;
  actor: string;
  subject: string;
  summary: string;
  createdAt: string;
}

export interface AuditLogsResponse {
  events: AuditLogEntry[];
  pagination?: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}

export interface SystemSettings {
  staleJobDays: number;
  weeklyDigestEnabled: boolean;
  supportEmail?: string;
  maxCvSizeMb?: number;
}

// — Notificaciones ------------------------------------------------------------
export interface Notification {
  type?: string;
  metadata?: Record<string, unknown> | null;
  id: string;
  userId: string;
  message: string;
  isRead: boolean;
  createdAt: string;
}

export interface NotificationsResponse {
  notifications: Notification[];
  unreadCount: number;
}

// — Respuesta genérica de la API ----------------------------------------------
export interface ApiError {
  code?: string;
  error: string;
  message?: string;
  statusCode?: number;
}

interface BackendEnvelope<T> {
  success: boolean;
  data: T;
  message: string;
}

export interface ActiveCompaniesResponse {
  companies: Array<
    CompanyProfile & {
      jobStats: {
        total: number;
        open: number;
        pending: number;
        closed: number;
      };
    }
  >;
  pagination: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}

export interface CompanyDecisionResponse {
  companyId: string;
  companyName: string;
  approvalStatus: ApprovalStatus;
  emailSentTo?: string;
  temporaryPassword?: string;
  message: string;
}

// ─── Núcleo del cliente HTTP ──────────────────────────────────────────────────

function getToken(): string | null {
  if (typeof window === "undefined") return null;
  return (
    sessionStorage.getItem("uam_admin_token") ??
    localStorage.getItem("uam_admin_token")
  );
}

// Renovación única por pestaña; una respuesta antigua nunca restaura otra sesión.
const sessionRefreshes = new Map<string, Promise<string | null>>();
function expiredAccess(token: string) {
  try { const payload = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))); return typeof payload.exp === "number" && payload.exp * 1000 <= Date.now(); } catch { return false; }
}
async function refreshAdminAccess(expected: string): Promise<string | null> {
  const pending = sessionRefreshes.get(expected);
  if (pending) return pending;
  const operation = (async () => {
    if (getToken() !== expected) return null;
    const response = await fetch("/api/session/refresh", { method: "POST", credentials: "same-origin", cache: "no-store", redirect: "error",
      headers: { Authorization: `Bearer ${expected}`, "X-UAM-Session": "1" }, signal: AbortSignal.timeout(15000) });
    const body = await response.json();
    if (getToken() !== expected) return null;
    if (!response.ok || body.success !== true) {
      if (response.status === 401) return null;
      throw { error: "No se pudo renovar la sesión. Intenta nuevamente.", statusCode: response.status };
    }
    if (typeof body.data?.token !== "string" || !body.data.token) throw { error: "La respuesta de sesión no es válida." };
    for (const storage of [sessionStorage, localStorage]) if (storage.getItem("uam_admin_token") === expected) storage.setItem("uam_admin_token", body.data.token);
    privateSessionToken = body.data.token;
    return body.data.token as string;
  })();
  sessionRefreshes.set(expected, operation);
  void operation.finally(() => { if (sessionRefreshes.get(expected) === operation) sessionRefreshes.delete(expected); }).catch(() => {});
  return operation;
}

async function sessionFetch(url: string, options: RequestInit): Promise<Response> {
  const path = url.startsWith(BASE_URL) ? url.slice(BASE_URL.length) : "";
  if (path === "/auth/login") return fetch("/api/session/login", { ...options, credentials: "same-origin", cache: "no-store", redirect: "error",
    headers: { ...options.headers, "X-UAM-Session": "1" } });
  const headers = new Headers(options.headers);
  const original = headers.get("Authorization")?.replace(/^Bearer /, "");
  let token = original;
  if (token && token === getToken() && expiredAccess(token)) {
    token = await refreshAdminAccess(token) ?? undefined;
    if (!token) { handleSessionStatus(401); throw { error: "Tu sesión expiró.", statusCode: 401 }; }
    headers.set("Authorization", `Bearer ${token}`);
  }
  const send = () => fetch(url, { ...options, headers: Object.fromEntries(headers.entries()) });
  let response = await send();
  if (response.status === 401 && token && token === getToken()) {
    const body = await response.clone().json().catch(() => ({}));
    if (body.code === "TOKEN_EXPIRED") {
      const renewed = await refreshAdminAccess(token);
      if (renewed && !options.signal?.aborted) { headers.set("Authorization", `Bearer ${renewed}`); response = await send(); }
    }
  }
  return response;
}

let privateSessionToken: string | null = null;
let privateSessionEpoch = 0;

export function getPrivateAdminSession(): number | null {
  const token = getToken();
  if (token !== privateSessionToken) {
    privateSessionToken = token;
    privateSessionEpoch++;
  }
  return token ? privateSessionEpoch : null;
}

export function subscribePrivateAdminSession(listener: () => void) {
  const events = ["storage", "uam:admin-session-changed"];
  for (const event of events) window.addEventListener(event, listener);
  return () => {
    for (const event of events) window.removeEventListener(event, listener);
  };
}

function buildHeaders(
  extraHeaders?: HeadersInit,
  multipart = false,
): HeadersInit {
  const headers: Record<string, string> = {
    ...(multipart ? {} : { "Content-Type": "application/json" }),
    ...(extraHeaders as Record<string, string>),
  };

  const token = getToken();
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  return headers;
}

export async function request<T>(
  endpoint: string,
  options: RequestInit = {},
  expectedToken?: string | null,
): Promise<T> {
  const url = `${BASE_URL}${endpoint}`;
  if (process.env.NEXT_PUBLIC_UAM_R2_FILES === "true" && options.body instanceof FormData) {
    const field = endpoint === "/admin/institutional-records/import" ? "file"
      : /^\/participants\/jobs\/[\w-]+\/apply$/.test(endpoint) ? "cv" : null;
    const file = field ? options.body.get(field) : null;
    if (field && file instanceof File) {
      const owner = getToken();
      const assertSession = () => {
        if (!owner || owner !== getToken() || options.signal?.aborted) throw new DOMException("La sesión cambió durante la carga.", "AbortError");
      };
      assertSession();
      const ticket = await request<{ url: string; ticket: string }>("/files/stage", {
        method: "POST", signal: options.signal,
        body: JSON.stringify({ path: "/api" + endpoint, method: options.method ?? "POST", field,
          name: file.name, size: file.size, mime: file.type }),
      }, owner);
      const address = new URL(ticket.url);
      if (!/^https:\/\/[a-f0-9]{32}(?:\.(?:eu|fedramp))?\.r2\.cloudflarestorage\.com$/i.test(address.origin) ||
          address.username || address.password || address.hash || !address.searchParams.has("X-Amz-Signature") ||
          typeof ticket.ticket !== "string") throw { error: "La transferencia del archivo no es válida." };
      assertSession();
      const put = await fetch(address, { method: "PUT", body: file, signal: options.signal,
        credentials: "omit", redirect: "error", headers: { "Content-Type": "application/octet-stream", "If-None-Match": "*" } });
      if (!put.ok) throw { error: "No se pudo cargar el archivo al repositorio privado.", statusCode: put.status };
      assertSession();
      const fields = Object.fromEntries([...options.body.entries()].filter(([name, value]) => name !== field && typeof value === "string"));
      return request<T>(endpoint, { ...options, body: JSON.stringify({ ...fields, __uamFile: ticket.ticket }) }, owner);
    }
  }

  const res = await sessionFetch(url, {
    ...options,
    headers: buildHeaders(options.headers, options.body instanceof FormData),
  });

  const json = (await res.json().catch(() => ({}))) as BackendEnvelope<T> &
    ApiError & { code?: string };

  if (expectedToken !== undefined && (options.signal?.aborted || expectedToken !== getToken())) {
    throw new DOMException("La sesión cambió durante la consulta.", "AbortError");
  }

  if (!res.ok || json.success === false) {
    handleSessionStatus(res.status, json);
    const apiError: ApiError = {
      error: json?.message ?? json?.error ?? "Error desconocido",
      message: json?.message,
      statusCode: res.status,
      code: typeof json.code === "string" ? json.code : undefined,
    };
    throw apiError;
  }

  return ("data" in json ? json.data : json) as T;
}

export function requestCompanyOperation<T>(id: string, suffix: string, options: RequestInit) {
  return request<T>("/admin/workspace/companies/" + encodeURIComponent(id) + "/operation-status" + suffix,
    { ...options, cache: "no-store" }, getToken());
}

export function requestCompanyIdentity<T>(suffix: string, options: RequestInit) {
  return request<T>("/admin/workspace/companies/identity-changes" + suffix,
    { ...options, cache: "no-store" }, getToken());
}

async function requestEnvelope<T>(
  endpoint: string,
  options: RequestInit = {},
): Promise<BackendEnvelope<T>> {
  const url = `${BASE_URL}${endpoint}`;

  const res = await sessionFetch(url, {
    ...options,
    headers: buildHeaders(options.headers),
  });

  const json = (await res.json().catch(() => ({}))) as BackendEnvelope<T> &
    ApiError & { code?: string };

  if (!res.ok || json.success === false) {
    handleSessionStatus(res.status, json);
    const apiError: ApiError = {
      error: json?.message ?? json?.error ?? "Error desconocido",
      message: json?.message,
      statusCode: res.status,
    };
    throw apiError;
  }

  if ("data" in json && "message" in json) {
    return json as BackendEnvelope<T>;
  }

  return {
    success: true,
    data: json as T,
    message: "",
  };
}

async function requestFormData<T>(
  endpoint: string,
  formData: FormData,
  method: "POST" | "PATCH" = "POST",
): Promise<T> {
  if (process.env.NEXT_PUBLIC_UAM_R2_FILES === "true") return request<T>(endpoint, { method, body: formData }, getToken());
  const url = `${BASE_URL}${endpoint}`;

  const headers: Record<string, string> = {};
  const token = getToken();
  if (token) headers["Authorization"] = `Bearer ${token}`;

  const response = await sessionFetch(url, {
    method,
    headers,
    body: formData,
  });

  const data = (await response.json().catch(() => ({}))) as ApiError &
    Record<string, unknown>;

  if (!response.ok) {
    handleSessionStatus(response.status);
    const apiError: ApiError = {
      error: data?.message ?? data?.error ?? "Error desconocido",
      message: data?.message,
      statusCode: response.status,
    };
    throw apiError;
  }

  return ("data" in data ? data.data : data) as unknown as T;
}

// ─── Módulo: Autenticación (/api/auth) ───────────────────────────────────────

export interface LoginData {
  token: string;
  user: {
    id: string;
    email: string;
    role: Role;
    profilePictureUrl: string | null;
    firstName?: string | null;
    lastName?: string | null;
    sharedReviewAccount?: boolean;
    approvalStatus?: ApprovalStatus;
    verified?: boolean;
    canApply?: boolean;
  };
  mustChangePassword: boolean;
}

export async function loginAdmin(
  credentials: LoginCredentials,
  remember = false,
): Promise<LoginData> {
  const data = await request<LoginData>("/auth/login", {
    method: "POST",
    body: JSON.stringify(credentials),
  });
  if (typeof window !== "undefined") {
    clearAdminSession();
    // Las credenciales se aíslan por pestaña; el refresh permanece en cookie HttpOnly.
    void remember;
    const storage = sessionStorage;
    if (data.token) storage.setItem("uam_admin_token", data.token);
    if (data.user)
      storage.setItem(
        "uam_admin_user",
        JSON.stringify({
          ...data.user,
          mustChangePassword: data.mustChangePassword,
        }),
      );
    window.dispatchEvent(new Event("uam:admin-session-changed"));
  }
  return data;
}

export async function registerStudent(payload: {
  firstName: string;
  lastName: string;
  cif: string;
  gender?: string;
  major: string;
  graduationYear?: number;
  email: string;
  password: string;
  role?: "STUDENT" | "ALUMNI";
}): Promise<AuthResponse> {
  return request<AuthResponse>("/auth/register/student", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function registerCompany(payload: {
  companyName: string;
  contactName: string;
  nif: string;
  sector: string;
  phone: string;
  recruiterAcademicLevel: string;
  recruiterJobTitle: string;
  corporatePhone: string;
  phoneExtension?: string | null;
  consentAccepted: true;
  consentVersion: string;
  location: string;
  officeAddress: string;
  email: string;
}): Promise<{ message: string }> {
  return request<{ message: string }>("/auth/register/company", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function changeInitialPassword(
  payload: ChangePasswordPayload,
): Promise<{ message: string }> {
  if (!isStrongPassword(payload.newPassword))
    throw { error: "Use 8 caracteres, mayúscula, número y símbolo." };
  const result = await request<{ message: string; requiresLogin?: boolean }>(
    "/auth/change-password",
    {
      method: "PATCH",
      body: JSON.stringify(payload),
    },
  );
  clearAdminSession();
  return result;
}

/** Cambia la contraseña de una cuenta administrativa que ya inició sesión. */
export async function changeAdminPassword(
  payload: ChangePasswordPayload,
): Promise<{ requiresLogin: boolean }> {
  if (!payload.currentPassword || !isStrongPassword(payload.newPassword))
    throw {
      error:
        "Usa tu contraseña actual y una nueva con 8 caracteres, mayúscula, número y símbolo.",
    };
  const result = await request<{ requiresLogin: boolean }>(
    "/auth/update-password",
    { method: "PATCH", body: JSON.stringify(payload) },
  );
  logoutAdmin();
  return result;
}

export async function forgotPassword(
  payload: ForgotPasswordPayload,
): Promise<{ message: string }> {
  return request<{ message: string }>("/auth/forgot-password", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function resetPassword(
  payload: ResetPasswordPayload,
): Promise<{ message: string }> {
  if (!payload.email?.trim()) throw { error: "El correo es obligatorio." };
  if (!isStrongPassword(payload.newPassword))
    throw { error: "Use 8 caracteres, mayúscula, número y símbolo." };
  return request<{ message: string }>("/auth/reset-password", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

function clearAdminSession(): void {
  if (typeof window === "undefined") return;
  for (const storage of [localStorage, sessionStorage]) {
    storage.removeItem("uam_admin_token");
    storage.removeItem("uam_admin_user");
  }
  window.dispatchEvent(new Event("uam:admin-session-changed"));
}

export async function logoutAdmin(): Promise<void> {
  if (typeof window === "undefined") return;
  const expected = getToken();
  const pending = expected ? sessionRefreshes.get(expected) : null;
  const renewed = pending ? await pending : null;
  const token = renewed ?? expected;
  if (token && token === getToken()) {
    const response = await fetch("/api/session/logout", { method: "POST", credentials: "same-origin", cache: "no-store", redirect: "error",
      headers: { Authorization: `Bearer ${token}`, "X-UAM-Session": "1" }, signal: AbortSignal.timeout(15000) });
    if (!response.ok && response.status !== 401) throw { error: "No se pudo cerrar la sesión en el servidor. Intenta nuevamente.", statusCode: response.status };
  }
  if (getToken() === token) clearAdminSession();
}

function handleSessionStatus(status: number, body?: { code?: string }): void {
  if (typeof window === "undefined") return;
  if (status === 401) {
    clearAdminSession();
    window.dispatchEvent(new Event("uam:session-expired"));
  } else if (status === 403 && body?.code === "PASSWORD_CHANGE_REQUIRED") {
    window.dispatchEvent(new Event("uam:password-required"));
  }
}

export function getStoredAdminUser(): LoginData["user"] | null {
  if (typeof window === "undefined") return null;
  try {
    const raw =
      sessionStorage.getItem("uam_admin_user") ??
      localStorage.getItem("uam_admin_user");
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export type CurrentUser = LoginData["user"] & { mustChangePassword: boolean };
export async function getCurrentUser(): Promise<CurrentUser> {
  return request<CurrentUser>("/auth/me");
}
export function adminDestination(user: {
  role: Role;
  mustChangePassword?: boolean;
}): "/" | "/dashboard" | "/cambiar-contrasena" {
  if (user.role !== "ADMIN") return "/";
  return user.mustChangePassword ? "/cambiar-contrasena" : "/dashboard";
}
export function isStrongPassword(value: string): boolean {
  return (
    value.length >= 8 &&
    /[A-Z]/.test(value) &&
    /[0-9]/.test(value) &&
    /[^A-Za-z0-9\s]/.test(value)
  );
}
export async function verifyPasswordOtp(payload: {
  email: string;
  otp: string;
}): Promise<{ message: string }> {
  if (!payload.email.trim() || !payload.otp.trim())
    throw { error: "Correo y código son obligatorios." };
  return request("/auth/verify-otp", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

// ─── Módulo: Panel Admin (/api/admin) [🔒 rol ADMIN] ─────────────────────────

export async function getDashboardMetrics(
  period: DashboardPeriod = "month",
): Promise<DashboardStats> {
  const data = await request<DashboardStats>(
    `/admin/dashboard-stats?period=${period}`,
  );
  const metrics = data?.metrics;
  if (
    !metrics ||
    [
      metrics.pendingTasks,
      metrics.activeCompanies,
      metrics.publishedJobs,
      metrics.selectedParticipants,
    ].some((metric) => !metric || !Number.isFinite(metric.value))
  ) {
    throw { error: "El servidor devolvió métricas incompletas." };
  }
  return data;
}

// — P6: Padrón Institucional y Verificación de Participantes ------------------

/** Activa la hoja Padron como fuente Excel versionada, sin importar filas a PostgreSQL. */
export async function importInstitutionalRecordsFile(
  file: Blob,
  sourceBatch: string,
): Promise<ImportInstitutionalRecordsResponse> {
  const body = new FormData();
  body.append("file", file);
  body.append("sourceBatch", sourceBatch);
  return request<ImportInstitutionalRecordsResponse>(
    "/admin/institutional-records/import",
    { method: "POST", body },
  );
}

/**
 * GET /api/admin/institutional-records
 * Obtiene el listado del padrón institucional con filtro de búsqueda opcional.
 */
export async function getInstitutionalRecords(
  search?: string,
  includeAcademic = false,
  scope?: "academic-pilot",
  page = 1,
): Promise<InstitutionalRecordsResponse> {
  const qs = new URLSearchParams();
  if (search?.trim()) qs.set("search", search.trim());
  if (includeAcademic) qs.set("includeAcademic", "true");
  if (scope) qs.set("scope", scope);
  if (page > 1) qs.set("page", String(page));
  const query = qs.toString();
  const data = await request<InstitutionalRecordsResponse>(
    `/admin/institutional-records${query ? `?${query}` : ""}`,
  );
  if (
    !data ||
    !Array.isArray(data.records) ||
    !data.pagination ||
    !("source" in data)
  )
    throw {
      error: "El servidor devolvió una fuente institucional incompleta.",
    };
  return data;
}

/**
 * GET /api/admin/participants
 * Obtiene participantes (STUDENT / ALUMNI) con filtros por rol, estado de aprobación y búsqueda.
 */
export async function getParticipants(params?: {
  role?: string;
  approvalStatus?: string;
  search?: string;
  filter?: string;
}): Promise<ParticipantRecord[]> {
  const qs = new URLSearchParams();
  if (params?.role && params.role !== "ALL") qs.set("role", params.role);
  if (params?.approvalStatus && params.approvalStatus !== "ALL") {
    qs.set("approvalStatus", params.approvalStatus);
  }
  if (params?.search && params.search.trim()) {
    qs.set("search", params.search.trim());
    qs.set("q", params.search.trim());
  }
  if (params?.filter) {
    qs.set("filter", params.filter);
  }

  const query = qs.toString();
  type ParticipantResponse = ParticipantRecord & {
    studentProfile?: Partial<ParticipantRecord> & {
      institutionalRecord?: { active: boolean; academicStatus: string } | null;
    };
  };
  const res = await request<
    ParticipantResponse[] | { participants?: ParticipantResponse[] }
  >(`/admin/participants${query ? `?${query}` : ""}`);
  const participants = Array.isArray(res) ? res : res?.participants;
  if (!Array.isArray(participants))
    throw {
      error: "El servidor devolvió una lista de participantes inválida.",
    };
  return participants.map((item) => {
    const profile = item.studentProfile;
    return {
      ...item,
      cif: profile?.cif ?? item.cif ?? "",
      firstName: profile?.firstName ?? item.firstName ?? "",
      lastName: profile?.lastName ?? item.lastName ?? "",
      major: profile?.major ?? item.major ?? "",
      graduationYear: profile?.graduationYear ?? item.graduationYear,
      institutionalRecordId:
        profile?.institutionalRecordId ?? item.institutionalRecordId,
      institutionalMatch:
        item.institutionalMatch ??
        Boolean(
          profile?.institutionalRecord?.active &&
          profile.institutionalRecord.academicStatus === item.role,
        ),
    };
  });
}

export function deactivateParticipant(userId: string, cif: string) {
  return request<{ userId: string; deactivatedAt: string }>(
    "/admin/participants/" + encodeURIComponent(userId) + "/deactivate",
    { method: "POST", body: JSON.stringify({ cif }) },
  );
}

/**
 * PATCH /api/admin/students/:userId/verify (con fallback POST)
 * Registra la verificación de titularidad estudiantil (EV_ID_01).
 */
export async function verifyStudent(
  userId: string,
  body: {
    institutionalRecordId?: string;
    cif?: string;
    verificationResult: "VERIFIED" | "REJECTED";
    reason?: string;
  },
): Promise<{
  userId: string;
  verifiedAt?: string | null;
  verificationResult: "VERIFIED" | "REJECTED";
  eventType: string;
}> {
  try {
    return await request(`/admin/students/${userId}/verify`, {
      method: "PATCH",
      body: JSON.stringify(body),
    });
  } catch (err: unknown) {
    const apiErr = err as ApiError;
    if (apiErr.statusCode === 404 || apiErr.statusCode === 405) {
      return request(`/admin/students/${userId}/verify`, {
        method: "POST",
        body: JSON.stringify(body),
      });
    }
    throw err;
  }
}

/**
 * PATCH /api/admin/alumni/:userId/decision
 * Aprueba o rechaza individualmente a un egresado (EV_ID_02).
 * Exige `reason` si `status === 'REJECTED'`.
 */
export async function decideAlumni(
  userId: string,
  body: {
    status: "APPROVED" | "REJECTED";
    reason?: string;
    evidenceReference?: string;
  },
): Promise<{
  userId: string;
  approvalStatus: ApprovalStatus;
  eventType?: string;
}> {
  return request(`/admin/alumni/${userId}/decision`, {
    method: "PATCH",
    body: JSON.stringify({
      status: body.status,
      decision: body.status,
      reason: body.reason,
      evidenceReference: body.evidenceReference,
    }),
  });
}

/**
 * POST /api/admin/alumni/batch-approve (con fallback a /approve-batch)
 * Aprueba o rechaza por lote egresados pendientes (EV_ID_02).
 */
export async function approveAlumniBatch(body: {
  userIds: string[];
  status: "APPROVED" | "REJECTED";
  reason?: string;
}): Promise<{ approved: number; processed?: number }> {
  const payload = {
    userIds: body.userIds,
    status: body.status,
    decision: body.status,
    reason: body.reason,
  };
  try {
    return await request("/admin/alumni/batch-approve", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  } catch (err: unknown) {
    const apiErr = err as ApiError;
    if (apiErr.statusCode === 404 || apiErr.statusCode === 405) {
      return request("/admin/alumni/approve-batch", {
        method: "POST",
        body: JSON.stringify(payload),
      });
    }
    throw err;
  }
}

// — P6: Validación de Empresas ------------------------------------------------

export async function getPendingCompanies(): Promise<CompanyProfile[]> {
  return request<CompanyProfile[]>("/admin/companies/pending");
}

export async function getActiveCompanies(): Promise<ActiveCompaniesResponse> {
  return request<ActiveCompaniesResponse>("/admin/companies/active");
}

export async function approveCompany(
  companyProfileId: string,
  adminPassword?: string,
): Promise<CompanyDecisionResponse> {
  const result = await requestEnvelope<{
    companyId: string;
    companyName: string;
    approvalStatus: ApprovalStatus;
    emailSentTo?: string;
    temporaryPassword?: string;
  }>(`/admin/companies/${companyProfileId}/approve`, {
    method: "PATCH",
    body: JSON.stringify({ adminPassword }),
  });

  return {
    ...result.data,
    message: result.message,
  };
}

/**
 * PATCH /api/admin/companies/:companyId/reject
 * Rechaza una empresa exigiendo justificación obligatoria (`reason`, CA-03, EV_CO_01).
 */
export async function rejectCompany(
  companyId: string,
  reason: string,
  adminPassword?: string,
): Promise<CompanyDecisionResponse> {
  const result = await requestEnvelope<{
    companyId: string;
    companyName: string;
    approvalStatus: ApprovalStatus;
  }>(`/admin/companies/${companyId}/reject`, {
    method: "PATCH",
    body: JSON.stringify({ reason, adminPassword }),
  });

  return {
    ...result.data,
    message: result.message,
  };
}

// — P7: Moderación y Versionado de Oportunidades ------------------------------

export async function getPendingJobs(): Promise<Job[]> {
  return request<Job[]>("/admin/jobs/pending");
}

/**
 * PATCH /api/admin/jobs/:jobId/status
 * Actualiza el estado de una oportunidad a OPEN, REJECTED o ARCHIVED.
 * Exige `reason` al rechazar o archivar (EV_JOB_03, EV_JOB_04, EV_JOB_07).
 */
export async function updateJobStatus(
  jobId: string,
  statusOrPayload: "OPEN" | "REJECTED" | "ARCHIVED" | UpdateJobStatusPayload,
  reason?: string,
): Promise<Job> {
  const body: UpdateJobStatusPayload =
    typeof statusOrPayload === "string"
      ? { status: statusOrPayload, reason }
      : {
          status: statusOrPayload.status,
          reason: statusOrPayload.reason ?? reason,
          reviewRequestEventId: statusOrPayload.reviewRequestEventId,
        };

  return request<Job>(`/admin/jobs/${jobId}/status`, {
    method: "PATCH",
    body: JSON.stringify(body),
  });
}

// — P8: Reportes Operativos e Indicadores (Tabla 9) ---------------------------

function buildReportsQuery(params?: ReportsFilterParams): URLSearchParams {
  const qs = new URLSearchParams();
  if (!params) return qs;
  if (params.startDate) {
    qs.set("startDate", params.startDate);
    qs.set("from", params.startDate);
  }
  if (params.endDate) {
    qs.set("endDate", params.endDate);
    qs.set("to", params.endDate);
  }
  if (params.career && params.career !== "all") {
    qs.set("career", params.career);
    qs.set("major", params.career);
  }
  if (params.modality && params.modality !== "all") {
    qs.set("modality", params.modality);
  }
  if (params.opportunityType && params.opportunityType !== "all") {
    qs.set("opportunityType", params.opportunityType);
  }
  const companyProfileId = params.companyProfileId ?? params.companyId;
  if (companyProfileId && companyProfileId !== "all") {
    qs.set("companyProfileId", companyProfileId);
  }
  if (params.status && params.status !== "all") {
    qs.set("status", params.status);
  }
  return qs;
}

/**
 * GET /api/admin/reports
 * Obtiene los 6 grupos de indicadores de P8 (Tabla 9).
 */
export async function getReports(
  params?: ReportsFilterParams,
): Promise<ReportsResponse> {
  const qs = buildReportsQuery(params).toString();
  const raw = await request<unknown>(`/admin/reports${qs ? `?${qs}` : ""}`);
  const invalid = () => ({
    error:
      "El servidor devolvió un reporte incompleto o con formato inválido. Reintente la consulta.",
  });
  const record = (value: unknown): value is Record<string, unknown> =>
    value !== null && typeof value === "object" && !Array.isArray(value);
  const count = (value: unknown) =>
    typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
  const counts = (value: unknown, keys: readonly string[] = []) =>
    record(value) &&
    Object.values(value).every(count) &&
    keys.every((key) => count(value[key]));
  const median = (value: unknown) =>
    value === null ||
    (typeof value === "number" && Number.isFinite(value) && value >= 0);
  if (!record(raw)) throw invalid();
  const g = raw.groups === undefined ? raw : raw.groups;
  if (!record(g)) throw invalid();
  const published = g.publishedOpportunities,
    applications = g.applications,
    companies = g.companyActivity,
    selected = g.selectedParticipants,
    times = g.responseTimes;
  if (
    !record(published) ||
    !count(published.totalDistinctJobs) ||
    !counts(published.byType, ["VACANCY", "INTERNSHIP"]) ||
    !counts(published.byStatus)
  )
    throw invalid();
  if (
    !record(applications) ||
    !count(applications.totalAttempts) ||
    !count(applications.uniqueParticipants) ||
    !counts(applications.byStatus, [
      "PENDING",
      "REVIEWING",
      "ACCEPTED",
      "REJECTED",
      "WITHDRAWN",
    ])
  )
    throw invalid();
  if (
    !Array.isArray(g.opportunitiesByCareer) ||
    !g.opportunitiesByCareer.every(
      (row) =>
        record(row) &&
        typeof row.career === "string" &&
        count(row.opportunitiesCount) &&
        count(row.applicationsCount),
    )
  )
    throw invalid();
  if (
    !record(companies) ||
    ![
      "registered",
      "approved",
      "rejected",
      "pending",
      "withPublishedOpportunities",
    ].every((key) => count(companies[key]))
  )
    throw invalid();
  if (
    !record(selected) ||
    !count(selected.uniqueSelectedUsers) ||
    !count(selected.totalAcceptedApplications) ||
    !counts(selected.byOpportunityType, ["VACANCY", "INTERNSHIP"]) ||
    typeof selected.scopeDisclaimer !== "string"
  )
    throw invalid();
  if (
    !record(times) ||
    !median(times.medianHoursToFirstReview) ||
    !median(times.medianHoursToDecision) ||
    !count(times.sampleSizeReviews) ||
    !count(times.sampleSizeDecisions)
  )
    throw invalid();
  return { ...raw, ...g } as unknown as ReportsResponse;
}

/**
 * GET /api/admin/reports/export?format=xlsx|pdf
 * Descarga el archivo binario de reporte (`reporte-uam-connect.xlsx` o `.pdf`) con la misma consulta y totales.
 */
export async function exportReportFile(
  format: "xlsx" | "pdf",
  params?: ReportsFilterParams,
): Promise<void> {
  return downloadReportExport(format, buildReportsQuery(params), "reporte-uam-connect");
}

export function getInternshipReportsAvailability() {
  return request<{ enabled: boolean }>("/admin/reports/internships/availability")
    .catch((error: ApiError) => {
      if (error.statusCode === 404) return { enabled: false };
      throw error;
    });
}

const personalOriginPath = (userId: string) =>
  `/admin/workspace/participants/${encodeURIComponent(userId)}/personal-information`;

export function getPersonalOriginAvailability(userId: string) {
  return request<{ enabled: boolean }>(`${personalOriginPath(userId)}/availability`, {}, getToken()).catch((error: ApiError) => {
    if (error.statusCode === 404) return { enabled: false };
    throw error;
  });
}

export type PrivateDisclosure = { state: "DECLINED" } | { state: "DECLARED"; value: string };

export function getPersonalOrigin(userId: string, signal: AbortSignal) {
  return request<{
    originCountry: string | null; nationality: string | null; department: string | null; municipality: string | null;
    ethnicity?: PrivateDisclosure | null; disability?: PrivateDisclosure | null;
  }>(
    personalOriginPath(userId), { signal, cache: "no-store" }, getToken(),
  );
}

export function buildInternshipReportQuery(filters: InternshipFilters) {
  const query = new URLSearchParams({ section: "internships" });
  for (const [key, value] of Object.entries(filters)) if (value) query.set(key, value);
  return query;
}

export function getInternshipReport(filters: InternshipFilters) {
  return request<InternshipReport>(`/admin/reports?${buildInternshipReportQuery(filters)}`);
}

export function exportInternshipReport(format: "xlsx" | "pdf", filters: InternshipFilters) {
  return downloadReportExport(format, buildInternshipReportQuery(filters), "reporte-pasantias-uam");
}

async function downloadReportExport(
  format: "xlsx" | "pdf",
  qs: URLSearchParams,
  filename: string,
): Promise<void> {
  qs.set("format", format);

  const url = `${BASE_URL}/admin/reports/export?${qs.toString()}`;
  const token = getToken();

  const response = await sessionFetch(url, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });

  if (!response.ok) {
    handleSessionStatus(response.status);
    const data = (await response.json().catch(() => ({}))) as ApiError;
    throw {
      error:
        data?.message ??
        data?.error ??
        `Error al exportar reporte en formato .${format}`,
      statusCode: response.status,
    } as ApiError;
  }

  const blob = await response.blob();
  if (typeof window !== "undefined") {
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = objectUrl;
    link.download = `${filename}.${format}`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(objectUrl);
  }
}

export async function downloadJobsReport(): Promise<Blob> {
  const url = `${BASE_URL}/admin/reports/jobs`;
  const token = getToken();

  const response = await sessionFetch(url, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });

  if (!response.ok) {
    handleSessionStatus(response.status);
    const data = (await response.json().catch(() => ({}))) as ApiError;
    throw {
      error: data?.error ?? "Error al generar el reporte",
      statusCode: response.status,
    } as ApiError;
  }

  return response.blob();
}

// — Auditoría (Tabla C4) y Configuración (Tabla 8) ----------------------------

/**
 * GET /api/admin/audit (con fallback a /admin/audit-logs)
 * Consulta los 15 eventos auditables institucionales (EV_APP_01..EV_CO_01).
 */
export async function getAuditLogs(params?: {
  search?: string;
  type?: string;
  source?: string;
  from?: string;
  to?: string;
  page?: number;
  limit?: number;
}): Promise<AuditLogsResponse> {
  const qs = new URLSearchParams();
  if (params?.search) qs.set("search", params.search);
  if (params?.type && params.type !== "ALL") qs.set("type", params.type);
  if (params?.source && params.source !== "ALL")
    qs.set("source", params.source);
  if (params?.from) qs.set("from", params.from);
  if (params?.to) qs.set("to", params.to);
  if (params?.page) qs.set("page", String(params.page));
  if (params?.limit) qs.set("limit", String(params.limit));

  const query = qs.toString();
  const pathSuffix = query ? `?${query}` : "";

  try {
    const res = await request<AuditLogsResponse | AuditLogEntry[]>(
      `/admin/audit${pathSuffix}`,
    );
    if (Array.isArray(res)) return { events: res };
    if (!Array.isArray(res?.events))
      throw { error: "El servidor devolvió una auditoría inválida." };
    return { events: res.events, pagination: res.pagination };
  } catch (err: unknown) {
    const apiErr = err as ApiError;
    if (apiErr.statusCode === 404) {
      const res = await request<AuditLogsResponse | AuditLogEntry[]>(
        `/admin/audit-logs${pathSuffix}`,
      );
      if (Array.isArray(res)) return { events: res };
      if (!Array.isArray(res?.events))
        throw { error: "El servidor devolvió una auditoría inválida." };
      return { events: res.events, pagination: res.pagination };
    }
    throw err;
  }
}

/**
 * GET /api/admin/settings
 * Obtiene la configuración operativa del coordinador (Tabla 8).
 */
export async function getSettings(): Promise<SystemSettings> {
  const settings = await request<SystemSettings>("/admin/settings");
  if (
    !settings ||
    !Number.isFinite(settings.staleJobDays) ||
    typeof settings.weeklyDigestEnabled !== "boolean"
  )
    throw { error: "El servidor devolvió una configuración incompleta." };
  return settings;
}

/**
 * PUT /api/admin/settings (con fallback PATCH)
 * Actualiza los parámetros operativos del sistema.
 */
export async function updateSettings(
  settings: Partial<SystemSettings>,
): Promise<SystemSettings> {
  try {
    return await request<SystemSettings>("/admin/settings", {
      method: "PUT",
      body: JSON.stringify(settings),
    });
  } catch (err: unknown) {
    const apiErr = err as ApiError;
    if (apiErr.statusCode === 404 || apiErr.statusCode === 405) {
      return request<SystemSettings>("/admin/settings", {
        method: "PATCH",
        body: JSON.stringify(settings),
      });
    }
    throw err;
  }
}

// ─── Módulo: Participantes (/api/participants) [🔒 STUDENT | ALUMNI] ─────────

export async function getOpenJobs(params?: {
  page?: number;
  limit?: number;
  sector?: string;
  search?: string;
}): Promise<{ jobs: Job[]; total: number; page: number }> {
  const qs = new URLSearchParams(
    Object.entries(params ?? {})
      .filter(([, v]) => v !== undefined)
      .map(([k, v]) => [k, String(v)]),
  ).toString();

  return request(`/participants/jobs${qs ? `?${qs}` : ""}`);
}

export async function getSavedJobs(): Promise<Job[]> {
  return request<Job[]>("/participants/jobs/saved");
}

export async function getJobById(jobId: string): Promise<Job> {
  return request<Job>(`/participants/jobs/${jobId}`);
}

export async function applyToJob(
  jobId: string,
  cvFile: File,
  jobVersionId?: string,
): Promise<Application> {
  const formData = new FormData();
  formData.append("cv", cvFile);
  if (jobVersionId) formData.append("jobVersionId", jobVersionId);
  return requestFormData<Application>(
    `/participants/jobs/${jobId}/apply`,
    formData,
  );
}

export async function toggleSaveJob(
  jobId: string,
): Promise<{ saved: boolean; message: string }> {
  return request(`/participants/jobs/${jobId}/save`, { method: "POST" });
}

export async function getMyApplications(): Promise<Application[]> {
  return request<Application[]>("/participants/applications");
}

// ─── Módulo: Empresas (/api/company) [🔒 rol COMPANY] ────────────────────────

export async function createJob(payload: CreateJobPayload): Promise<Job> {
  return request<Job>("/company/jobs", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function getMyJobs(): Promise<Job[]> {
  return request<Job[]>("/company/jobs");
}

export async function getJobApplications(
  jobId: string,
): Promise<Application[]> {
  return request<Application[]>(`/company/jobs/${jobId}/applications`);
}

export async function updateApplicationStatus(
  applicationId: string,
  status: ApplicationStatus,
): Promise<Application> {
  return request<Application>(`/company/applications/${applicationId}/status`, {
    method: "PATCH",
    body: JSON.stringify({ status }),
  });
}

// ─── Módulo: Notificaciones (/api/notifications) [🔒 cualquier rol] ──────────

export async function getMyNotifications(): Promise<NotificationsResponse> {
  return request<NotificationsResponse>("/notifications");
}

export async function markAllNotificationsRead(): Promise<{ message: string }> {
  return request<{ message: string }>("/notifications/read-all", {
    method: "PATCH",
  });
}

export async function markNotificationRead(
  notificationId: string,
): Promise<Notification> {
  return request<Notification>(`/notifications/${notificationId}/read`, {
    method: "PATCH",
  });
}
