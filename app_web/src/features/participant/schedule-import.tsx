"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useApiRequest } from "@/hooks/use-api-request";
import { ApiError, apiClient } from "@/lib/api";
import { validateCvSelection } from "@/lib/cv-file";
import type { Schedule } from "./weekly-schedule";

const endpoint = "/profile/student/schedule/import";
const days = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"];
type Status = { enabled: boolean; provider: string; consentVersion: string; maxPages: number; maxBytes: number };
type Fields = { day: number | null; start: string | null; end: string | null; title: string | null; enrollmentId: string | null; period: string | null };
type Detected = { day: string | null; start: string | null; end: string | null; title: string | null; program: string | null; period: string | null };
type Row = Fields & { id: string; warnings: string[]; detected?: Detected; page?: number | null; edited?: boolean };
type Proposal = { revision: number; ticket: string; blocks: Row[] };
const blank: Fields = { day: null, start: null, end: null, title: null, enrollmentId: null, period: null };
const fieldClass = "min-h-9 min-w-0 rounded-md border bg-background px-2 text-sm";
const time = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
const loadStatus = (signal: AbortSignal) => apiClient.get<Status>(endpoint, { auth: "required", signal });

export function ScheduleImport({ view, onSnapshot }: { view: Schedule; onSnapshot: (snapshot: Schedule) => void }) {
  const status = useApiRequest<Status>();
  const { execute } = status;
  const [open, setOpen] = useState(false);
  useEffect(() => { if (open) void execute(loadStatus); }, [open, execute]);
  return <section aria-label="Importar horario con IA" className="grid min-w-0 gap-2 rounded-lg border p-3">
    <Button type="button" variant="outline" size="sm" className="justify-self-start" aria-expanded={open} onClick={() => setOpen(!open)}>
      {open ? "Cerrar importación con IA" : "Importar horario con IA"}
    </Button>
    {open && (status.loading ? <p role="status">Consultando disponibilidad…</p>
      : status.error ? <p role="alert" className="text-sm text-destructive">{status.error.message}</p>
      : status.data?.enabled ? <Editor config={status.data} view={view} onSnapshot={onSnapshot} />
      : <p role="status" className="text-sm text-uam-muted">El análisis con IA está desactivado o el proveedor aún no está disponible. Puedes seguir editando tu horario manualmente.</p>)}
  </section>;
}

const overlaps = (a: Fields, b: Fields) => a.day === b.day && Boolean(a.start && a.end && b.start && b.end && a.start < b.end && b.start < a.end);
const complete = (row: Fields) => Boolean(row.day && row.start && row.end && time.test(row.start) && time.test(row.end) && row.start < row.end);

function Editor({ config, view, onSnapshot }: { config: Status; view: Schedule; onSnapshot: (snapshot: Schedule) => void }) {
  const analysis = useApiRequest<Proposal>();
  const review = useApiRequest<{ view: Schedule; ticket: string }>();
  const confirmation = useApiRequest<Schedule>();
  const [file, setFile] = useState<File | null>(null);
  const [consent, setConsent] = useState(false);
  const [tableOnly, setTableOnly] = useState(false);
  const [proposal, setProposal] = useState<Proposal | null>(null);
  const [message, setMessage] = useState("");
  const manualRow = useRef(0);
  const fileInput = useRef<HTMLInputElement>(null);
  const proposalHeading = useRef<HTMLHeadingElement>(null);
  const hasProposal = Boolean(proposal);
  const hadProposal = useRef(false);
  useEffect(() => {
    if (hasProposal) proposalHeading.current?.focus();
    else if (hadProposal.current) fileInput.current?.focus();
    hadProposal.current = hasProposal;
  }, [hasProposal]);
  const busy = analysis.loading || review.loading || confirmation.loading;
  const saved = [
    ...view.classes.filter((row) => row.inEffect).map((row) => ({ ...row, description: "clase existente" })),
    ...view.availability.intervals.map((row) => ({ ...blank, ...row, description: "disponibilidad laboral" })),
  ];
  const needsCourse = view.enrollments.some((row) => row.active);
  const validations = (proposal?.blocks || []).map((row) => {
    const messages: string[] = [];
    if (!complete(row)) messages.push("Completa el día y las horas. El fin debe ser posterior al inicio.");
    if ((needsCourse || row.enrollmentId) && !view.enrollments.some((entry) => entry.active && entry.id === row.enrollmentId)) messages.push("Revisa la matrícula seleccionada.");
    const clashes = [...saved, ...(proposal?.blocks || []).filter((item) => item.id !== row.id).map((item) => ({ ...item, description: "otro bloque de la propuesta" }))];
    for (const item of clashes.filter((item) => complete(item) && overlaps(row, item))) {
      messages.push(`Coincide con ${item.description} de ${item.start} a ${item.end}.`);
    }
    return [...new Set(messages)];
  });
  const stale = Boolean(proposal && (proposal.revision !== view.revision || confirmation.error?.code === "SCHEDULE_REVISION_CONFLICT"));

  async function analyze(event: FormEvent) {
    event.preventDefault();
    if (!file || !consent || !tableOnly || busy) return;
    setMessage("");
    const parsed = await analysis.execute(async (signal) => {
      if (!/\.(pdf|jpe?g|png)$/i.test(file.name) || file.size > config.maxBytes || await validateCvSelection(file)) {
        throw new ApiError({ kind: "http", status: 400, message: "Selecciona un PDF, JPG, JPEG o PNG válido de hasta 5 MiB." });
      }
      const body = new FormData();
      body.set("file", file);
      body.set("consentVersion", config.consentVersion);
      body.set("consent", "true");
      body.set("scheduleOnly", "true");
      return apiClient.post<Proposal>(`${endpoint}/analyze`, body, { auth: "required", signal, timeoutMs: 60000 });
    });
    if (parsed) {
      setFile(null);
      setProposal(parsed);
    }
  }

  async function refreshProposal() {
    if (!proposal || busy) return;
    const updated = await review.execute((signal) => apiClient.post<{ view: Schedule; ticket: string }>(
      `${endpoint}/review`, { ticket: proposal.ticket }, { auth: "required", signal },
    ));
    if (updated) {
      confirmation.reset();
      onSnapshot(updated.view);
      setProposal({ ...proposal, revision: updated.view.revision, ticket: updated.ticket });
      setMessage("Horario actualizado. Revisa los conflictos y confirma la propuesta.");
    }
  }

  async function confirm() {
    if (!proposal || stale || busy || !proposal.blocks.length || validations.some((messages) => messages.length)) return;
    const blocks = proposal.blocks.map(({ day, start, end, title, enrollmentId, period }) => ({ day, start, end, title: title || null, enrollmentId, period }));
    const updated = await confirmation.execute((signal) => apiClient.post<Schedule>(
      `${endpoint}/confirm`, { ticket: proposal.ticket, blocks }, { auth: "required", signal },
    ));
    if (updated) {
      onSnapshot(updated);
      clear();
      setMessage("Bloques guardados en tu horario.");
    }
  }

  function clear() {
    setFile(null);
    setConsent(false);
    setTableOnly(false);
    setProposal(null);
    analysis.reset();
    review.reset();
    confirmation.reset();
  }

  const problem = analysis.error || review.error || confirmation.error;
  return <div className="grid gap-3">
    {message && <p role="status" className="text-sm text-primary">{message}</p>}
    {problem && <p role="alert" className="text-sm text-destructive">{problem.message}</p>}
    {!proposal ? <form className="grid gap-3" onSubmit={(event) => void analyze(event)}>
      <label className="grid min-w-0 gap-1 text-sm">Foto o PDF del horario
        <Input ref={fileInput} type="file" accept=".pdf,.jpg,.jpeg,.png" required disabled={busy} onChange={(event) => {
          setFile(event.target.files?.[0] ?? null);
          setConsent(false);
          setTableOnly(false);
        }} />
      </label>
      {file && <p className="wrap-anywhere text-sm">{file.name} · {file.name.split(".").at(-1)?.toUpperCase()} · {Math.ceil(file.size / 1024)} KiB</p>}
      <p className="text-sm text-uam-muted">Hasta {config.maxPages} páginas y 5 MiB. El análisis busca días, horas, asignaturas, carrera y período. Puede contener errores y debes revisar los bloques antes de guardarlos.</p>
      <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={tableOnly} onChange={(event) => setTableOnly(event.target.checked)} disabled={!file || busy} />
        Confirmo que el archivo muestra solo la tabla del horario. Preparé una copia sin nombres personales, CIF ni otros identificadores.</label>
      <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)} disabled={!file || busy} />
        Autorizo el envío de la imagen o de las páginas convertidas en imágenes a {config.provider} para este análisis.</label>
      <Button type="submit" size="sm" className="justify-self-start" disabled={!file || !consent || !tableOnly} loading={analysis.loading}>
        {analysis.error ? "Reintentar análisis" : "Analizar horario"}
      </Button>
    </form> : <>
      <h3 ref={proposalHeading} tabIndex={-1} className="font-semibold">Revisar propuesta</h3>
      <p className="text-sm text-uam-muted">Se agregarán los bloques que dejes en esta lista. Puedes corregirlos, quitar duplicados o añadir clases omitidas.</p>
      {stale && <div className="grid gap-2">
        <p role="alert" className="text-sm text-destructive">El horario cambió después del análisis. Actualiza la revisión antes de guardar.</p>
        <Button variant="outline" type="button" className="justify-self-start" loading={review.loading} onClick={() => void refreshProposal()}>Actualizar revisión</Button>
      </div>}
      {proposal.blocks.map((row, index) => <Block key={row.id} row={row} index={index} view={view} conflicts={validations[index] ?? []} busy={busy}
        change={(next) => setProposal({ ...proposal, blocks: proposal.blocks.map((item) => item.id === row.id ? { ...next, edited: true } : item) })}
        remove={() => setProposal({ ...proposal, blocks: proposal.blocks.filter((item) => item.id !== row.id) })} />)}
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" type="button" disabled={busy || proposal.blocks.length >= 40}
          onClick={() => setProposal({ ...proposal, blocks: [...proposal.blocks, { ...blank, id: `manual-${++manualRow.current}`, warnings: [], edited: true }] })}>Añadir bloque</Button>
        <Button variant="outline" type="button" disabled={busy} onClick={() => { clear(); setMessage("Propuesta descartada."); }}>Descartar propuesta</Button>
        <Button type="button" loading={confirmation.loading} disabled={busy || stale || !proposal.blocks.length || validations.some((messages) => messages.length)}
          onClick={() => void confirm()}>Guardar bloques confirmados</Button>
      </div>
    </>}
  </div>;
}

function Block({ row, index, view, conflicts, busy, change, remove }: {
  row: Row; index: number; view: Schedule; conflicts: string[]; busy: boolean;
  change: (row: Row) => void; remove: () => void;
}) {
  const id = useId();
  const course = view.enrollments.find((entry) => entry.active && entry.id === row.enrollmentId);
  return <fieldset disabled={busy} className="grid min-w-0 gap-2 rounded-md border p-2">
    <legend className="px-1 text-sm font-medium">Bloque {index + 1}{row.page ? ` · Página ${row.page}` : ""}{row.edited && " · Editado"}</legend>
    {row.detected && <p className="wrap-anywhere text-sm text-uam-muted">Detectado en el archivo · {[row.detected.day, row.detected.start, row.detected.end, row.detected.title, row.detected.program, row.detected.period].filter(Boolean).join(" · ") || "Campos sin reconocer"}</p>}
    {row.warnings.length > 0 && <ul className="list-disc ps-5 text-sm text-uam-muted">{row.warnings.map((warning) => <li key={warning}>{warning}</li>)}</ul>}
    <div className="grid min-w-0 gap-2 sm:grid-cols-3">
      <div className="grid gap-1 text-sm">
        <label htmlFor={id + "-day"}>Día</label>
        <select id={id + "-day"} className={fieldClass} value={row.day ?? ""} onChange={(event) => change({ ...row, day: Number(event.target.value) || null })}>
          <option value="">Por confirmar</option>{days.map((label, i) => <option key={label} value={i + 1}>{label}</option>)}
        </select>
      </div>
      <label className="grid gap-1 text-sm">Inicio<Input type="time" value={row.start ?? ""} onChange={(event) => change({ ...row, start: event.target.value || null })} /></label>
      <label className="grid gap-1 text-sm">Fin<Input type="time" value={row.end ?? ""} onChange={(event) => change({ ...row, end: event.target.value || null })} /></label>
    </div>
    <label className="grid gap-1 text-sm">Asignatura (opcional)<Input maxLength={120} value={row.title ?? ""} onChange={(event) => change({ ...row, title: event.target.value })} /></label>
    {(row.enrollmentId || view.enrollments.some((entry) => entry.active)) && <div className="grid gap-1 text-sm">
      <label htmlFor={id + "-enrollment"}>Matrícula</label>
      <select id={id + "-enrollment"} className={fieldClass} value={row.enrollmentId ?? ""} onChange={(event) => change({ ...row, enrollmentId: event.target.value || null, period: null })}>
        <option value="">Selecciona la carrera</option>{row.enrollmentId && !course && <option value={row.enrollmentId}>Matrícula anterior</option>}{view.enrollments.filter((item) => item.active).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
      </select>
    </div>}
    {course && course.periods.length > 0 && <div className="grid gap-1 text-sm">
      <label htmlFor={id + "-period"}>Período (opcional)</label>
      <select id={id + "-period"} className={fieldClass} value={row.period ?? ""} onChange={(event) => change({ ...row, period: event.target.value || null })}>
        <option value="">Sin período</option>{course.periods.map((period) => <option key={period}>{period}</option>)}
      </select>
    </div>}
    {conflicts.length > 0 && <ul className="list-disc ps-5 text-sm text-destructive" aria-live="polite">{conflicts.map((conflict) => <li key={conflict}>{conflict}</li>)}</ul>}
    <Button type="button" variant="outline" size="sm" className="justify-self-start" onClick={remove}>Quitar bloque {index + 1}</Button>
  </fieldset>;
}
