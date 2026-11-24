"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { getPrivateAdminSession, requestCompanyOperation, subscribePrivateAdminSession, type ApiError } from "@/lib/apiClient";
import { dateTime, statusLabel } from "@/lib/adminPresentation";

type Status = "ENABLED" | "SUSPENDED";
type OperationEvent = { id: string; createdAt: string; fromStatus: Status; toStatus: Status; reason: string; revision: number; admin: { email: string } };
type Dossier = {
  companyName: string;
  approvalStatus: string;
  operationStatus: Status;
  operationRevision: number;
  lastSuspendedAt: string | null;
  lastSuspensionReason: string | null;
  impact: { activeVacancies: number; vacanciesRequiringReview: number; pendingApplications: number; activeInternships: number; reservedInternships: number };
  history: OperationEvent[];
  nextBefore: number | null;
};
const label = (status: Status) => status === "SUSPENDED" ? "Suspendida" : "Habilitada";
const errorMessage = (error: unknown) => (error as ApiError)?.message || "No se pudo completar la operación.";

export function CompanyOperationCard({ id }: { id: string }) {
  const session = useSyncExternalStore(subscribePrivateAdminSession, getPrivateAdminSession, () => null);
  return session === null ? null : <Operation key={session + id} id={id} />;
}

function Operation({ id }: { id: string }) {
  const [dossier, setDossier] = useState<Dossier | null>(null);
  const [reload, setReload] = useState(0);
  const [target, setTarget] = useState<Status | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [stale, setStale] = useState(false);
  const [feedback, setFeedback] = useState<{ text: string; error: boolean } | null>(null);
  const pending = useRef<{ body: string; key: string } | null>(null);
  const action = useRef<AbortController | null>(null);

  useEffect(() => () => action.current?.abort(), []);
  useEffect(() => {
    const call = new AbortController();
    void requestCompanyOperation<Dossier>(id, "", { signal: call.signal }).then((record) => {
      if (!call.signal.aborted) {
        setDossier(record);
        setStale(false);
      }
    }).catch((error: unknown) => {
      if (!call.signal.aborted) setFeedback({ text: errorMessage(error), error: true });
    });
    return () => call.abort();
  }, [id, reload]);

  async function more(before: number) {
    const call = new AbortController();
    action.current = call;
    setBusy(true);
    try {
      const page = await requestCompanyOperation<Dossier>(id, "?before=" + before, { signal: call.signal });
      if (!call.signal.aborted) setDossier((current) => current && { ...current, history: [...current.history, ...page.history], nextBefore: page.nextBefore });
    } catch (error) {
      if (!call.signal.aborted) setFeedback({ text: errorMessage(error), error: true });
    } finally {
      if (!call.signal.aborted) setBusy(false);
    }
  }

  async function confirm(event: FormEvent) {
    event.preventDefault();
    if (!dossier || !target || reason.trim().length < 5 || busy || stale) return;
    const body = { target, revision: dossier.operationRevision, reason: reason.trim() };
    const signature = JSON.stringify(body);
    if (pending.current?.body !== signature) {
      const key = Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, "0")).join("");
      pending.current = { body: signature, key };
    }
    const call = new AbortController();
    action.current = call;
    setBusy(true);
    setFeedback(null);
    try {
      const state = await requestCompanyOperation<Dossier>(id, "", {
        method: "PATCH", signal: call.signal, body: JSON.stringify({ ...body, requestKey: pending.current.key }),
      });
      if (call.signal.aborted) return;
      pending.current = null;
      setDossier({ ...dossier, operationRevision: state.operationRevision, operationStatus: state.operationStatus, lastSuspendedAt: state.lastSuspendedAt });
      setStale(true);
      setTarget(null);
      setFeedback({ text: target === "SUSPENDED" ? "Suspensión registrada." : "Reactivación registrada.", error: false });
      setReload((n) => n + 1);
    } catch (error) {
      if (call.signal.aborted) return;
      setFeedback({ text: errorMessage(error), error: true });
      if ((error as ApiError)?.statusCode === 409) {
        setStale(true);
        setTarget(null);
      }
    } finally {
      if (!call.signal.aborted) setBusy(false);
    }
  }

  const next = dossier?.operationStatus === "SUSPENDED" ? "ENABLED" : "SUSPENDED";
  const actionLabel = next === "SUSPENDED" ? "Suspender empresa" : "Reactivar empresa";
  return (
    <Card>
      <CardHeader><CardTitle>Habilitación empresarial</CardTitle></CardHeader>
      <CardContent className="space-y-4">
        {feedback && <p role={feedback.error ? "alert" : "status"}>{feedback.text}</p>}
        {!dossier && !feedback && <p role="status">Cargando estado e historial…</p>}
        <Button variant="outline" disabled={busy} onClick={() => { setStale(true); setFeedback(null); setReload((n) => n + 1); }}>Actualizar habilitación</Button>
        {dossier && <>
          <dl className="grid gap-2 sm:grid-cols-2">
            <div><dt>Aprobación institucional</dt><dd>{statusLabel(dossier.approvalStatus)}</dd></div>
            <div><dt>Estado operativo</dt><dd>{dossier.approvalStatus === "APPROVED" ? label(dossier.operationStatus) : "Pendiente de habilitación institucional"}</dd></div>
            <div><dt>Última suspensión</dt><dd>{dossier.lastSuspendedAt ? dateTime(dossier.lastSuspendedAt) : "Sin suspensiones registradas"}</dd></div>
          </dl>
          {dossier.approvalStatus === "APPROVED" && <Button disabled={busy || stale} variant={next === "SUSPENDED" ? "destructive" : "default"} onClick={() => { setTarget(next); setReason(""); setFeedback(null); }}>{actionLabel}</Button>}
          <h3 className="font-semibold">Historial administrativo</h3>
          {dossier.history.length ? <ol className="space-y-2">
            {dossier.history.map((item) => <li key={item.id} className="break-words rounded-lg border p-3">
              <strong>{item.toStatus === "SUSPENDED" ? "Suspensión" : "Reactivación"}</strong>
              <p>{label(item.fromStatus)} → {label(item.toStatus)} · {dateTime(item.createdAt)} · revisión {item.revision}</p>
              <p>{item.admin.email}</p><p>{item.reason}</p>
            </li>)}
          </ol> : <p>El expediente aún no tiene cambios de habilitación.</p>}
          {dossier.nextBefore && <Button variant="outline" disabled={busy} onClick={() => void more(dossier.nextBefore!)}>Ver eventos anteriores</Button>}
        </>}
        <Dialog open={target !== null} onOpenChange={(open) => { if (!open && !busy) setTarget(null); }}>
          <DialogContent className="max-h-[90dvh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>{target === "SUSPENDED" ? "Confirmar suspensión" : "Confirmar reactivación"}</DialogTitle>
              <DialogDescription>{dossier?.companyName} · {dossier && label(dossier.operationStatus)}</DialogDescription>
            </DialogHeader>
            {target === "SUSPENDED" ? <p>Se bloquearán las operaciones. Vacantes activas {dossier?.impact.activeVacancies}, postulaciones pendientes {dossier?.impact.pendingApplications}, pasantías activas {dossier?.impact.activeInternships} y reservas vigentes {dossier?.impact.reservedInternships}. Las postulaciones y pasantías conservarán su estado.</p>
              : <div className="space-y-2"><p className="break-words">Motivo original · {dossier?.lastSuspensionReason}</p><p>Las {dossier?.impact.vacanciesRequiringReview} vacantes afectadas requieren revisión institucional para volver al catálogo.</p></div>}
            <form className="space-y-3" onSubmit={confirm}>
              {feedback?.error && <p role="alert">{feedback.text}</p>}
              <label htmlFor="operation-reason" className="block font-medium">Motivo obligatorio</label>
              <textarea id="operation-reason" value={reason} onChange={(event) => setReason(event.target.value)} required minLength={5} maxLength={1000}
                className="min-h-24 w-full rounded-md border bg-background p-2 focus-visible:outline-2" />
              <DialogFooter>
                <Button type="button" variant="outline" disabled={busy} onClick={() => setTarget(null)}>Cancelar</Button>
                <Button type="submit" disabled={busy || reason.trim().length < 5}>{target === "SUSPENDED" ? "Confirmar suspensión" : "Confirmar reactivación"}</Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </CardContent>
    </Card>
  );
}
