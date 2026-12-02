"use client";

import { useId, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EmptyState } from "@/components/shared/empty-state";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { useApiRequest } from "@/hooks/use-api-request";
import { entryTypes, PROFILE_PATH, profileLink, removeProfileEntry, saveProfileEntry, type ProfileEntry, type ProfileEntryInput } from "./student-profile-api";

export const EXPERIENCE_PATH = `${PROFILE_PATH}/experience`;
const field = "grid min-w-0 gap-1.5 text-sm font-medium";
const control = "participant-select min-w-0 max-w-full";
type Errors = Partial<Record<keyof ProfileEntryInput, string>>;

export function entryPayload(form: FormData) {
  const text = (name: string) => String(form.get(name) ?? "").trim();
  const skills = [...new Map(text("skills").split(",").map((item) => item.trim()).filter(Boolean).map((item) => [item.toLowerCase(), item])).values()];
  const current = form.has("isCurrent");
  const input: ProfileEntryInput = {
    type: text("type") as ProfileEntryInput["type"], title: text("title"), organization: text("organization"),
    startDate: text("startDate"), endDate: current ? null : text("endDate") || null,
    isCurrent: current, description: text("description"), skills, projectUrl: text("projectUrl") || null,
    location: text("location") || null,
  };
  const errors: Errors = {};
  if (!Object.hasOwn(entryTypes, input.type)) errors.type = "Selecciona un tipo válido.";
  for (const key of ["title", "organization", "description"] as const) {
    if (!input[key]) errors[key] = "Este campo es obligatorio.";
  }
  if (!input.startDate || !Number.isFinite(Date.parse(input.startDate))) errors.startDate = "Selecciona una fecha de inicio válida.";
  if (input.endDate && (!Number.isFinite(Date.parse(input.endDate)) || input.endDate < input.startDate)) errors.endDate = "La fecha final debe ser igual o posterior al inicio.";
  if (input.projectUrl && !profileLink(input.projectUrl)) errors.projectUrl = "Introduce un enlace válido con http:// o https://.";
  if (skills.length > 12 || skills.some((item) => item.length > 40)) errors.skills = "Agrega hasta 12 habilidades de hasta 40 caracteres cada una.";
  return { input, errors };
}

export function ProfileEntryEditor({ entry, project, onSaved }: {
  entry?: ProfileEntry; project: boolean; onSaved: (entry: ProfileEntry) => void;
}) {
  const [current, setCurrent] = useState(entry?.isCurrent ?? false);
  const [errors, setErrors] = useState<Errors>({});
  const formId = useId();
  const request = useApiRequest<{ experienceProject: ProfileEntry }>();
  const pending = useRef(false);

  function fieldError(key: keyof ProfileEntryInput) {
    return errors[key] && <span id={`${formId}-${key}`} className="text-sm text-destructive">{errors[key]}</span>;
  }

  function attributes(key: keyof ProfileEntryInput) {
    return {
      name: key,
      "aria-labelledby": `${formId}-label-${key}`,
      "aria-invalid": Boolean(errors[key]),
      "aria-describedby": errors[key] ? `${formId}-${key}` : undefined,
    };
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending.current) return;
    const form = event.currentTarget;
    const { input, errors } = entryPayload(new FormData(form));
    setErrors(errors);
    const invalid = Object.keys(errors)[0];
    if (invalid) {
      const element = form.elements.namedItem(invalid);
      if (element instanceof HTMLElement) requestAnimationFrame(() => element.focus());
      return;
    }
    pending.current = true;
    const result = await request.execute((signal) => saveProfileEntry(entry?.id, input, signal));
    if (result) onSaved(result.experienceProject);
    else pending.current = false;
  }

  return <form noValidate onSubmit={submit} className="grid min-w-0 gap-4">
    <label className={field}><span id={`${formId}-label-type`}>Tipo</span>
      <select {...attributes("type")} className={control} defaultValue={entry?.type ?? (project ? "ACADEMIC_PROJECT" : "WORK")}>
        {Object.entries(entryTypes).map(([value, text]) => <option key={value} value={value}>{text}</option>)}
      </select>
      {fieldError("type")}
    </label>
    <label className={field}><span id={`${formId}-label-title`}>Título</span>
      <Input {...attributes("title")} required maxLength={120} defaultValue={entry?.title} />{fieldError("title")}
    </label>
    <label className={field}><span id={`${formId}-label-organization`}>Organización o institución</span>
      <Input {...attributes("organization")} required maxLength={120} defaultValue={entry?.organization} />{fieldError("organization")}
    </label>
    <div className="grid min-w-0 gap-3 @xl:grid-cols-2">
      <label className={field}><span id={`${formId}-label-startDate`}>Fecha de inicio</span>
        <Input type="date" className="min-w-0" {...attributes("startDate")} required defaultValue={entry?.startDate.slice(0, 10)} />{fieldError("startDate")}
      </label>
      <label className={field}><span id={`${formId}-label-endDate`}>Fecha de finalización</span>
        <Input type="date" className="min-w-0" {...attributes("endDate")} disabled={current} defaultValue={entry?.endDate?.slice(0, 10)} />{fieldError("endDate")}
      </label>
    </div>
    <label className="flex items-start gap-2 text-sm">
      <input type="checkbox" name="isCurrent" className="mt-1 size-4 shrink-0 accent-primary" checked={current} onChange={(event) => setCurrent(event.currentTarget.checked)} />
      Continúa actualmente
    </label>
    <label className={field}><span id={`${formId}-label-description`}>Descripción</span>
      <textarea {...attributes("description")} className={control} required rows={4} maxLength={1000} defaultValue={entry?.description} />{fieldError("description")}
    </label>
    <label className={field}><span id={`${formId}-label-skills`}>Habilidades o tecnologías</span>
      <Input {...attributes("skills")} defaultValue={entry?.skills.join(", ")} placeholder="Separadas por comas" />{fieldError("skills")}
    </label>
    <label className={field}><span id={`${formId}-label-projectUrl`}>Enlace</span>
      <Input type="url" {...attributes("projectUrl")} maxLength={500} defaultValue={entry?.projectUrl ?? ""} />{fieldError("projectUrl")}
    </label>
    <label className={field}>Ubicación o modalidad
      <Input name="location" maxLength={120} defaultValue={entry?.location ?? ""} />
    </label>
    {request.error && <p role="alert" className="text-sm text-destructive">{request.error.message}</p>}
    <div className="campus-form-footer">
      <Button type="submit" loading={request.loading} disabled={Boolean(request.data)} className="sm:whitespace-normal">Guardar registro</Button>
      <Button asChild variant="secondary" className="sm:whitespace-normal"><Link href={EXPERIENCE_PATH}>Cancelar</Link></Button>
    </div>
  </form>;
}

const month = new Intl.DateTimeFormat("es", { month: "short", year: "numeric", timeZone: "UTC" });

export function ProfileEntries({ entries, onRemove }: { entries: ProfileEntry[]; onRemove: (id: string) => void }) {
  if (!entries.length) return <EmptyState className="campus-section-empty" title="Aún no tienes experiencias ni proyectos"
    description="Agrega un proyecto académico o una experiencia laboral para mostrar lo que has hecho." />;
  return <ul className="grid gap-3">
    {entries.map((entry) => {
      const href = profileLink(entry.projectUrl);
      const period = [month.format(new Date(entry.startDate)), entry.isCurrent ? "Actual" : entry.endDate && month.format(new Date(entry.endDate))].filter(Boolean).join(" – ");
      return <li key={entry.id} className="campus-panel grid min-w-0 gap-3 @2xl:grid-cols-[minmax(0,1fr)_auto]">
        <div className="grid min-w-0 gap-1">
          <h2 className="font-semibold">{entry.title}</h2>
          <div className="flex flex-wrap items-center gap-2">
            <span className="campus-status">{entryTypes[entry.type]}</span>
            <p className="text-sm text-uam-muted">{entry.organization} · {period}</p>
          </div>
          <p className="whitespace-pre-line text-sm text-uam-muted">{entry.description}</p>
          {entry.location && <p className="text-sm text-uam-muted">{entry.location}</p>}
          {!!entry.skills.length && <p className="text-sm text-uam-muted">{entry.skills.join(" · ")}</p>}
          {href && <a href={href} className="justify-self-start text-sm text-primary underline" target="_blank" rel="noopener noreferrer">Abrir enlace del proyecto</a>}
        </div>
        <div className="flex flex-wrap items-start gap-2">
          <Button asChild variant="secondary" size="sm"><Link href={`${EXPERIENCE_PATH}?entry=${encodeURIComponent(entry.id)}`} aria-label={`Editar ${entry.title}`}>Editar</Link></Button>
          <DeleteProfileEntry entry={entry} onRemove={onRemove} />
        </div>
      </li>;
    })}
  </ul>;
}

function DeleteProfileEntry({ entry, onRemove }: { entry: ProfileEntry; onRemove: (id: string) => void }) {
  const request = useApiRequest<{ id: string }>();
  const [open, setOpen] = useState(false);
  const pending = useRef(false);
  const cancel = useRef<HTMLButtonElement>(null);

  async function remove() {
    if (pending.current) return;
    pending.current = true;
    try {
      const result = await request.execute((signal) => removeProfileEntry(entry.id, signal));
      if (result) {
        setOpen(false);
        onRemove(result.id);
      }
    } finally {
      pending.current = false;
    }
  }

  return <Dialog open={open} onOpenChange={(value) => {
    if (pending.current) return;
    request.reset();
    setOpen(value);
  }}>
    <DialogTrigger asChild><Button variant="secondary" size="sm" aria-label={`Eliminar ${entry.title}`}>Eliminar</Button></DialogTrigger>
    <DialogContent className="campus-overlay wrap-anywhere" onOpenAutoFocus={(event) => {
      if (cancel.current) { event.preventDefault(); cancel.current.focus(); }
    }}>
      <DialogHeader>
        <DialogTitle>¿Eliminar este registro?</DialogTitle>
        <DialogDescription>Se eliminará «{entry.title}» de tu perfil.</DialogDescription>
      </DialogHeader>
      {request.error && <p role="alert" className="text-sm text-destructive">{request.error.message}</p>}
      <div className="flex flex-wrap gap-2">
        <Button asChild variant="secondary">
          <button ref={cancel} type="button" disabled={request.loading} onClick={() => setOpen(false)}>Cancelar</button>
        </Button>
        <Button variant="destructive" loading={request.loading} className="sm:whitespace-normal" onClick={() => void remove()}>Confirmar eliminación</Button>
      </div>
    </DialogContent>
  </Dialog>;
}
