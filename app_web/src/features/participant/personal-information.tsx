"use client";

import { useId, useRef, useState, type FormEvent } from "react";
import { ChevronDown, LockKeyhole } from "lucide-react";
import { ParticipantContentLoading } from "@/components/layout/participant-workspace";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useApiRequest } from "@/hooks/use-api-request";
import { Resource } from "./dashboard-panels";
import { useDashboardResource } from "./use-dashboard-resource";
import { DisclosureInput } from "./personal-disclosure-input";
import {
  foreignNationality, loadPersonalProfile, personalLabels, profileChanges,
  updatePersonalProfile, validatePersonalDraft, type Option,
  type PersonalField, type PersonalProfile, type PersonalRecord, type PersonalValues,
} from "./personal-profile-api";

const fieldStyle = "grid min-w-0 gap-1.5 text-sm font-medium";
const selectStyle = "participant-select min-w-0 max-w-full";

export function PersonalInformation() {
  const [opened, setOpened] = useState(false);
  const id = useId();
  return <section aria-labelledby={id} className="grid min-w-0 gap-2">
    <h2 id={id} className="campus-section-title campus-label-icon"><LockKeyhole aria-hidden="true" /> Información personal</h2>
    <p className="text-sm text-uam-muted">Consulta y actualiza tus datos privados. Las empresas solo reciben los datos del perfil profesional autorizados.</p>
    <details className="campus-disclosure" onToggle={event => { if (event.currentTarget.open) setOpened(true); }}>
      <summary className="campus-disclosure-heading rounded-sm text-sm">
        <span>Consultar y editar información personal</span><ChevronDown aria-hidden="true" />
      </summary>
      {opened && <PersonalInformationResource />}
    </details>
  </section>;
}

function PersonalInformationResource() {
  const resource = useDashboardResource(loadPersonalProfile);
  return <div className="pt-4">
    <Resource {...resource} title="la información personal" pending={<ParticipantContentLoading title="Cargando la información personal" />}>
      {profile => profile.enabled
        ? <PersonalInformationForm key={profile.revision} profile={profile} reload={() => void resource.reload()} />
        : <p role="status" className="text-sm text-uam-muted">La información personal privada está desactivada.</p>}
    </Resource>
  </div>;
}

function PersonalInformationForm({ profile, reload }: { profile: Extract<PersonalProfile, { enabled: true }>; reload: () => void }) {
  const prefix = useId();
  const [record, setRecord] = useState<PersonalRecord>(profile);
  const [draft, setDraft] = useState(profile.values);
  const [showDocuments, setShowDocuments] = useState(false);
  const [review, setReview] = useState(false);
  const [saved, setSaved] = useState(false);
  const [validation, setValidation] = useState<ReturnType<typeof validatePersonalDraft>>(null);
  const request = useApiRequest<PersonalRecord>();
  const pending = useRef(false);
  const form = useRef<HTMLFormElement>(null);
  const conflict = request.error?.code === "PERSONAL_PROFILE_CONFLICT";
  const normalized = { ...draft, identityNumber: draft.identityNumber?.trim() || null, passportNumber: draft.passportNumber?.trim() || null };
  const changes = profileChanges(record.values, normalized);
  const replacements = (Object.keys(changes) as PersonalField[]).filter(field => record.values[field] !== null);
  const department = profile.catalogs.departments.find(item => item.code === draft.departmentCode);
  const municipalities = department?.municipalities ?? [];
  const existingMunicipality = profile.catalogs.departments.flatMap(item => item.municipalities)
    .find(item => item.code === draft.municipalityCode);
  const compatibleMunicipalities = existingMunicipality && !municipalities.some(item => item.code === existingMunicipality.code)
    ? [...municipalities, { ...existingMunicipality, name: `${existingMunicipality.name} (selección anterior)` }]
    : municipalities;

  function update<K extends PersonalField>(field: K, value: PersonalValues[K]) {
    setDraft(previous => ({ ...previous, [field]: value }));
    setValidation(null);
    setSaved(false);
    setReview(false);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending.current || conflict || !Object.keys(changes).length) return;
    const issue = validatePersonalDraft(normalized, profile.catalogs);
    setValidation(issue);
    if (issue) {
      const input = form.current?.elements.namedItem(issue.field);
      if (input instanceof HTMLElement) input.focus();
      return;
    }
    if (replacements.length && !review) {
      setReview(true);
      return;
    }
    pending.current = true;
    try {
      const result = await request.execute(signal => updatePersonalProfile(record.revision, changes, signal));
      if (result) {
        setRecord(result);
        setDraft(result.values);
        setShowDocuments(false);
        setSaved(true);
      }
    } finally {
      pending.current = false;
      setReview(false);
    }
  }

  const select = (field: "originCountry" | "nationality" | "departmentCode" | "municipalityCode" | "maritalStatus",
    options: Option[], hint?: string) => <label className={fieldStyle}>
    {personalLabels[field]}
    <select name={field} className={selectStyle} value={draft[field] ?? ""}
      aria-invalid={validation?.field === field || undefined}
      aria-describedby={[hint && `${prefix}-${field}`, validation?.field === field && `${prefix}-error`].filter(Boolean).join(" ") || undefined}
      onChange={event => update(field, event.target.value || null)}>
      <option value="">Sin indicar</option>
      {options.map(option => <option key={option.code} value={option.code}>{option.name}</option>)}
    </select>
    {hint && <span id={`${prefix}-${field}`} className="text-xs font-normal text-uam-muted">{hint}</span>}
  </label>;

  const document = (field: "identityNumber" | "passportNumber", hint?: string) => <label className={fieldStyle}>
    {personalLabels[field]}
    <Input name={field} type={showDocuments ? "text" : "password"} autoComplete="off" spellCheck={false} maxLength={40}
      value={draft[field] ?? ""} onChange={event => update(field, event.target.value || null)}
      aria-required={field === "passportNumber" && foreignNationality(draft.nationality)}
      aria-invalid={validation?.field === field || undefined}
      aria-describedby={[hint && `${prefix}-${field}`, validation?.field === field && `${prefix}-error`].filter(Boolean).join(" ") || undefined} />
    {hint && <span id={`${prefix}-${field}`} className="text-xs font-normal text-uam-muted">{hint}</span>}
  </label>;

  return <form ref={form} onSubmit={submit} className="grid min-w-0 gap-4" aria-label="Editar información personal">
    <fieldset disabled={request.loading} className="grid min-w-0 gap-3">
      <legend className="mb-2 text-sm font-semibold">Procedencia e identificación</legend>
      {select("originCountry", profile.catalogs.countries, "Indica el país del que procedes. La nacionalidad y la preferencia laboral se registran por separado.")}
      {(draft.originCountry === "NI" || draft.departmentCode || draft.municipalityCode) &&
        select("departmentCode", draft.originCountry === "NI" ? profile.catalogs.departments : (department ? [department] : []),
          draft.originCountry !== "NI" ? "Retira los datos de procedencia de Nicaragua para confirmar el nuevo país." : undefined)}
      {(draft.departmentCode || draft.municipalityCode) && select("municipalityCode", compatibleMunicipalities)}
      {select("nationality", profile.catalogs.countries, "Selección independiente del país de procedencia. La nacionalidad indicada es una declaración personal.")}
      {select("maritalStatus", profile.catalogs.maritalStatuses)}
      {document("identityNumber", "Opcional. Usa el formato de tu documento, incluidos los ceros iniciales.")}
      {(foreignNationality(draft.nationality) || draft.passportNumber) && document("passportNumber", foreignNationality(draft.nationality)
        ? "Requerido para la nacionalidad extranjera declarada."
        : "Retira este pasaporte para guardar el cambio de nacionalidad.")}
      <Button type="button" variant="outline" size="sm" aria-pressed={showDocuments} className="justify-self-start"
        onClick={() => setShowDocuments(value => !value)}>{showDocuments ? "Ocultar documentos" : "Mostrar documentos"}</Button>
    </fieldset>
    <fieldset disabled={request.loading} className="grid min-w-0 gap-3">
      <legend className="mb-2 text-sm font-semibold">Datos opcionales</legend>
      {(["ethnicity", "disability"] as const).map(field => <DisclosureInput key={field}
        name={field} value={draft[field]} purpose={profile.purposes[field]}
        invalid={validation?.field === field} onChange={value => update(field, value)} />)}
    </fieldset>
    {validation && <p id={`${prefix}-error`} role="alert" className="text-sm text-destructive">{validation.message}</p>}
    {request.error && <p role="alert" className="text-sm text-destructive">{request.error.message}</p>}
    {saved && <p role="status" className="text-sm text-primary">Información personal guardada.</p>}
    {review && <p role="status" className="rounded-lg border p-3 text-sm">Vas a retirar o sustituir datos guardados en {replacements.map(field => personalLabels[field].toLowerCase()).join(", ")}. Confirma después de revisar los cambios.</p>}
    <div className="flex flex-wrap gap-2">
      <Button type="submit" loading={request.loading} disabled={conflict || !Object.keys(changes).length}>
        {review ? "Confirmar cambios" : replacements.length ? "Revisar cambios" : "Guardar información"}
      </Button>
      {review && <Button type="button" variant="outline" onClick={() => setReview(false)}>Volver al formulario</Button>}
      {conflict && <Button type="button" variant="outline" className="whitespace-normal" onClick={reload}>Descartar borrador y cargar la versión vigente</Button>}
    </div>
  </form>;
}
