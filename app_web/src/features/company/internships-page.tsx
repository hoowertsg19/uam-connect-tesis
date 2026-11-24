"use client";

import { useCallback, useState, type FormEvent } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { CompanyLayout } from "@/components/layout/company-layout";
import { EmptyState } from "@/components/shared/empty-state";
import { ErrorState } from "@/components/shared/error-state";
import { LoadingState } from "@/components/shared/loading-state";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useSession } from "@/features/auth/context/session-provider";
import { internshipLabels, type InternshipCommitment } from "@/features/participant/internship-types";
import { useDashboardResource } from "@/features/participant/use-dashboard-resource";
import { useApiRequest } from "@/hooks/use-api-request";
import { apiClient } from "@/lib/api";
import { useCompanySessionGuard } from "./session-guard";

type ResultInput = { status: "HIRED"; hiredOn: string; position?: string } | { status: "NOT_HIRED" };
type Result = {
  status: ResultInput["status"]; hiredOn: string | null; position: string | null; decidedAt: string; revision: number;
};
type Intern = {
  applicationId: string;
  jobId: string;
  appliedAt: string;
  participant: string;
  title: string;
  historical: boolean;
  kind: InternshipCommitment["kind"];
  enrollment: { code: string; name: string | null } | null;
  commitment: (InternshipCommitment & { reservedAt: string | null; startedAt: string | null; endedAt: string | null }) | null;
  outcome: Result | null;
  history?: { result: Result; previous: Result | null; reason: string | null; actorRole: string }[];
};
type InternList = { page: number; hasNext: boolean; rows: Intern[] };

const path = "/company-internships";
const endpoint = "/company/internships";
const filters = { "": "Todos", ...internshipLabels, HISTORICAL: "Pendiente de conciliación" };
const resultLabel = (status?: Result["status"]) => status === "HIRED" ? "Contratado" : status === "NOT_HIRED" ? "No contratado" : "Resultado laboral pendiente";
const caseLabel = (row: Intern) => row.commitment?.status ? internshipLabels[row.commitment.status] : "Pendiente de conciliación";
const field = "w-full min-w-0 rounded-md border border-input bg-background px-3 py-2 text-sm";
const dates = new Intl.DateTimeFormat("es-NI", { dateStyle: "medium", timeZone: "America/Managua" });
const day = (value: string | null) => value ? dates.format(new Date(value)) : "—";

export function CompanyInternshipsPage() {
  const search = useSearchParams();
  const applicationId = search.get("application");
  const { user, sessionEpoch } = useSession();
  return <CompanyLayout activeItem="dashboard" section="Mis pasantes">
    <div className="company-workspace" key={`${user?.id}:${sessionEpoch}:${applicationId ?? ""}`}>
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-bold text-primary">Mis pasantes</h1>
        <Button asChild variant="outline" size="sm"><Link href={applicationId ? path : "/company-dashboard"}>
          {applicationId ? "Volver a mis pasantes" : "Volver al panel"}
        </Link></Button>
      </header>
      {applicationId ? <Detail applicationId={applicationId} /> : <List />}
    </div>
  </CompanyLayout>;
}

function usePrivateResource<T>(url: string) {
  const guard = useCompanySessionGuard();
  const load = useCallback(async (signal: AbortSignal) => {
    const snapshot = guard.capture();
    guard.assertActive(snapshot, signal);
    const value = await apiClient.get<T>(url, { auth: "required", signal });
    guard.assertActive(snapshot, signal);
    return value;
  }, [guard, url]);
  return useDashboardResource(load);
}

function List() {
  const [filter, setFilter] = useState("");
  const [page, setPage] = useState(1);
  const search = new URLSearchParams({ page: String(page), ...(filter ? { status: filter } : {}) });
  const state = usePrivateResource<InternList>(`${endpoint}?${search}`);
  return <section className="company-panel grid gap-4">
    <label className="grid max-w-sm gap-1 text-sm font-semibold">Estado del compromiso
      <select className={field} value={filter} onChange={(event) => { setFilter(event.target.value); setPage(1); }}>
        {Object.entries(filters).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select>
    </label>
    {state.loading ? <LoadingState title="Consultando pasantes…" />
      : state.error ? <ErrorState title="No pudimos consultar tus pasantes" description={state.error.message} onRetry={() => void state.reload()} />
      : state.data && <>
        {state.data.rows.length ? <ul className="grid gap-3 sm:grid-cols-2">
          {state.data.rows.map((row) => <li key={row.applicationId} className="grid min-w-0 gap-1 rounded-xl border p-4 wrap-anywhere">
            <Link className="font-semibold text-primary underline underline-offset-4"
              href={`${path}?application=${encodeURIComponent(row.applicationId)}`}>{row.participant || row.title}</Link>
            <p className="text-sm text-uam-muted">{row.title}</p>
            <p className="text-sm">{caseLabel(row)}</p>
            {row.commitment?.status === "COMPLETED" && <p className="text-sm">{resultLabel(row.outcome?.status)}</p>}
          </li>)}
        </ul> : <EmptyState title="No hay pasantes en esta vista" description="Puedes cambiar el filtro para consultar otros compromisos." />}
        {(page > 1 || state.data.hasNext) && <nav aria-label="Páginas de pasantes" className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" disabled={page === 1} onClick={() => setPage(page - 1)}>Anterior</Button>
          <span>Página {page}</span>
          <Button variant="outline" size="sm" disabled={!state.data.hasNext} onClick={() => setPage(page + 1)}>Siguiente</Button>
        </nav>}
      </>}
  </section>;
}

function Detail({ applicationId }: { applicationId: string }) {
  const guard = useCompanySessionGuard();
  const url = `${endpoint}/${encodeURIComponent(applicationId)}`;
  const state = usePrivateResource<Intern>(url);
  const [confirmed, setConfirmed] = useState<Result | null>(null);
  if (state.error && !state.data) return <ErrorState title="No pudimos abrir el expediente" description={state.error.message}
    onRetry={() => void state.reload()} />;
  const row = state.data;
  if (!row) return <LoadingState title="Consultando pasantía…" />;
  async function save(input: ResultInput, signal: AbortSignal) {
    const snapshot = guard.capture();
    guard.assertActive(snapshot, signal);
    const saved = await apiClient.put<{ outcome: Result }>(`${url}/employment`, input, { auth: "required", signal });
    guard.assertActive(snapshot, signal);
    setConfirmed(saved.outcome);
    void state.reload();
  }

  const placement = row.commitment;
  const outcome = row.outcome ?? confirmed;
  return <article className="company-panel grid min-w-0 gap-4 wrap-anywhere">
    <header className="grid gap-1">
      <h2 className="text-xl font-bold">{row.participant || "Participante"}</h2>
      <p>{row.title}</p>
    </header>
    <dl className="grid gap-3 sm:grid-cols-2">
      <div><dt className="text-sm text-uam-muted">Estado</dt><dd>{caseLabel(row)}</dd></div>
      <div><dt className="text-sm text-uam-muted">Matrícula</dt><dd>{row.enrollment?.name ?? row.enrollment?.code ?? "Pendiente de verificación"}</dd></div>
      <div><dt className="text-sm text-uam-muted">Tipo de pasantía</dt><dd>{row.kind ? row.kind === "CURRICULAR" ? "Curricular" : "No curricular" : "Pendiente de clasificación"}</dd></div>
      <div><dt className="text-sm text-uam-muted">Aceptación</dt><dd>{day(placement?.reservedAt ?? null)}</dd></div>
      <div><dt className="text-sm text-uam-muted">Inicio</dt><dd>{day(placement?.startedAt ?? null)}</dd></div>
      <div><dt className="text-sm text-uam-muted">{placement?.status === "CANCELLED" ? "Cancelación" : "Finalización"}</dt><dd>{day(placement?.endedAt ?? null)}</dd></div>
    </dl>
    <Button asChild variant="outline" className="justify-self-start">
      <Link href={`/company-vacancies/${encodeURIComponent(row.jobId)}/applicants/${encodeURIComponent(row.applicationId)}`}>Ver candidatura</Link>
    </Button>
    {placement?.status === "COMPLETED" && <section className="grid gap-3 border-t pt-4" aria-label="Resultado laboral">
      <h3 className="font-semibold">{resultLabel(outcome?.status)}</h3>
      {confirmed && <p role="status">Resultado laboral registrado.</p>}
      {outcome && <p className="text-sm">{[outcome.hiredOn, outcome.position, `Decisión del ${day(outcome.decidedAt)}`].filter(Boolean).join(" · ")}</p>}
      {state.error && <p role="alert">{state.error.message}</p>}
      {!outcome && <EmploymentResultForm save={save} reload={() => void state.reload()} />}
      {Boolean(row.history?.length) && <details>
        <summary className="cursor-pointer font-semibold">Historial del resultado</summary>
        <ol className="mt-2 grid gap-2 text-sm">
          {row.history?.map(({ result, previous, reason, actorRole }) => <li key={result.revision}>
            <p>{day(result.decidedAt)} · {actorRole === "ADMIN" ? "Administración" : "Empresa"}</p>
            <p>{previous ? `${resultLabel(previous.status)} → ` : ""}{resultLabel(result.status)}
              {result.hiredOn && ` · ${result.hiredOn}`}{result.position && ` · ${result.position}`}</p>
            {previous?.status === "HIRED" && <p>Contratación anterior · {previous.hiredOn}{previous.position && ` · ${previous.position}`}</p>}
            {reason && <p>{reason}</p>}
          </li>)}
        </ol>
      </details>}
    </section>}
  </article>;
}

export function EmploymentResultForm({ save, reload }: {
  save: (input: ResultInput, signal: AbortSignal) => Promise<void>;
  reload: () => void;
}) {
  const [status, setStatus] = useState<ResultInput["status"] | "">("");
  const [pending, setPending] = useState<ResultInput | null>(null);
  const request = useApiRequest<true>();
  function review(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!status) return;
    const form = new FormData(event.currentTarget);
    const position = String(form.get("position") ?? "").trim();
    request.reset();
    setPending(status === "NOT_HIRED" ? { status } : { status, hiredOn: String(form.get("hiredOn")),
      ...(position ? { position } : {}) });
  }
  async function confirm() {
    if (!pending || request.loading) return;
    const result = await request.execute(async (signal) => { await save(pending, signal); return true; });
    if (result) setPending(null);
  }
  return <>
    <form className="grid gap-3" onSubmit={review}>
      <label className="grid gap-1 text-sm">Resultado laboral
        <select required value={status} className={field} onChange={(event) => setStatus(event.target.value as typeof status)}>
          <option value="" disabled>Selecciona un resultado</option><option value="HIRED">Contratado</option><option value="NOT_HIRED">No contratado</option>
        </select>
      </label>
      {status === "HIRED" && <>
        <label className="grid gap-1 text-sm">Fecha de contratación<Input type="date" name="hiredOn" required /></label>
        <label className="grid gap-1 text-sm">Cargo (opcional)<Input name="position" maxLength={160} /></label>
      </>}
      <Button type="submit" className="justify-self-start whitespace-normal">Registrar resultado laboral</Button>
    </form>
    <Dialog open={!!pending} onOpenChange={(open) => { if (!open && !request.loading) setPending(null); }}>
      <DialogContent showCloseButton={!request.loading} className="max-h-[calc(100dvh-1rem)] overflow-y-auto wrap-anywhere">
        <DialogTitle>Confirmar resultado laboral</DialogTitle>
        <DialogDescription>{pending && [resultLabel(pending.status), pending.status === "HIRED" && pending.hiredOn,
          pending.status === "HIRED" && pending.position].filter(Boolean).join(" · ")}. Una corrección posterior requiere administración.</DialogDescription>
        {request.error && <p role="alert" className="text-destructive">{request.error.message}</p>}
        <div className="flex flex-wrap gap-2">
          <Button type="button" loading={request.loading} onClick={() => void confirm()}>Confirmar</Button>
          <Button type="button" variant="outline" disabled={request.loading} onClick={() => setPending(null)}>Volver</Button>
          {request.error?.status === 409 && <Button type="button" variant="secondary" onClick={() => { setPending(null); reload(); }}>Actualizar expediente</Button>}
        </div>
      </DialogContent>
    </Dialog>
  </>;
}
