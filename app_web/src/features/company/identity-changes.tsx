"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useApiRequest } from "@/hooks/use-api-request";
import { apiClient } from "@/lib/api";
import type { CompanyProfileDetail } from "@/types/company";

const fields = { companyName: "Razón social", nif: "NIF/RUC", contactName: "Responsable registrado" } as const;
type Field = keyof typeof fields;
type Values = Partial<Record<Field, string>>;
const fieldNames = Object.keys(fields) as Field[];
const statuses = { PENDING: "Pendiente de revisión", APPROVED: "Aprobada", REJECTED: "Rechazada", CANCELLED: "Cancelada" } as const;
type Summary = { id: string; status: keyof typeof statuses; fields: Field[]; createdAt: string };
type Case = Summary & {
  reason: string; resolutionReason: string | null; resolvedAt: string | null;
  previous: Values; proposed: Values; current: Values;
};
type Results = { rows: Summary[]; pendingId: string | null; pagination: { totalPages: number } };
const endpoint = "/company/profile/identity-changes";
const date = (value: string) => new Intl.DateTimeFormat("es-NI", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Managua" }).format(new Date(value));

export function CompanyIdentityChanges({ profile, reloadProfile }: { profile: CompanyProfileDetail; reloadProfile: () => void }) {
  const list = useApiRequest<Results>();
  const record = useApiRequest<Case>();
  const mutation = useApiRequest<Case>();
  const { execute: getList } = list;
  const { execute: getRecord, reset: resetRecord } = record;
  const [open, setOpen] = useState(false);
  const [page, setPage] = useState(1);
  const [draft, setDraft] = useState<Values | null>(null);
  const [reason, setReason] = useState("");
  const [validation, setValidation] = useState("");
  const [notice, setNotice] = useState("");
  const [confirm, setConfirm] = useState<"create" | "cancel" | null>(null);
  const intent = useRef<{ fingerprint: string; key: string } | null>(null);
  const error = mutation.error;
  const reload = useCallback(() => getList((signal) => apiClient.get<Results>(endpoint + "?page=" + page, { auth: "required", signal })), [getList, page]);
  useEffect(() => { if (open) void reload(); }, [open, reload]);

  const read = (id: string) => getRecord((signal) => apiClient.get<Case>(endpoint + "/" + encodeURIComponent(id), { auth: "required", signal }));
  const discard = () => {
    intent.current = null;
    setDraft(null);
    setReason("");
    setValidation("");
    mutation.reset();
  };

  function review(event: FormEvent) {
    event.preventDefault();
    if (!draft || !Object.keys(draft).length || reason.trim().length < 3) {
      setValidation("Selecciona los campos y escribe un motivo de al menos 3 caracteres.");
      return;
    }
    for (const field of fieldNames) {
      if (!(field in draft)) continue;
      const value = draft[field]?.trim();
      if (!value || value.normalize("NFC") === profile[field].normalize("NFC").trim()) {
        setValidation("Ingresa un valor nuevo para " + fields[field] + ".");
        return;
      }
      if (field === "nif" && !/^(?:[JNRE]\d{13}|(?!0000)\d{13}[A-Z]|[A-Z]{3}\d{7}-[A-Z])$/i.test(value)) {
        setValidation("Ingresa un NIF/RUC con formato válido.");
        return;
      }
    }
    setValidation("");
    setConfirm("create");
  }

  async function execute() {
    const action = confirm;
    setConfirm(null);
    setNotice("");
    let response: Case | null = null;
    if (action === "create" && draft) {
      const proposed = Object.fromEntries(fieldNames.filter((field) => field in draft).map((field) => [field, draft[field]?.trim()]));
      const payload = { proposed, reason: reason.trim(), revision: profile.revision };
      const fingerprint = JSON.stringify(payload);
      if (intent.current?.fingerprint !== fingerprint) {
        const key = Array.from(crypto.getRandomValues(new Uint8Array(16)), (value) => value.toString(16).padStart(2, "0")).join("");
        intent.current = { fingerprint, key };
      }
      const requestKey = intent.current.key;
      response = await mutation.execute((signal) => apiClient.post<Case>(endpoint, { ...payload, requestKey }, { auth: "required", signal }));
      if (response) {
        discard();
        setNotice("Solicitud registrada.");
      }
    } else if (action === "cancel" && record.data) {
      const id = record.data.id;
      response = await mutation.execute((signal) => apiClient.post<Case>(endpoint + "/" + encodeURIComponent(id) + "/cancel", {}, { auth: "required", signal }));
      if (response) setNotice("Solicitud cancelada.");
    }
    if (response) {
      if (page !== 1) setPage(1); else await reload();
      await read(response.id);
    }
  }

  const current = record.loading ? null : record.data;
  return <section id="identity-changes" className="company-panel grid min-w-0 gap-3" aria-labelledby="identity-changes-title">
    <h2 id="identity-changes-title" className="font-bold text-[#073F4B]">Solicitudes de modificación</h2>
    <Button type="button" variant="outline" className="justify-self-start" aria-expanded={open}
      onClick={() => setOpen(!open)}>{open ? "Cerrar solicitudes" : "Solicitar modificación"}</Button>
    {open && <>
      {notice && <p role="status">{notice}</p>}
      {error && <div className="grid justify-items-start gap-2">
        <p role="alert" className="text-sm text-destructive">{error.message}</p>
        {error.code === "IDENTITY_PROFILE_STALE" && <Button variant="outline" onClick={reloadProfile}>Recargar perfil vigente</Button>}
        {error.status === 409 && error.code !== "IDENTITY_PROFILE_STALE" && <Button variant="outline" onClick={() => {
          discard(); resetRecord(); void reload();
        }}>Actualizar solicitudes</Button>}
      </div>}
      {list.loading && <p role="status">Cargando solicitudes…</p>}
      {list.error && <div className="flex flex-wrap items-center gap-2">
        <p role="alert">{list.error.message}</p><Button variant="outline" onClick={() => void reload()}>Reintentar</Button>
      </div>}
      {list.data && <>
        <Button variant="outline" className="justify-self-start" disabled={list.loading} onClick={() => void reload()}>Actualizar historial</Button>
        {list.data.pendingId && <p className="text-sm">Tienes una solicitud pendiente de revisión.</p>}
        {list.data.rows.length === 0 && <p className="text-sm">Todavía no hay solicitudes.</p>}
        <ul className="grid gap-2">
          {list.data.rows.map((item) => <li key={item.id}>
            <Button type="button" variant="outline" className="max-w-full"
              onClick={() => { discard(); void read(item.id); }}>
              {statuses[item.status]} · {item.fields.map((field) => fields[field]).join(", ")} · {date(item.createdAt)}
            </Button>
          </li>)}
        </ul>
        {list.data.pagination.totalPages > 1 && <div className="flex flex-wrap gap-2">
          <Button variant="outline" disabled={page <= 1 || list.loading} onClick={() => setPage(page - 1)}>Página anterior</Button>
          <Button variant="outline" disabled={page >= list.data.pagination.totalPages || list.loading}
            onClick={() => setPage(page + 1)}>Página siguiente</Button>
        </div>}
        {!list.data.pendingId && !list.loading && !draft && !list.error && <Button
          className="justify-self-start" onClick={() => { resetRecord(); setDraft({}); setNotice(""); }}>Nueva solicitud</Button>}
      </>}
      {record.loading && <p role="status">Consultando expediente…</p>}
      {record.error && <p role="alert">{record.error.message}</p>}
      {current && !record.error && <div className="grid gap-2 rounded-lg border p-3">
        <h3 className="font-semibold">{statuses[current.status]}</h3>
        <p className="text-sm">Enviada el {date(current.createdAt)}.</p>
        <dl className="grid gap-2">
          {current.fields.map((field) => <div key={field} className="min-w-0 wrap-anywhere">
            <dt className="font-medium">{fields[field]}</dt>
            <dd>Al solicitar · {current.previous[field]}</dd>
            <dd>Propuesto · {current.proposed[field]}</dd>
            <dd>Vigente · {current.current[field]}</dd>
          </div>)}
          <div className="wrap-anywhere"><dt className="font-medium">Motivo</dt><dd>{current.reason}</dd></div>
          {current.resolvedAt && <div className="wrap-anywhere"><dt className="font-medium">Resultado del {date(current.resolvedAt)}</dt>
            <dd>{current.resolutionReason ?? statuses[current.status]}</dd></div>}
        </dl>
        {current.status === "PENDING" && <Button variant="outline" loading={mutation.loading}
          className="justify-self-start" onClick={() => setConfirm("cancel")}>Retirar solicitud</Button>}
        {current.status === "APPROVED" && <Button variant="outline" className="justify-self-start" onClick={reloadProfile}>Actualizar perfil verificado</Button>}
      </div>}
      {draft && <form className="grid gap-3" aria-label="Nueva solicitud" onSubmit={review}>
        <p className="text-sm text-uam-muted">Tus datos vigentes se mantienen mientras se revisa la solicitud. Escribe el motivo sin incluir claves ni documentos.</p>
        {fieldNames.map((field) => <div className="grid min-w-0 gap-1" key={field}>
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={field in draft} disabled={mutation.loading} onChange={(event) => {
              const updated = { ...draft };
              if (event.target.checked) updated[field] = ""; else delete updated[field];
              setDraft(updated);
            }} /> Cambiar {fields[field]}
          </label>
          {field in draft && <label className="grid gap-1 text-sm">Valor propuesto para {fields[field]}
            <Input value={draft[field]} onChange={(event) => setDraft({ ...draft, [field]: event.target.value })}
              disabled={mutation.loading} maxLength={field === "nif" ? 14 : 120} required />
          </label>}
        </div>)}
        <label className="grid gap-1 text-sm">Motivo de la solicitud
          <textarea className="company-textarea" rows={3} maxLength={1000} disabled={mutation.loading} required value={reason}
            onChange={(event) => setReason(event.target.value)} />
        </label>
        {validation && <p role="alert" className="text-sm text-destructive">{validation}</p>}
        <div className="flex flex-wrap gap-2">
          <Button type="submit" loading={mutation.loading}>Revisar envío</Button>
          <Button type="button" variant="outline" disabled={mutation.loading} onClick={discard}>Cancelar borrador</Button>
        </div>
      </form>}
    </>}
    <Dialog open={confirm !== null} onOpenChange={(value) => { if (!value) setConfirm(null); }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{confirm === "cancel" ? "Retirar solicitud" : "Enviar solicitud de modificación"}</DialogTitle>
          <DialogDescription>{confirm === "cancel" ? "La solicitud quedará cancelada en el historial." : "La administración revisará toda la propuesta antes de modificar la identidad verificada."}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => setConfirm(null)}>Volver</Button>
          <Button type="button" onClick={() => void execute()}>{confirm === "cancel" ? "Confirmar retirada" : "Confirmar envío"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </section>;
}
