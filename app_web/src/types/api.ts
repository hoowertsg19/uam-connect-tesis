/**
 * Contratos de tipos espejo de `backend_api/prisma/schema.prisma` y rutas públicas/autenticadas.
 * No duplica Prisma ni lógica de negocio; únicamente tipa el transporte HTTP.
 */

export type Role = "ADMIN" | "STUDENT" | "ALUMNI" | "COMPANY";
export type ApprovalStatus = "PENDING" | "APPROVED" | "REJECTED";
export type AcademicStatus = "STUDENT" | "ALUMNI";
export type JobStatus =
  | "DRAFT"
  | "PENDING_APPROVAL"
  | "OPEN"
  | "PAUSED"
  | "CLOSED"
  | "ARCHIVED"
  | "REJECTED";
export type JobModality = "ON_SITE" | "HYBRID" | "REMOTE";
export type OpportunityType = "VACANCY" | "INTERNSHIP";
export type ApplicationStatus =
  | "PENDING"
  | "REVIEWING"
  | "ACCEPTED"
  | "REJECTED"
  | "WITHDRAWN";

/** Envelope estándar devuelto por `backend_api`. */
export interface ApiEnvelope<T> {
  success: boolean;
  data: T;
  message: string;
  code?: string;
}

export interface ApiHealthPayload {
  status: string;
  service: string;
  timestamp: string;
}

export interface AuthenticatedUserSummary {
  id: string;
  email: string;
  role: Role;
  mustChangePassword?: boolean;
  profilePictureUrl: string | null;
  approvalStatus?: ApprovalStatus;
  verified?: boolean;
  emailVerified?: boolean;
  canApply?: boolean;
  firstName?: string | null;
  lastName?: string | null;
  sharedReviewAccount?: boolean;
  authVersion?: number;
  requiresEmailVerification?: boolean;
  requiresRegistrationReview?: boolean;
  verificationRequestId?: string | null;
}

export interface AuthSessionPayload {
  token: string;
  user: AuthenticatedUserSummary;
}

export type LoginPayload = { password: string } & (
  | { email: string; cif?: never }
  | { cif: string; email?: never }
);

/** Carga devuelta por `POST /api/auth/login` en `backend_api`. */
export interface LoginResponseData {
  token: string;
  requiresEmailVerification: boolean;
  verificationRequestId: string | null;
  requiresRegistrationReview: boolean;
  mustChangePassword: boolean;
  user: {
    id: string;
    email: string;
    role: Role;
    approvalStatus: ApprovalStatus;
    verified: boolean;
    emailVerified: boolean;
    canApply: boolean;
    profilePictureUrl: string | null;
    firstName: string | null;
    lastName: string | null;
    sharedReviewAccount?: boolean;
  };
}

/** Carga devuelta por `GET /api/auth/me` en `backend_api`. */
export interface AuthMeData {
  id: string;
  email: string;
  role: Role;
  mustChangePassword: boolean;
  approvalStatus: ApprovalStatus;
  verified: boolean;
  emailVerified: boolean;
  canApply: boolean;
  authVersion: number;
  firstName: string | null;
  lastName: string | null;
  sharedReviewAccount?: boolean;
  requiresEmailVerification: boolean;
  requiresRegistrationReview: boolean;
  verificationRequestId: string | null;
}

/** Estado unificado en memoria de la sesión autenticada de la pestaña activa. */
export interface AuthenticatedSessionUser {
  id: string;
  email: string;
  role: Role;
  approvalStatus: ApprovalStatus;
  verified: boolean;
  emailVerified: boolean;
  canApply: boolean;
  mustChangePassword: boolean;
  requiresEmailVerification: boolean;
  requiresRegistrationReview: boolean;
  verificationRequestId: string | null;
  firstName: string | null;
  lastName: string | null;
  sharedReviewAccount?: boolean;
  profilePictureUrl: string | null;
  authVersion?: number;
}

export type AuthPortalTrack = "participant" | "company";

export type SessionStatus = "restoring" | "unauthenticated" | "authenticated";

export type SessionTerminationReason =
  | "logged_out"
  | "expired"
  | "revoked"
  | "disabled"
  | "password_change_required"
  | "email_verification_required"
  | "registration_review_required"
  | "storage_unavailable";

/** Resumen real obtenido de `GET /api/profile/student`. */
export interface StudentProfileSummary {
  id: string;
  userId: string;
  cif: string;
  role: Role | null;
  approvalStatus: ApprovalStatus | null;
  firstName: string;
  lastName: string;
  major: string;
  graduationYear: number | null;
  preferredCity: string | null;
  availability: string | null;
  email: string;
  profilePictureUrl: string | null;
  memberSince: string | null;
}

/** Resumen real obtenido de `GET /api/company/profile`. */
export interface CompanyProfileSummary {
  id: string;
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
  officeAddress: string | null;
  description: string | null;
  website: string | null;
  revision: number;
  approvalStatus: ApprovalStatus;
  profilePictureUrl: string | null;
  email: string;
  memberSince: string | null;
}

/** Resumen real obtenido de `GET /api/company/dashboard`. */
export interface CompanyDashboardSummary {
  companyName: string;
  logoUrl: string | null;
  stats: {
    activeJobs: number;
    draftJobs: number;
    pausedJobs: number;
    newCandidates: number;
    reviewing: number;
  };
  candidatesPagination: {
    page: number;
    total: number;
    totalPages: number;
    limit: number;
  };
}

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
