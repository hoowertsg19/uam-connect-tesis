"use client";

import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { CalendarDays, ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { useApiRequest } from "@/hooks/use-api-request";
import { ApiError, apiClient } from "@/lib/api";
import { CV_MAX_BYTES, validateCvSelection, type CvMetadata } from "@/lib/cv-file";
import { ScheduleImport } from "./schedule-import";

const endpoint = "/profile/student/schedule";
export const scheduleDays = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"];
export type Hours = { id?: string; day: number; start: string; end: string };
type ClassInput = Hours & { enrollmentId: string | null; title: string | null; period: string | null; active: boolean };
type ClassBlock = ClassInput & { id: string; enrollmentName: string | null; inEffect: boolean };
type Work = { declared: boolean; shared: boolean; intervals: Hours[] };
export type Schedule = {
  revision: number; timeZone: string; legacyMajor: string | null;
  enrollments: { id: string; name: string; active: boolean; periods: string[] }[];
  classes: ClassBlock[]; availability: Work; document: CvMetadata | null;
};
const blank: Hours = { day: 1, start: "", end: "" };
const blankClass: ClassInput = { ...blank, active: true, enrollmentId: null, title: null, period: null };
const fieldClass = "min-h-9 min-w-0 rounded-md border bg-background px-2 text-sm";
const overlaps = (a: Hours, b: Hours) => a.day === b.day && a.start < b.end && b.start < a.end;
const range = (item: Hours) => `${item.start}–${item.end}`;
const workInput = ({ id, day, start, end }: Hours) => ({ id, day, start, end });

export function HoursList({ hours }: { hours: Hours[] }) {
  return <ul className="grid gap-1 text-sm">
    {scheduleDays.map((day, index) => {
      const entries = hours.filter((item) => item.day === index + 1);
      return entries.length > 0 && <li key={day}><strong>{day}</strong> {entries.map(range).join(" · ")}</li>;
    })}
  </ul>;
}

const loadSchedule = (signal: AbortSignal) => apiClient.get<Schedule>(endpoint, { auth: "required", signal });

export function WeeklySchedule() {
  const [open, setOpen] = useState(false);
  return <section className="campus-panel grid min-w-0 gap-3">
    <div className="campus-section-toolbar">
      <div className="grid gap-1">
        <h2 className="campus-section-title campus-label-icon"><CalendarDays aria-hidden="true" /> Horarios y disponibilidad</h2>
        <p className="text-sm text-uam-muted">Organiza tus clases y la disponibilidad que quieras declarar.</p>
      </div>
      <Button variant="secondary" className="campus-schedule-toggle" aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? "Ocultar horario" : "Gestionar horario"} <ChevronDown aria-hidden="true" />
      </Button>
    </div>
    {open && <ScheduleContent />}
  </section>;
}

function ScheduleContent() {
  const request = useApiRequest<Schedule>();
  const { data: view, execute } = request;
  const [notice, setNotice] = useState("");
  useEffect(() => {
    void execute(loadSchedule);
  }, [execute]);

  async function save(method: "POST" | "PUT" | "PATCH" | "DELETE", path: string, body?: unknown) {
    if (!view) return false;
    setNotice("");
    const result = await request.execute((signal) => apiClient.request<Schedule>(endpoint + path, {
      method, body, signal, auth: "required", headers: { "X-Schedule-Revision": String(view.revision) },
    }));
    if (!result) return false;
    setNotice("Cambios guardados.");
    return true;
  }

  return <div className="campus-schedule-content grid gap-5">
    <div className="flex flex-wrap items-center gap-2">
      <Button variant="outline" size="sm" loading={request.loading} onClick={() => void execute(loadSchedule)}>
        {view ? "Recargar horario" : "Reintentar consulta"}
      </Button>
      {view && <span className="text-sm text-uam-muted">Hora local de Managua</span>}
    </div>
    {request.error && <p role="alert" className="text-sm text-destructive">{request.error.message}</p>}
    {notice && <p role="status" className="text-sm text-primary">{notice}</p>}
    {view && <>
      <Week view={view} />
      <ScheduleImport view={view} onSnapshot={(snapshot) => { void execute(async () => snapshot); }} />
      <section className="grid gap-2" aria-label="Mi horario de clases">
        <h3 className="font-semibold">Mi horario de clases</h3>
        <ClassEditor view={view} busy={request.loading} errorMessage={request.error?.message} onSave={(body) => save("POST", "/classes", body)} />
        {view.classes.length === 0 && <p className="text-sm text-uam-muted">Aún no has registrado clases.</p>}
        <ul className="grid gap-2">
          {view.classes.map((item) => <li key={item.id} className="grid min-w-0 gap-2 rounded-md border p-2">
            <p className="wrap-anywhere text-sm">{scheduleDays[item.day - 1]} {range(item)} · {item.title || "Clase"}{item.enrollmentName && ` · ${item.enrollmentName}`}{!item.inEffect && " · Sin vigencia"}</p>
            <div className="flex flex-wrap gap-2">
              <ClassEditor view={view} current={item} busy={request.loading} errorMessage={request.error?.message} onSave={(body) => save("PATCH", `/classes/${item.id}`, body)} />
              <Confirm label="Eliminar clase" busy={request.loading}
                description={`Eliminar ${item.title || "la clase"} del ${scheduleDays[item.day - 1]} a las ${item.start}.`}
                onConfirm={() => save("DELETE", `/classes/${item.id}`)} />
            </div>
          </li>)}
        </ul>
      </section>
      <AvailabilityEditor key={JSON.stringify(view.availability)} view={view} busy={request.loading} onSave={(body) => save("PUT", "/availability", body)} />
      <PdfSection view={view} busy={request.loading} onUpload={(body) => save("PUT", "/document", body)}
        onRemove={() => save("DELETE", "/document")} />
    </>}
  </div>;
}

function Week({ view }: { view: Schedule }) {
  return <section aria-label="Resumen semanal" className="grid gap-2">
    <h3 className="font-semibold">Resumen semanal</h3>
    <ul className="campus-week-grid">
      {scheduleDays.map((label, index) => {
        const events = [
          ...view.classes.filter((row) => row.inEffect && row.day === index + 1).map((row) => ({ ...row, label: row.title ? `Clase · ${row.title}` : "Clase" })),
          ...view.availability.intervals.filter((row) => row.day === index + 1).map((row) => ({ ...row, label: "Disponible" })),
        ].sort((a, b) => a.start.localeCompare(b.start));
        return <li key={label} className="campus-week-day" data-filled={events.length > 0 || undefined}>
          <h4 className="text-sm font-semibold">{label}</h4>
          <ul className="grid gap-1 text-sm text-uam-muted">
            {events.length ? events.map((row) => <li key={row.id} className="wrap-anywhere">{range(row)} · {row.label}</li>)
              : <li>{view.availability.declared ? "Sin bloques registrados" : "Disponibilidad sin completar"}</li>}
          </ul>
        </li>;
      })}
    </ul>
  </section>;
}

function TimeFields({ value, onChange }: { value: Hours; onChange: (value: Hours) => void }) {
  return <div className="grid min-w-0 gap-2 sm:grid-cols-3">
    <label className="grid gap-1 text-sm">Día
      <select className={fieldClass} value={value.day} onChange={(event) => onChange({ ...value, day: Number(event.target.value) })}>
        {scheduleDays.map((day, index) => <option key={day} value={index + 1}>{day}</option>)}
      </select>
    </label>
    <label className="grid gap-1 text-sm">Inicio<Input type="time" required value={value.start} onChange={(e) => onChange({ ...value, start: e.target.value })} /></label>
    <label className="grid gap-1 text-sm">Fin<Input type="time" required value={value.end} onChange={(e) => onChange({ ...value, end: e.target.value })} /></label>
  </div>;
}

function ClassEditor({ current, view, busy, errorMessage, onSave }: {
  current?: ClassBlock; view: Schedule; busy: boolean; errorMessage?: string; onSave: (body: ClassInput) => Promise<boolean>;
}) {
  const [open, setOpen] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const initial = current || blankClass;
  const [draft, setDraft] = useState<ClassInput>(initial);
  const course = view.enrollments.find((row) => row.id === draft.enrollmentId);
  const periodOptions = course?.periods || [];
  const conflicts = draft.active ? [...view.classes.filter((row) => row.inEffect && row.id !== current?.id), ...view.availability.intervals]
    .filter((row) => draft.start && draft.end && overlaps(draft, row)) : [];
  const reversed = Boolean(draft.start && draft.end && draft.start >= draft.end);
  function openChange(value: boolean) {
    if (!busy) {
      setOpen(value);
      if (value) { setDraft({ ...initial }); setSubmitted(false); }
    }
  }
  async function submit(event: FormEvent) {
    event.preventDefault();
    setSubmitted(true);
    const { day, start, end, enrollmentId, title, period, active } = draft;
    if (!conflicts.length && !reversed && await onSave({ day, start, end, enrollmentId, title, period, active })) setOpen(false);
  }
  const label = current ? "Editar clase" : "Agregar clase";
  return <Dialog open={open} onOpenChange={openChange}>
    <DialogTrigger asChild><Button variant="secondary" size="sm" className="justify-self-start" disabled={busy}>{label}</Button></DialogTrigger>
    <DialogContent className="campus-overlay">
      <DialogHeader><DialogTitle>{label}</DialogTitle><DialogDescription>Registra un bloque semanal en horario de Managua.</DialogDescription></DialogHeader>
      <form className="grid gap-3" onSubmit={(event) => void submit(event)}>
        <label className="grid gap-1 text-sm">Carrera o matrícula
          <select className={fieldClass} value={draft.enrollmentId ?? ""} required={view.enrollments.some((row) => row.active)}
            onChange={(e) => setDraft({ ...draft, enrollmentId: e.target.value || null, period: null })}>
            <option value="">{view.enrollments.length ? "Selecciona una matrícula" : view.legacyMajor || "Sin matrícula verificada"}</option>
            {current?.enrollmentId && !view.enrollments.some((row) => row.id === current.enrollmentId) &&
              <option value={current.enrollmentId}>{current.enrollmentName || "Matrícula registrada anteriormente"}</option>}
            {view.enrollments.map((row) => <option key={row.id} value={row.id}>{row.name}{!row.active && " (sin vigencia)"}</option>)}
          </select>
        </label>
        <TimeFields value={draft} onChange={(hours) => setDraft({ ...draft, ...hours })} />
        <label className="grid gap-1 text-sm">Asignatura o actividad (opcional)<Input maxLength={120} value={draft.title ?? ""} onChange={(e) => setDraft({ ...draft, title: e.target.value })} /></label>
        {(periodOptions.length > 0 || draft.period) && <label className="grid gap-1 text-sm">Período (opcional)
          <select className={fieldClass} value={draft.period ?? ""} onChange={(e) => setDraft({ ...draft, period: e.target.value || null })}>
            <option value="">Sin período</option>
            {[...new Set([...periodOptions, ...(draft.period ? [draft.period] : [])])].map((period) => <option key={period}>{period}</option>)}
          </select>
        </label>}
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={draft.active} onChange={(e) => setDraft({ ...draft, active: e.target.checked })} /> Clase vigente</label>
        <Conflicts conflicts={conflicts} reversed={reversed} />
        {submitted && errorMessage && <p role="alert" className="text-sm text-destructive">{errorMessage}</p>}
        <Button type="submit" loading={busy} disabled={reversed || conflicts.length > 0}>Guardar clase</Button>
      </form>
    </DialogContent>
  </Dialog>;
}

function Conflicts({ conflicts, reversed }: { conflicts: Hours[]; reversed: boolean }) {
  return (reversed || conflicts.length > 0) && <div role="alert" className="grid gap-1 text-sm text-destructive">
    {reversed && <p>La hora de fin debe ser posterior al inicio.</p>}
    {conflicts.length > 0 && <p>Coincide con {conflicts.map((slot) => `${scheduleDays[slot.day - 1]} ${range(slot)}`).join(", ")}.</p>}
  </div>;
}

function AvailabilityEditor({ view, busy, onSave }: { view: Schedule; busy: boolean; onSave: (body: Work) => Promise<boolean> }) {
  const [draft, setDraft] = useState(view.availability);
  const dirty = JSON.stringify(draft) !== JSON.stringify(view.availability);
  const reversed = draft.intervals.some((item) => Boolean(item.start && item.end && item.start >= item.end));
  const conflicts = draft.intervals.flatMap((item, index) => item.start && item.end
    ? [...view.classes.filter((row) => row.inEffect), ...draft.intervals.slice(0, index)].filter((row) => row.start && row.end && overlaps(item, row))
    : []);
  return <form className="grid gap-3" aria-label="Mi disponibilidad laboral" onSubmit={(event) => {
    event.preventDefault();
    if (!reversed && !conflicts.length) void onSave({ ...draft, intervals: draft.intervals.map(workInput) });
  }}>
    <h3 className="font-semibold">Mi disponibilidad laboral</h3>
    <p className="text-sm text-uam-muted">{view.availability.declared ? "Disponibilidad guardada." : "Disponibilidad sin completar."} Indica solo las horas en las que puedes trabajar.</p>
    <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={draft.declared}
      onChange={(e) => setDraft(e.target.checked ? { ...draft, declared: true } : { declared: false, shared: false, intervals: [] })} /> Declarar disponibilidad</label>
    {draft.declared && <>
      <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={draft.shared}
        onChange={(e) => setDraft({ ...draft, shared: e.target.checked })} /> Compartir estos intervalos con empresas de mis postulaciones autorizadas</label>
      {draft.intervals.length === 0 && <p className="text-sm text-uam-muted">Sin intervalos declarados.</p>}
      {draft.intervals.map((item, index) => <fieldset className="grid gap-2 rounded-md border p-2" key={item.id ?? index}>
        <legend className="px-1 text-sm">Intervalo {index + 1}</legend>
        <TimeFields value={item} onChange={(hours) => setDraft({ ...draft, intervals: draft.intervals.map((row, i) => i === index ? hours : row) })} />
        <Button variant="outline" size="sm" className="justify-self-start" type="button" onClick={() => setDraft({ ...draft, intervals: draft.intervals.filter((_, i) => i !== index) })}>Quitar intervalo {index + 1}</Button>
      </fieldset>)}
      <Button variant="secondary" size="sm" type="button" className="justify-self-start" disabled={draft.intervals.length >= 56}
        onClick={() => setDraft({ ...draft, intervals: [...draft.intervals, blank] })}>Agregar intervalo laboral</Button>
    </>}
    <Conflicts conflicts={conflicts} reversed={reversed} />
    {dirty && <p role="status" className="text-sm text-uam-muted">Cambios pendientes.</p>}
    <Button type="submit" className="justify-self-start" disabled={!dirty || reversed || conflicts.length > 0} loading={busy}>Guardar disponibilidad</Button>
  </form>;
}

function Confirm({ label, description, busy, onConfirm }: { label: string; description: string; busy: boolean; onConfirm: () => Promise<boolean> }) {
  const [open, setOpen] = useState(false);
  return <Dialog open={open} onOpenChange={(value) => { if (!busy) setOpen(value); }}>
    <DialogTrigger asChild><Button variant="outline" size="sm" disabled={busy}>{label}</Button></DialogTrigger>
    <DialogContent className="campus-overlay">
      <DialogHeader><DialogTitle>{label}</DialogTitle><DialogDescription>{description}</DialogDescription></DialogHeader>
      <Button variant="destructive" loading={busy} onClick={() => void onConfirm().then((saved) => { if (saved) setOpen(false); })}>Confirmar retirada</Button>
    </DialogContent>
  </Dialog>;
}

function PdfSection({ view, busy, onUpload, onRemove }: {
  view: Schedule; busy: boolean; onUpload: (body: FormData) => Promise<boolean>; onRemove: () => Promise<boolean>;
}) {
  const pdf = view.document;
  const download = useApiRequest<true>();
  const selection = useApiRequest<true>();
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const body = new FormData(form);
    const file = body.get("file");
    await selection.execute(async () => {
      if (!(file instanceof File) || !file.name.toLowerCase().endsWith(".pdf") || !file.size || file.size > CV_MAX_BYTES ||
          await validateCvSelection(file)) throw new ApiError({ kind: "http", status: 400, message: "Selecciona un PDF válido de hasta 5 MB." });
      if (await onUpload(body)) form.reset();
      return true;
    });
  }
  async function downloadPdf() {
    await download.execute(async (signal) => {
      const file = await apiClient.getPrivateCv(`${endpoint}/document/download`, signal);
      if (signal.aborted) return true;
      const url = URL.createObjectURL(file);
      const link = document.createElement("a");
      link.href = url;
      link.download = file.name;
      document.body.append(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      return true;
    });
  }
  const actions: ReactNode = pdf && <div className="flex flex-wrap gap-2">
    <Button variant="outline" size="sm" loading={download.loading} onClick={() => void downloadPdf()}>Descargar PDF del horario</Button>
    <Confirm label="Retirar PDF" description="Se retirará el respaldo. Tus clases registradas seguirán disponibles." busy={busy} onConfirm={onRemove} />
  </div>;
  return <section aria-label="Documento de horario" className="grid gap-2">
    <h3 className="font-semibold">Documento de horario</h3>
    <p className="text-sm text-uam-muted">El PDF es un respaldo privado. Registra tus clases manualmente.</p>
    {pdf ? <p className="wrap-anywhere text-sm">{pdf.originalName} · {Math.ceil(pdf.byteSize / 1024)} KiB</p>
      : <p className="text-sm text-uam-muted">Sin PDF adjunto.</p>}
    {actions}
    <form className="grid gap-2" onSubmit={(e) => void submit(e)}>
      <label className="grid gap-1 text-sm">PDF del horario (hasta 5 MB)<Input name="file" type="file" accept=".pdf,application/pdf" required /></label>
      <Button type="submit" variant="secondary" size="sm" className="justify-self-start" loading={busy || selection.loading}>{pdf ? "Sustituir PDF" : "Adjuntar PDF"}</Button>
    </form>
    {(selection.error || download.error) && <p role="alert" className="text-sm text-destructive">{selection.error?.message || download.error?.message}</p>}
  </section>;
}
