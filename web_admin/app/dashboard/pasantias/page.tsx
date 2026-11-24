"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { request } from "@/lib/apiClient";
import { InternshipEmploymentAdmin } from "@/components/admin/internship-employment";

const modes = {
  commitments: "Compromisos",
  historical: "Conciliación histórica",
  classification: "Clasificar versiones",
} as const;

const statuses: Record<string, string> = {
  ACCEPTED_PENDING_START: "Aceptada · pendiente de inicio",
  ACTIVE: "Activa",
  COMPLETED: "Finalizada",
  CANCELLED: "Cancelada",
};

type Mode = keyof typeof modes;
type Placement = { status: string | null; kind: string | null; cancelRequested: boolean; reconciled: boolean };
type Row = { id: string; title: string; participant?: string; companyName?: string; versionNumber?: number;
  commitment?: Placement | null; programCode?: string; job?: { companyProfile: { companyName: string } }; administrativeFollowUp?: boolean };
type Queue = { rows: Row[]; hasNext: boolean; employmentEnabled?: boolean };
type Case = { historical: boolean; kind: string | null; cancellationReason?: string;
  enrollments: { id: string; programName: string }[] };

function message(error: unknown) {
  return error && typeof error === "object" && "message" in error && typeof error.message === "string"
    ? error.message : "No se pudo completar la operación.";
}

export default function InternshipPage() {
  const [mode, setMode] = useState<Mode>("commitments");
  const [page, setPage] = useState(1);
  const [reload, setReload] = useState(0);
  const [result, setResult] = useState<Queue>();
  const [error, setError] = useState("");
  const [open, setOpen] = useState<string>();
  const [openEmployment, setOpenEmployment] = useState<string>();
  useEffect(() => {
    const abort = new AbortController();
    void request<Queue>(`/admin/internships?mode=${mode}&page=${page}`, { signal: abort.signal })
      .then((data) => { if (!abort.signal.aborted) setResult(data); })
      .catch((cause: unknown) => { if (!abort.signal.aborted) setError(message(cause)); });
    return () => abort.abort();
  }, [mode, page, reload]);
  function refresh() {
    setOpen(undefined);
    setOpenEmployment(undefined);
    setError("");
    setResult(undefined);
    setReload((value) => value + 1);
  }
  return <main className="grid gap-4">
    <div>
      <Button variant="ghost" asChild><Link href="/dashboard/vacantes">Volver a vacantes</Link></Button>
      <h1 className="text-2xl font-semibold text-[#0099a8]">Pasantías</h1>
    </div>
    <div className="flex flex-wrap gap-2">
      {(Object.keys(modes) as Mode[]).map((item) =>
        <Button key={item} type="button" aria-pressed={mode === item} variant={mode === item ? "default" : "outline"}
          onClick={() => { setMode(item); setPage(1); refresh(); }}>{modes[item]}</Button>)}
    </div>
    {error && <div><p role="alert">{error}</p><Button variant="outline" onClick={refresh}>Reintentar</Button></div>}
    {!error && !result && <p role="status">Consultando pasantías…</p>}
    {result?.rows.length === 0 && <p role="status">No hay casos en esta sección.</p>}
    {result?.rows.map((row) => {
      const status = row.commitment?.status;
      const actionable = mode !== "commitments" || status === "ACTIVE" || status === "ACCEPTED_PENDING_START";
      return <Card key={row.id}>
        <CardHeader><CardTitle>{row.title}</CardTitle></CardHeader>
        <CardContent className="grid gap-2">
          <p className="text-sm text-muted-foreground">{[row.companyName ?? row.job?.companyProfile.companyName, row.participant,
            row.programCode, row.versionNumber && `Versión ${row.versionNumber}`].filter(Boolean).join(" · ")}</p>
          {status && <p>{statuses[status]} · {row.commitment?.kind === "CURRICULAR" ? "Curricular" : "No curricular"}</p>}
          {row.commitment?.reconciled && <p>Conciliada sin compromiso vigente</p>}
          {row.commitment?.cancelRequested && actionable && <p>Solicitud de cancelación pendiente</p>}
          {row.administrativeFollowUp && <p>Empresa no habilitada · Requiere seguimiento administrativo</p>}
          {actionable && <Button className="justify-self-start" size="sm" variant="outline" aria-expanded={open === row.id}
            onClick={() => setOpen((previous) => previous === row.id ? undefined : row.id)}>Gestionar</Button>}
          {open === row.id && <DecisionForm row={row} mode={mode} onSaved={refresh} />}
          {result.employmentEnabled && status === "COMPLETED" && <>
            <Button type="button" className="justify-self-start" size="sm" variant="outline" aria-expanded={openEmployment === row.id}
              onClick={() => setOpenEmployment((previous) => previous === row.id ? undefined : row.id)}>Consultar resultado laboral</Button>
            {openEmployment === row.id && <InternshipEmploymentAdmin applicationId={row.id} />}
          </>}
        </CardContent>
      </Card>;
    })}
    {result && (page > 1 || result.hasNext) && <div className="flex flex-wrap gap-2">
      <Button variant="outline" disabled={page <= 1} onClick={() => { setPage(page - 1); refresh(); }}>Anterior</Button>
      <span className="self-center">Página {page}</span>
      <Button variant="outline" disabled={!result.hasNext} onClick={() => { setPage(page + 1); refresh(); }}>Siguiente</Button>
    </div>}
  </main>;
}

function DecisionForm({ row, mode, onSaved }: { row: Row; mode: Mode; onSaved: () => void }) {
  const [detail, setDetail] = useState<Case>();
  const [action, setAction] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const classify = mode === "classification";
  useEffect(() => {
    if (classify) return;
    const abort = new AbortController();
    void request<Case>(`/admin/internships/${encodeURIComponent(row.id)}`, { signal: abort.signal })
      .then((data) => { if (!abort.signal.aborted) setDetail(data); })
      .catch((cause: unknown) => { if (!abort.signal.aborted) setError(message(cause)); });
    return () => abort.abort();
  }, [classify, row.id]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const fields = new FormData(event.currentTarget);
    const kind = fields.get("kind");
    const internshipEnrollmentId = fields.get("internshipEnrollmentId");
    const path = classify ? `/admin/internship-classifications/${row.id}` : `/admin/internships/${row.id}/decision`;
    setBusy(true);
    setError("");
    try {
      await request(path, { method: classify ? "PUT" : "POST", body: JSON.stringify({
        reason: fields.get("reason"),
        ...(classify ? {} : { action }),
        ...(kind ? { kind } : {}),
        ...(internshipEnrollmentId ? { internshipEnrollmentId } : {}),
      }) });
      onSaved();
    } catch (cause) {
      setError(message(cause));
    } finally {
      setBusy(false);
    }
  }

  const reserve = action === "RECONCILE_RESERVE";
  const input = "w-full rounded-md border bg-background p-2";
  const actions = mode === "historical" ? [
    ["RECONCILE_RESERVE", "Registrar compromiso confirmado"],
    ["RECONCILE_DISMISS", "Conciliar sin compromiso vigente"],
  ] : row.commitment?.cancelRequested ? [
    ["CANCEL", "Aprobar cancelación"],
    ["DENY_CANCEL", "Rechazar solicitud y mantener la reserva"],
  ] : [
    row.commitment?.status === "ACTIVE" ? ["COMPLETE", "Registrar finalización"] : ["START", "Registrar inicio"],
    ["CANCEL", "Resolver cancelación"],
  ];
  return <form className="grid gap-3 border-t pt-3" onSubmit={(event) => void submit(event)}>
    {detail?.cancellationReason && <p className="text-sm">Motivo de la solicitud · {detail.cancellationReason}</p>}
    <fieldset className="grid gap-3" disabled={busy || (!classify && !detail)}>
      {!classify && <label className="grid gap-1 text-sm">Resolución
        <select className={input} value={action} onChange={(event) => setAction(event.target.value)} required>
          <option value="" disabled>Selecciona una acción</option>
          {actions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </label>}
      {(classify || (reserve && !detail?.kind)) && <label className="grid gap-1 text-sm">Clase de pasantía
        <select className={input} name="kind" required defaultValue="">
          <option value="" disabled>Selecciona la clase confirmada</option>
          <option value="CURRICULAR">Curricular</option><option value="NON_CURRICULAR">No curricular</option>
        </select>
      </label>}
      {reserve && <label className="grid gap-1 text-sm">Matrícula verificada
        <select className={input} name="internshipEnrollmentId" defaultValue="" required>
          <option value="" disabled>Selecciona una matrícula</option>
          {detail?.enrollments.map((row) => <option key={row.id} value={row.id}>{row.programName}</option>)}
        </select>
      </label>}
      <label className="grid gap-1 text-sm">Motivo documentado<textarea className={input} name="reason" minLength={3} maxLength={1000} required /></label>
      <Button className="justify-self-start" type="submit" disabled={busy}>Guardar resolución</Button>
    </fieldset>
    {error && <p role="alert">{error}</p>}
  </form>;
}
