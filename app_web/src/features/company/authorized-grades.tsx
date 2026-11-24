"use client";

import { Button } from "@/components/ui/button";
import { useApiRequest } from "@/hooks/use-api-request";
import { apiClient } from "@/lib/api";
import type { VerifiedGrade } from "../participant/academic-grade-consents";

interface CompanyGrade extends VerifiedGrade {
  applicationId: string;
  programName: string;
}

export function AuthorizedGrades({ jobId, candidates }: { jobId: string; candidates: { id: string; name: string }[] }) {
  const request = useApiRequest<{ rows: CompanyGrade[] }>();
  const compare = candidates.length > 1;
  function consult() {
    request.reset();
    void request.execute((signal) => apiClient.post(
      `/company/jobs/${encodeURIComponent(jobId)}/academic-grades/query`,
      { applicationIds: candidates.map(({ id }) => id) }, { auth: "required", signal },
    ));
  }
  return <section className="company-panel grid min-w-0 gap-2">
    <h2 className="font-semibold">Rendimiento académico</h2>
    <Button type="button" variant="outline" size="sm" className="justify-self-start whitespace-normal"
      disabled={request.loading} onClick={consult}>
      {request.data ? "Actualizar promedios autorizados" : "Consultar promedios autorizados"}
    </Button>
    {request.error && <p role="alert" className="text-sm text-destructive">{request.error.message}</p>}
    {request.loading && <p role="status" className="text-sm text-uam-muted">Consultando…</p>}
    {request.data && (request.data.rows.length === 0
      ? <p role="status" className="text-sm text-uam-muted">No hay promedios disponibles para esta consulta.</p>
      : <ul className="grid gap-1 text-sm wrap-anywhere">
        {request.data.rows.map((row) => <li key={JSON.stringify(row)}>
          {compare && `${candidates.find(({ id }) => id === row.applicationId)?.name ?? "Participante"} · `}
          {row.programName} · {row.value} · {row.scaleCode} · {row.academicPeriod}
        </li>)}
      </ul>)}
  </section>;
}
