"use client";

import { Button } from "@/components/ui/button";
import { useApiRequest } from "@/hooks/use-api-request";
import { apiClient } from "@/lib/api";
import { useOptionalSession } from "../auth/context/session-provider";
import { HoursList, type Hours } from "../participant/weekly-schedule";

export function DeclaredAvailability({ applicationId }: { applicationId: string }) {
  const session = useOptionalSession();
  return <AvailabilitySummary key={`${session?.user?.id}:${session?.sessionEpoch}:${applicationId}`} applicationId={applicationId} />;
}

function AvailabilitySummary({ applicationId }: { applicationId: string }) {
  const request = useApiRequest<{ availability: Hours[] | null }>();
  return <section className="grid gap-2" aria-label="Disponibilidad laboral compartida">
    <h3 className="font-semibold">Disponibilidad laboral compartida</h3>
    <Button variant="outline" size="sm" className="justify-self-start" loading={request.loading} onClick={() => void request.execute(
      (signal) => apiClient.get(`/company/applications/${encodeURIComponent(applicationId)}/availability`, { auth: "required", signal }),
    )}>{request.data ? "Actualizar disponibilidad" : "Consultar disponibilidad"}</Button>
    {request.error && <p role="alert" className="text-sm text-destructive">{request.error.message}</p>}
    {request.data && !request.error && !request.loading && (request.data.availability
      ? request.data.availability.length
        ? <><span className="text-xs text-uam-muted">Hora local de Managua</span><HoursList hours={request.data.availability} /></>
        : <p role="status" className="text-sm text-uam-muted">La persona declaró que no tiene intervalos disponibles.</p>
      : <p role="status" className="text-sm text-uam-muted">No hay disponibilidad compartida.</p>)}
  </section>;
}
