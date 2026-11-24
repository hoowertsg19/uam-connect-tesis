"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { request } from "@/lib/apiClient";

type Status = "HIRED" | "NOT_HIRED";
type Outcome = { status: Status; revision: number; hiredOn: string | null; position: string | null; decidedAt: string };
type Employment = { outcome: Outcome | null; history: {
  result: Outcome; previous: Outcome | null; actorRole: string; actorUserId: string; reason: string | null;
}[] };

const label = (value?: Status) => value === "HIRED" ? "Contratado" : value === "NOT_HIRED" ? "No contratado" : "Resultado laboral pendiente";
const format = (value: Outcome) => [label(value.status), value.hiredOn, value.position].filter(Boolean).join(" · ");
const dates = new Intl.DateTimeFormat("es-NI", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Managua" });
const input = "w-full rounded-md border bg-background p-2";

function message(error: unknown) {
  return error && typeof error === "object" && "message" in error && typeof error.message === "string"
    ? error.message : "No se pudo completar la operación.";
}

export function InternshipEmploymentAdmin({ applicationId }: { applicationId: string }) {
  const url = `/admin/internships/${encodeURIComponent(applicationId)}/employment`;
  const [caseData, setCaseData] = useState<Employment>();
  const [reload, setReload] = useState(0);
  const [failure, setFailure] = useState("");
  const [editing, setEditing] = useState(false);
  const [pending, setPending] = useState(false);
  const [status, setStatus] = useState<Status>("NOT_HIRED");
  const [note, setNote] = useState("");
  useEffect(() => {
    const abort = new AbortController();
    const token = localStorage.getItem("uam_admin_token");
    const active = () => !abort.signal.aborted && localStorage.getItem("uam_admin_token") === token;
    void request<Employment>(url, { signal: abort.signal })
      .then((data) => { if (active()) setCaseData(data); })
      .catch((error: unknown) => { if (active()) setFailure(message(error)); });
    return () => abort.abort();
  }, [url, reload]);

  async function correct(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!caseData?.outcome || pending) return;
    const values = new FormData(event.currentTarget);
    const position = String(values.get("position") ?? "").trim();
    const result = status === "HIRED" ? { status, hiredOn: values.get("hiredOn"), ...(position ? { position } : {}) } : { status };
    const token = localStorage.getItem("uam_admin_token");
    setPending(true);
    setFailure("");
    setNote("");
    try {
      await request(url, { method: "PUT", body: JSON.stringify({
        expectedRevision: caseData.outcome.revision, reason: String(values.get("reason")).trim(), result,
      }) });
      if (localStorage.getItem("uam_admin_token") !== token) return;
      setEditing(false);
      setNote("Corrección registrada.");
      setReload((value) => value + 1);
    } catch (error) {
      if (localStorage.getItem("uam_admin_token") === token) setFailure(message(error));
    } finally {
      setPending(false);
    }
  }

  const outcome = caseData?.outcome;
  return <section className="grid gap-2 border-t pt-3" aria-label="Resultado laboral">
    {!caseData && !failure && <p role="status">Consultando resultado…</p>}
    {caseData && <p className="font-semibold">{outcome ? format(outcome) : label()}</p>}
    {caseData && !outcome && <p className="text-sm text-muted-foreground">La empresa registra el resultado inicial.</p>}
    {outcome && <Button type="button" size="sm" variant="outline" className="justify-self-start" disabled={pending}
      onClick={() => { setStatus(outcome.status); setEditing(!editing); setFailure(""); setNote(""); }}>
      {editing ? "Cerrar corrección" : "Corregir resultado"}
    </Button>}
    {editing && outcome && <form className="grid gap-2" onSubmit={(event) => void correct(event)}>
      <fieldset className="grid gap-2" disabled={pending}>
        <label className="grid gap-1 text-sm">Resultado
          <select className={input} value={status} onChange={(event) => setStatus(event.target.value as Status)}>
            <option value="HIRED">Contratado</option><option value="NOT_HIRED">No contratado</option>
          </select>
        </label>
        {status === "HIRED" && <>
          <label className="grid gap-1 text-sm">Fecha de contratación<Input name="hiredOn" type="date" defaultValue={outcome.hiredOn ?? ""} required /></label>
          <label className="grid gap-1 text-sm">Cargo (opcional)<Input name="position" defaultValue={outcome.position ?? ""} maxLength={160}/></label>
        </>}
        <label className="grid gap-1 text-sm">Motivo compartido con la empresa
          <textarea className={input} name="reason" minLength={3} maxLength={1000} required aria-describedby="employment-reason-guidance"/>
        </label>
        <p id="employment-reason-guidance" className="text-sm text-muted-foreground">Escribe el motivo de la corrección con datos pertinentes al resultado.</p>
        <Button type="submit" className="justify-self-start">Guardar corrección</Button>
      </fieldset>
    </form>}
    {failure && <div className="grid justify-items-start gap-2"><p role="alert">{failure}</p>
      <Button variant="outline" type="button" size="sm" onClick={() => { setFailure(""); setEditing(false); setReload((value) => value + 1); }}>Actualizar resultado</Button></div>}
    {note && <p role="status">{note}</p>}
    {Boolean(caseData?.history.length) && <details>
      <summary className="cursor-pointer font-semibold">Historial de resultados</summary>
      <ol className="grid gap-2 pt-2 text-sm wrap-anywhere">
        {caseData?.history.map(({ result, previous, actorRole, actorUserId, reason }) => <li key={result.revision}>
          <p>{dates.format(new Date(result.decidedAt))} · {actorRole === "ADMIN" ? "Administración" : "Empresa"} · {actorUserId}</p>
          <p>{previous ? `${format(previous)} → ` : ""}{format(result)}</p>
          {reason && <p>{reason}</p>}
        </li>)}
      </ol>
    </details>}
  </section>;
}
