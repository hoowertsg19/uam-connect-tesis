"use client";

import { useCallback } from "react";
import { Button } from "@/components/ui/button";
import { useApiRequest } from "@/hooks/use-api-request";
import { apiClient } from "@/lib/api";
import { Resource } from "./dashboard-panels";
import { useDashboardResource } from "./use-dashboard-resource";

export interface VerifiedGrade {
  value: string;
  scaleCode: string;
  academicPeriod: string;
}

type Consent = {
  applicationId: string;
  enrollmentId: string;
  programCode?: string;
  jobTitle: string;
  companyName: string;
  canGrant: boolean;
  status: "NOT_GRANTED" | "REVOKED" | "GRANTED";
};

const statusLabels = { NOT_GRANTED: "Sin autorización", GRANTED: "Autorizado", REVOKED: "Revocado" } as const;

export function AcademicGradeConsents({ enrollmentId }: { enrollmentId: string }) {
  const path = `/profile/student/academic-enrollments/${encodeURIComponent(enrollmentId)}/grade-consents`;
  const load = useCallback((signal: AbortSignal) =>
    apiClient.get<{ applications: Consent[] }>(path, { auth: "required", signal }), [path]);
  const resource = useDashboardResource(load);
  const action = useApiRequest<Pick<Consent, "status">>();
  async function change(app: Consent, granted: boolean) {
    const endpoint = `/profile/student/academic-enrollments/${encodeURIComponent(app.enrollmentId)}/grade-consents`;
    const result = await action.execute((signal) => apiClient.put<Pick<Consent, "status">>(
      `${endpoint}/${encodeURIComponent(app.applicationId)}`, { granted }, { auth: "required", signal },
    ));
    if (result) await resource.reload();
  }

  return <div className="grid gap-2">
    {enrollmentId !== "all" && <>
      <h3 className="font-semibold">Autorizaciones del promedio</h3>
      <p className="text-sm text-uam-muted">Puedes autorizar a una empresa a consultar tu promedio verificado vigente para una postulación específica.</p>
    </>}
    {action.error && <p role="alert" className="text-sm text-destructive">{action.error.message}</p>}
    <Resource {...resource} title="las autorizaciones">
      {({ applications }) => applications.length ? <ul className="grid gap-2">
        {applications.map((app) => <li key={`${app.applicationId}:${app.enrollmentId}`} className="grid min-w-0 gap-2 rounded-lg border border-border p-3 text-sm">
          <p className="font-medium wrap-anywhere">{app.companyName} · {app.jobTitle}</p>
          {app.programCode && <p className="text-uam-muted">Código de carrera {app.programCode}</p>}
          <p role="status" className="text-uam-muted">{statusLabels[app.status]}</p>
          {(app.canGrant || app.status === "GRANTED") && <Button type="button" variant="secondary" size="sm"
            className="justify-self-start" disabled={action.loading || resource.loading}
            onClick={() => void change(app, app.status !== "GRANTED")}>
            {app.status === "GRANTED" ? "Revocar autorización" : "Autorizar consulta"}
          </Button>}
        </li>)}
      </ul> : <p className="text-sm text-uam-muted">No hay postulaciones disponibles para esta autorización.</p>}
    </Resource>
  </div>;
}
