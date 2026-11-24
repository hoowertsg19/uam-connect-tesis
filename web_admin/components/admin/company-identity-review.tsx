"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { getPrivateAdminSession, requestCompanyIdentity, subscribePrivateAdminSession, type ApiError } from "@/lib/apiClient";

const fields = { companyName: "Razón social", nif: "NIF/RUC", contactName: "Responsable registrado" } as const;
type Field = keyof typeof fields;
const statuses = { PENDING: "Pendiente de revisión", APPROVED: "Aprobada", REJECTED: "Rechazada", CANCELLED: "Cancelada" } as const;
type Status = keyof typeof statuses;
type Decision = "APPROVED" | "REJECTED";
type Summary = {
  id: string; companyProfileId: string; companyName: string; status: Status;
  createdAt: string; fields: Field[]; reason: string;
};
type IdentityCase = Summary & {
  previous: Partial<Record<Field, string>>; proposed: Partial<Record<Field, string>>; current: Partial<Record<Field, string>>;
  requester: { email: string }; resolver: { email: string } | null;
  resolvedAt: string | null; resolutionReason: string | null;
  stale: boolean; companyStatus: string;
};
type List = { rows: Summary[]; pagination: { page: number; totalPages: number } };
const date = (value: string) => new Intl.DateTimeFormat("es-NI", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Managua" }).format(new Date(value));
const aborted = (error: unknown) => error instanceof DOMException && error.name === "AbortError";
const message = (error: unknown) => (error as ApiError)?.message || "No se pudo completar la operación.";

export function CompanyIdentityReview() {
  const session = useSyncExternalStore(subscribePrivateAdminSession, getPrivateAdminSession, () => null);
  return session === null ? null : <Review key={session} />;
}

function Review() {
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState<Status | "ALL">("PENDING");
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const [list, setList] = useState<List | null>(null);
  const [listError, setListError] = useState("");
  const [active, setActive] = useState<IdentityCase | null>(null);
  const [loadingCase, setLoadingCase] = useState(false);
  const [feedback, setFeedback] = useState<{ error: boolean; text: string } | null>(null);
  const [needsReload, setNeedsReload] = useState(false);
  const [decision, setDecision] = useState<Decision | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const operation = useRef<AbortController | null>(null);

  useEffect(() => () => operation.current?.abort(), []);
  useEffect(() => {
    if (!open) return;
    const call = new AbortController();
    const query = new URLSearchParams({ status, page: String(page) });
    void requestCompanyIdentity<List>("?" + query, { signal: call.signal }).then((response) => {
      if (!call.signal.aborted) {
        setList(response);
        setListError("");
      }
    }).catch((error: unknown) => { if (!call.signal.aborted && !aborted(error)) setListError(message(error)); });
    return () => call.abort();
  }, [open, page, revision, status]);

  async function read(id: string) {
    operation.current?.abort();
    const call = new AbortController();
    operation.current = call;
    setActive(null);
    setLoadingCase(true);
    setNeedsReload(false);
    setFeedback(null);
    setReason("");
    try {
      const record = await requestCompanyIdentity<IdentityCase>("/" + encodeURIComponent(id), { signal: call.signal });
      if (!call.signal.aborted) setActive(record);
    } catch (error) {
      if (!call.signal.aborted && !aborted(error)) setFeedback({ error: true, text: message(error) });
    } finally {
      if (!call.signal.aborted) setLoadingCase(false);
    }
  }

  async function resolve(event: FormEvent) {
    event.preventDefault();
    if (!active || !decision || reason.trim().length < 3 || busy) return;
    const call = new AbortController();
    operation.current = call;
    setBusy(true);
    setFeedback(null);
    try {
      const record = await requestCompanyIdentity<IdentityCase>("/" + encodeURIComponent(active.id) + "/decision", {
        signal: call.signal, method: "POST", body: JSON.stringify({ decision, reason: reason.trim() }),
      });
      if (call.signal.aborted) return;
      setActive(record);
      setFeedback({ error: false, text: decision === "APPROVED" ? "Identidad aprobada y actualizada." : "Solicitud rechazada." });
      setPage(1);
      setList(null);
      setRevision((value) => value + 1);
    } catch (error) {
      if (call.signal.aborted || aborted(error)) return;
      setFeedback({ error: true, text: message(error) });
      setNeedsReload((error as ApiError)?.statusCode === 409);
    } finally {
      if (!call.signal.aborted) {
        setDecision(null);
        setBusy(false);
      }
    }
  }

  return <Card className="mb-5 min-w-0">
    <CardHeader><CardTitle>Solicitudes de modificación</CardTitle></CardHeader>
    <CardContent className="grid min-w-0 gap-4">
      <Button variant="outline" className="justify-self-start" aria-expanded={open}
        disabled={busy} onClick={() => setOpen(!open)}>{open ? "Cerrar solicitudes" : "Ver solicitudes"}</Button>
      {open && <>
        <label className="grid max-w-xs gap-1 text-sm">Estado de la solicitud
          <select className="rounded-md border bg-background px-3 py-2" value={status} onChange={(event) => {
            setList(null); setListError(""); setPage(1); setStatus(event.target.value as Status | "ALL");
          }}>
            <option value="ALL">Todas</option>
            {Object.entries(statuses).map(([key, value]) => <option key={key} value={key}>{value}</option>)}
          </select>
        </label>
        {listError && <div className="grid justify-items-start gap-2"><p role="alert">{listError}</p>
          <Button variant="outline" onClick={() => { setListError(""); setRevision((value) => value + 1); }}>Reintentar</Button></div>}
        {!list && !listError && <p role="status">Cargando solicitudes…</p>}
        {list && <>
          <Button variant="outline" className="justify-self-start" disabled={busy} onClick={() => { setList(null); setRevision((value) => value + 1); }}>Actualizar lista</Button>
          {(list.rows.length === 0) && <p>No hay solicitudes en este estado.</p>}
          <ul className="grid gap-2">
            {list.rows.map((row) => <li key={row.id} className="flex min-w-0 flex-wrap items-start justify-between gap-3 rounded-md border p-3">
              <div className="min-w-0 break-words">
                <p className="font-medium">{row.companyName}</p>
                <p className="text-sm text-muted-foreground">{statuses[row.status]} · {date(row.createdAt)} · {row.fields.map((field) => fields[field]).join(", ")}</p>
                <p className="text-sm">{row.reason}</p>
              </div>
              <Button variant="outline" disabled={busy} aria-label={"Abrir expediente de " + row.companyName}
                onClick={() => void read(row.id)}>Abrir expediente</Button>
            </li>)}
          </ul>
          {list.pagination.totalPages > 1 && <div className="flex flex-wrap gap-2">
            <Button variant="outline" disabled={page <= 1} onClick={() => { setList(null); setPage(page - 1); }}>Página anterior</Button>
            <Button variant="outline" disabled={page >= list.pagination.totalPages}
              onClick={() => { setList(null); setPage(page + 1); }}>Página siguiente</Button>
          </div>}
        </>}
        {loadingCase && <p role="status">Cargando expediente…</p>}
        {feedback && <p role={feedback.error ? "alert" : "status"}>{feedback.text}</p>}
        {active && <section aria-label="Expediente de modificación" className="grid min-w-0 gap-3 rounded-lg border p-4">
          <h3 className="font-semibold break-words">{active.companyName} · {statuses[active.status]}</h3>
          <Link className="w-fit underline" href={"/dashboard/empresas/" + encodeURIComponent(active.companyProfileId)}>Ver empresa</Link>
          <p className="break-words">Solicitada por {active.requester.email} el {date(active.createdAt)}.</p>
          <p className="break-words"><strong>Motivo</strong> {active.reason}</p>
          <div className="grid gap-2">
            {active.fields.map((field) => <div key={field} className="grid min-w-0 gap-2 rounded-md border p-2">
              <strong>{fields[field]}</strong>
              <dl className="grid min-w-0 gap-2 sm:grid-cols-3">
                <div className="min-w-0 break-words"><dt>Al solicitar</dt><dd>{active.previous[field]}</dd></div>
                <div className="min-w-0 break-words"><dt>Vigente</dt><dd>{active.current[field]}</dd></div>
                <div className="min-w-0 break-words"><dt>Propuesto</dt><dd>{active.proposed[field]}</dd></div>
              </dl>
            </div>)}
          </div>
          {active.resolvedAt && <p className="break-words">Resuelta el {date(active.resolvedAt)}
            {active.resolver ? " por " + active.resolver.email : ""}. {active.resolutionReason}</p>}
          {(active.stale || needsReload) && <div className="grid justify-items-start gap-2">
            <p role="alert">Recarga el expediente antes de decidir. Si la identidad vigente cambió, se requiere otra solicitud para aprobar.</p>
            <Button variant="outline" onClick={() => void read(active.id)}>Recargar expediente</Button>
          </div>}
          {active.status === "PENDING" && <div className="flex flex-wrap gap-2">
            <Button disabled={active.stale || needsReload || busy || active.companyStatus !== "APPROVED"}
              onClick={() => { setReason(""); setDecision("APPROVED"); }}>Aprobar</Button>
            <Button variant="outline" disabled={needsReload || busy} onClick={() => { setReason(""); setDecision("REJECTED"); }}>Rechazar</Button>
          </div>}
        </section>}
      </>}
      <Dialog open={decision !== null} onOpenChange={(visible) => { if (!visible && !busy) setDecision(null); }}>
        <DialogContent>
          <DialogHeader><DialogTitle>{decision === "APPROVED" ? "Confirmar aprobación" : "Confirmar rechazo"}</DialogTitle>
            <DialogDescription>Indica el motivo de la decisión para que la empresa pueda consultarlo en su historial.</DialogDescription>
          </DialogHeader>
          <form className="grid gap-3" onSubmit={(event) => void resolve(event)}>
            <label className="grid gap-1 text-sm">Motivo de la decisión
              <textarea className="rounded-md border bg-background p-2" rows={3} maxLength={1000} minLength={3} value={reason} required
                disabled={busy} onChange={(event) => setReason(event.target.value)} />
            </label>
            <DialogFooter>
              <Button type="button" variant="outline" disabled={busy} onClick={() => setDecision(null)}>Volver</Button>
              <Button type="submit" disabled={busy || reason.trim().length < 3}>{busy ? "Confirmando…" : "Confirmar decisión"}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </CardContent>
  </Card>;
}
