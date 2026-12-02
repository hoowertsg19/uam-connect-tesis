"use client";

import { useCallback, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { useApiRequest } from "@/hooks/use-api-request";
import { apiClient } from "@/lib/api";
import { internshipLabels, type InternshipCase, type InternshipEnrollment } from "./internship-types";
import { useDashboardResource } from "./use-dashboard-resource";

export function InternshipEnrollmentField({ enrollments }: { enrollments: InternshipEnrollment[] }) {
  const available = enrollments.filter((row) => !row.completed);
  const [only] = available;
  if (available.length === 1 && only) {
    return <p className="text-sm">
      Matrícula · {only.programName}
      <input name="internshipEnrollmentId" type="hidden" value={only.id} />
    </p>;
  }
  return <label className="grid gap-1 text-sm font-medium">
    Matrícula académica
    <select className="w-full rounded-md border bg-background p-2" name="internshipEnrollmentId" defaultValue="" required>
      <option value="" disabled>Selecciona una matrícula</option>
      {enrollments.map((row) => <option key={row.id} value={row.id} disabled={row.completed}>
        {row.programName}{row.completed ? " · Pasantía curricular completada" : ""}
      </option>)}
    </select>
  </label>;
}

export function InternshipProgress({ current }: { current: InternshipCase }) {
  const commitment = current.commitment;
  const status = commitment?.status;
  return <div className="grid gap-1 text-sm">
    {status && <p><strong>Estado de pasantía</strong> · {internshipLabels[status]}</p>}
    {commitment?.kind && <p>{commitment.kind === "CURRICULAR" ? "Pasantía curricular" : "Pasantía no curricular"}</p>}
    {commitment?.cancelRequested && (status === "ACTIVE" || status === "ACCEPTED_PENDING_START") &&
      <p role="status">Cancelación pendiente de resolución administrativa. La reserva sigue vigente.</p>}
    {current.historical && <p>La pasantía histórica requiere conciliación administrativa.</p>}
    {commitment?.reconciled && <p>Conciliada sin compromiso vigente.</p>}
    {current.message && <p role="status">{current.message}</p>}
  </div>;
}

export function ParticipantInternship({ applicationId }: { applicationId: string }) {
  const path = `/participants/applications/${encodeURIComponent(applicationId)}`;
  const load = useCallback((signal: AbortSignal) => apiClient.get<InternshipCase>(
    `${path}/internship`, { auth: "required", signal },
  ), [path]);
  const state = useDashboardResource(load);
  const save = useApiRequest<unknown>();
  async function choose(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const internshipEnrollmentId = new FormData(event.currentTarget).get("internshipEnrollmentId");
    if (!internshipEnrollmentId) return;
    const result = await save.execute((signal) => apiClient.put(
      `${path}/internship-enrollment`, { internshipEnrollmentId }, { auth: "required", signal },
    ));
    if (result) void state.reload();
  }
  return <section className="campus-internship grid gap-2">
    <h3 className="font-semibold">Seguimiento de pasantía</h3>
    {state.loading && <p role="status">Consultando pasantía…</p>}
    {state.error && <div><p role="alert">{state.error.message}</p><Button size="sm" variant="secondary" onClick={() => void state.reload()}>Reintentar</Button></div>}
    {state.data && <InternshipProgress current={state.data} />}
    {state.data?.selectionRequired && (state.data.enrollments?.some((row) => !row.completed)
      ? <form className="grid gap-2" onSubmit={(event) => void choose(event)}>
        <InternshipEnrollmentField enrollments={state.data.enrollments} />
        <Button className="justify-self-start" size="sm" type="submit" loading={save.loading}>Guardar matrícula</Button>
      </form>
      : <p>Necesitas una matrícula verificada y elegible para esta pasantía.</p>)}
    {save.error && <p role="alert">{save.error.message}</p>}
  </section>;
}
