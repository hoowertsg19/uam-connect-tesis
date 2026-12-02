"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { ArrowLeft, GraduationCap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AdminEmpty, AdminError, AdminLoading, AdminPageHeader, errorMessage } from "@/components/admin/admin-ui";
import { AdminViewSwitch } from "@/components/admin/admin-view-switch";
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
      .catch((cause: unknown) => { if (!abort.signal.aborted) setError(errorMessage(cause, "No se pudieron consultar las pasantías.")); });
    return () => abort.abort();
  }, [mode, page, reload]);
  function refresh() {
    setOpen(undefined);
    setOpenEmployment(undefined);
    setError("");
    setResult(undefined);
    setReload((value) => value + 1);
  }
  return <div className="admin-stack">
    <AdminPageHeader title="Pasantías" icon={GraduationCap}
      description="Gestiona los compromisos, concilia casos anteriores y clasifica versiones de ofertas."
      actions={<Button variant="outline" asChild><Link href="/dashboard/vacantes">
        <ArrowLeft data-icon="inline-start" /> Volver a vacantes
      </Link></Button>} />
    <AdminViewSwitch label="Bandejas de pasantías" value={mode}>
      {(Object.keys(modes) as Mode[]).map((item) =>
        <Button key={item} type="button" aria-pressed={mode === item} variant="ghost"
          onClick={() => { if (mode !== item) { setMode(item); setPage(1); refresh(); } }}>{modes[item]}</Button>)}
    </AdminViewSwitch>
    {error && <AdminError message={error} onRetry={refresh} />}
    {!error && !result && <AdminLoading rows={2} />}
    {result?.rows.length === 0 && <AdminEmpty title="No hay casos en esta bandeja"
      description="Los expedientes aparecerán aquí cuando correspondan a esta vista." />}
    {result && result.rows.length > 0 && <ul className="admin-directory admin-internship-queue" aria-label={modes[mode]}>
    {result.rows.map((row) => {
      const status = row.commitment?.status;
      const actionable = mode !== "commitments" || status === "ACTIVE" || status === "ACCEPTED_PENDING_START";
      return <li key={row.id} className="admin-internship-row">
        <div className="admin-directory-identity">
          <h2 className="font-semibold text-foreground">{row.title}</h2>
          <p className="text-sm text-muted-foreground">{[row.companyName ?? row.job?.companyProfile.companyName, row.participant,
            row.programCode, row.versionNumber && `Versión ${row.versionNumber}`].filter(Boolean).join(" · ")}</p>
          {status && <p className="admin-row-actions mt-1">
            <span className="admin-status" data-tone={status === "CANCELLED" ? "danger" : status === "ACCEPTED_PENDING_START" ? "warning" : "success"}>
              {statuses[status] ?? status}
            </span>
            {row.commitment?.kind === "CURRICULAR" ? "Curricular" : "No curricular"}
          </p>}
          {row.commitment?.reconciled && <span>Conciliada sin compromiso vigente</span>}
          {row.commitment?.cancelRequested && actionable && <span className="admin-text-warning">Solicitud de cancelación pendiente</span>}
          {row.administrativeFollowUp && <span className="admin-text-warning">Empresa no habilitada · Requiere seguimiento administrativo</span>}
        </div>
        <div className="admin-row-actions">
          {actionable && <Button size="sm" variant="outline" aria-expanded={open === row.id}
            onClick={() => setOpen((previous) => previous === row.id ? undefined : row.id)}>
            {open === row.id ? "Cerrar resolución" : "Gestionar"}
          </Button>}
          {result.employmentEnabled && status === "COMPLETED" && <Button type="button" size="sm" variant="outline" aria-expanded={openEmployment === row.id}
            onClick={() => setOpenEmployment((previous) => previous === row.id ? undefined : row.id)}>
            {openEmployment === row.id ? "Ocultar resultado laboral" : "Consultar resultado laboral"}
          </Button>}
        </div>
        {open === row.id && <DecisionForm row={row} mode={mode} onSaved={refresh} />}
        {openEmployment === row.id && <div className="admin-internship-detail"><InternshipEmploymentAdmin applicationId={row.id} /></div>}
      </li>;
    })}
    </ul>}
    {result && (page > 1 || result.hasNext) && <div className="flex flex-wrap gap-2">
      <Button variant="outline" disabled={page <= 1} onClick={() => { setPage(page - 1); refresh(); }}>Anterior</Button>
      <span className="self-center">Página {page}</span>
      <Button variant="outline" disabled={!result.hasNext} onClick={() => { setPage(page + 1); refresh(); }}>Siguiente</Button>
    </div>}
  </div>;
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
      .catch((cause: unknown) => { if (!abort.signal.aborted) setError(errorMessage(cause, "No se pudo abrir el expediente.")); });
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
      setError(errorMessage(cause, "No se pudo guardar la resolución."));
    } finally {
      setBusy(false);
    }
  }

  const reserve = action === "RECONCILE_RESERVE";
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
    {!classify && !detail && !error && <p role="status" className="text-sm text-muted-foreground">Consultando expediente…</p>}
    {detail?.cancellationReason && <p className="text-sm">Motivo de la solicitud · {detail.cancellationReason}</p>}
    <fieldset className="grid min-w-0 gap-3" disabled={busy || (!classify && !detail)}>
      {!classify && <label className="grid gap-1 text-sm">Resolución
        <select className="admin-native-select" value={action} onChange={(event) => setAction(event.target.value)} required>
          <option value="" disabled>Selecciona una acción</option>
          {actions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </label>}
      {(classify || (reserve && !detail?.kind)) && <label className="grid gap-1 text-sm">Clase de pasantía
        <select className="admin-native-select" name="kind" required defaultValue="">
          <option value="" disabled>Selecciona la clase confirmada</option>
          <option value="CURRICULAR">Curricular</option><option value="NON_CURRICULAR">No curricular</option>
        </select>
      </label>}
      {reserve && <label className="grid gap-1 text-sm">Matrícula verificada
        <select className="admin-native-select" name="internshipEnrollmentId" defaultValue="" required>
          <option value="" disabled>Selecciona una matrícula</option>
          {detail?.enrollments.map((row) => <option key={row.id} value={row.id}>{row.programName}</option>)}
        </select>
      </label>}
      <label className="grid gap-1 text-sm">Motivo documentado<textarea className="admin-textarea" name="reason" minLength={3} maxLength={1000} required /></label>
      <Button className="justify-self-start" type="submit" disabled={busy}>{busy ? "Guardando…" : "Guardar resolución"}</Button>
    </fieldset>
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
  </form>;
}
