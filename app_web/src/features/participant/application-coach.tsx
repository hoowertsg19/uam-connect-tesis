"use client";

import { useId } from "react";
import { Button } from "@/components/ui/button";
import { useApiRequest } from "@/hooks/use-api-request";
import { apiClient, ApiError } from "@/lib/api";

interface CoachResult {
  jobId: string;
  jobVersionId?: string | null;
  source: "fallback" | "ai";
  summary: string;
  disclaimer: string;
  rows: Array<{
    requirement: string;
    status: "DISPONIBLE" | "AUSENCIA_O_DUDA";
    evidence: string;
    preparationAction: string;
  }>;
}

export function ApplicationCoach({ jobId, versionId }: { jobId: string; versionId: string | null }) {
  const heading = useId();
  const result = useApiRequest<CoachResult>();

  async function load(signal: AbortSignal) {
    const path = `/participants/jobs/${encodeURIComponent(jobId)}/application-coach`;
    const coach = await apiClient.get<CoachResult>(path, { auth: "required", signal });
    if (coach.jobId !== jobId || (coach.jobVersionId ?? null) !== versionId) {
      throw new ApiError({ kind: "http", status: 409, message: "La vacante cambió. Actualiza el detalle antes de volver a consultar la orientación." });
    }
    return coach;
  }

  return <section className="grid gap-3 border-t border-border pt-4 text-sm" aria-labelledby={heading} aria-busy={result.loading}>
    <h2 id={heading} className="text-lg font-semibold">Matriz de requisitos y evidencia</h2>
    <p className="text-uam-muted">Consulta una orientación privada sobre los requisitos y la información de tu perfil.</p>
    <Button type="button" variant="secondary" size="sm" className="justify-self-start sm:whitespace-normal"
      loading={result.loading} onClick={() => void result.execute(load)}>
      {result.data ? "Actualizar orientación" : "Consultar orientación"}
    </Button>
    {result.loading && <p role="status">Consultando orientación…</p>}
    {result.error && <p role="alert" className="text-destructive">{result.error.message}</p>}
    {result.data && !result.loading && !result.error && <div className="grid gap-3 wrap-anywhere">
      <p role="status" className="text-uam-muted">{result.data.source === "ai" ? "Orientación IA" : "Guía de preparación"}</p>
      {result.data.summary && <p>{result.data.summary}</p>}
      {result.data.rows.length > 0 ? <ul className="grid gap-3">
        {result.data.rows.map((row, index) => <li key={row.requirement + ":" + index} className="grid min-w-0 gap-1 rounded-lg bg-uam-canvas p-3">
          <h3 className="font-semibold">{row.requirement}</h3>
          <p className="font-medium text-primary">{row.status === "DISPONIBLE" ? "Evidencia disponible" : "Por completar"}</p>
          {row.evidence && <p>{row.evidence}</p>}
          {row.preparationAction && <p className="text-uam-muted">{row.preparationAction}</p>}
        </li>)}
      </ul> : <p>No hay requisitos para mostrar en esta consulta.</p>}
      <p className="text-uam-muted">{result.data.disclaimer}</p>
    </div>}
  </section>;
}
