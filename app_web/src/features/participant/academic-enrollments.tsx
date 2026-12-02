"use client";

import { useEffect, useId, useState } from "react";
import { ChevronDown, GraduationCap } from "lucide-react";
import { ParticipantContentLoading } from "@/components/layout/participant-workspace";
import { apiClient, ApiError } from "@/lib/api";
import { useAcademicSelection } from "./academic-selection";
import { Resource } from "./dashboard-panels";
import { useDashboardResource } from "./use-dashboard-resource";
import { AcademicGradeConsents, type VerifiedGrade } from "./academic-grade-consents";

const academicStatuses = {
  ACTIVE: "Estudiante activo",
  ALUMNI: "Egresado",
  GRADUATED: "Graduado",
  INACTIVE: "Inactivo",
} as const;
const resultStatuses = ["VERIFIED", "PENDING_RECONCILIATION", "EMPTY"] as const;

interface AcademicEnrollment {
  id: string;
  programCode: string;
  programName: string;
  academicStatus: keyof typeof academicStatuses;
  verification: { rosterVersionId: string; rosterActivatedAt: string };
  verifiedGrade?: VerifiedGrade | null;
}

interface AcademicProfile {
  status: typeof resultStatuses[number];
  enrollments: AcademicEnrollment[];
  academicGradesEnabled?: boolean;
}

function isEnrollment(value: unknown): value is AcademicEnrollment {
  if (!value || typeof value !== "object") return false;
  const row = value as Partial<AcademicEnrollment>;
  return typeof row.id === "string" && row.id.length > 0 &&
    typeof row.programCode === "string" && typeof row.programName === "string" &&
    typeof row.academicStatus === "string" && Object.hasOwn(academicStatuses, row.academicStatus) &&
    typeof row.verification?.rosterVersionId === "string" &&
    typeof row.verification?.rosterActivatedAt === "string" &&
    !Number.isNaN(Date.parse(row.verification.rosterActivatedAt));
}

export async function loadAcademicEnrollments(signal: AbortSignal): Promise<AcademicProfile | "DISABLED"> {
  try {
    const result = await apiClient.get<Partial<AcademicProfile> | null>(
      "/profile/student/academic-enrollments", { auth: "required", signal },
    );
    if (!result?.status || !resultStatuses.includes(result.status) ||
        !Array.isArray(result.enrollments) || !result.enrollments.every(isEnrollment) ||
        new Set(result.enrollments.map(({ id }) => id)).size !== result.enrollments.length ||
        (result.status === "VERIFIED") !== (result.enrollments.length > 0)) {
      throw new ApiError({ kind: "invalid_response", message: "No se pudo interpretar la formación académica." });
    }
    return { status: result.status, enrollments: result.enrollments, academicGradesEnabled: result.academicGradesEnabled === true };
  } catch (error) {
    if (error instanceof ApiError && error.code === "ACADEMIC_ENROLLMENTS_DISABLED") return "DISABLED";
    throw error;
  }
}

const verificationDate = new Intl.DateTimeFormat("es-NI", { dateStyle: "medium", timeZone: "America/Managua" });

export function AcademicEnrollments() {
  const resource = useDashboardResource(loadAcademicEnrollments);
  const heading = useId();
  return <section aria-labelledby={heading} className="grid min-w-0 gap-2">
    <h2 id={heading} className="campus-section-title campus-label-icon"><GraduationCap aria-hidden="true" /> Formación académica</h2>
    <Resource {...resource} title="la formación académica" pending={<ParticipantContentLoading title="Cargando la formación académica" />}>
      {(result) => <AcademicOptions result={result === "DISABLED" ? null : result} />}
    </Resource>
  </section>;
}

function AcademicOptions({ result }: { result: AcademicProfile | null }) {
  const { enrollmentId, select } = useAcademicSelection();
  const groupName = useId();
  const [allOpen, setAllOpen] = useState(false);
  const selected = result?.enrollments.find(({ id }) => id === enrollmentId);
  useEffect(() => {
    if (enrollmentId && !selected) select(null);
  }, [enrollmentId, select, selected]);

  const permissions = result?.academicGradesEnabled && <details className="campus-disclosure" onToggle={(event) => setAllOpen(event.currentTarget.open)}>
    <summary className="campus-disclosure-heading text-sm"><span>Autorizaciones vigentes</span><ChevronDown aria-hidden="true" /></summary>
    {allOpen && <AcademicGradeConsents enrollmentId="all" />}
  </details>;
  if (!result) return <p className="text-sm text-uam-muted">La consulta académica está desactivada.</p>;
  if (result.status === "PENDING_RECONCILIATION") {
    return <><p role="status" className="text-sm text-uam-muted">Tu formación está pendiente de conciliación con el padrón institucional.</p>{permissions}</>;
  }
  if (result.status === "EMPTY") {
    return <><p role="status" className="text-sm text-uam-muted">Aún no tienes carreras verificadas en el padrón vigente.</p>{permissions}</>;
  }
  return <div className="grid min-w-0 gap-3">
  <fieldset className="grid min-w-0 gap-2 text-sm">
    <legend className="mb-2 font-medium">Carrera para esta sesión</legend>
    {result.enrollments.map((item) => <label key={item.id}
      className="campus-academic-choice flex min-w-0 items-start gap-3 rounded-lg border border-border p-3">
      <input type="radio" className="mt-1 shrink-0 accent-primary" name={groupName}
        value={item.id} checked={selected?.id === item.id} onChange={() => select(item.id)} />
      <span className="grid min-w-0 gap-1 wrap-anywhere">
        <span className="font-medium">{item.programName}</span>
        <span className="text-uam-muted">{item.programCode} · {academicStatuses[item.academicStatus]}</span>
        <span className="text-xs text-uam-muted">Padrón verificado · {verificationDate.format(new Date(item.verification.rosterActivatedAt))}</span>
        {result.academicGradesEnabled && <span className="text-sm text-uam-muted">
          {item.verifiedGrade
            ? `Promedio verificado ${item.verifiedGrade.value} · ${item.verifiedGrade.scaleCode} · ${item.verifiedGrade.academicPeriod}`
            : "Promedio verificado no disponible"}
        </span>}
      </span>
    </label>)}
  </fieldset>
  {permissions}
  {result.academicGradesEnabled && selected && !allOpen && <AcademicGradeConsents key={selected.id} enrollmentId={selected.id} />}
  </div>;
}
