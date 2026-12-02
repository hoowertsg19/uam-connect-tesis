"use client";

import { useRef, useState, type FormEvent } from "react";
import { Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NICARAGUA_DEPARTMENTS } from "@/features/auth/utils/validation";
import { useApiRequest } from "@/hooks/use-api-request";
import { languageLabels, levelLabels, saveStudentProfile, type StudentProfile } from "./student-profile-api";

const availabilityOptions = ["Inmediata", "En 2 semanas", "En 1 mes", "Flexible"];
const field = "grid min-w-0 gap-1.5 text-sm font-medium";
const control = "participant-select min-w-0 max-w-full";

export function ProfileEditor({ profile, onSaved }: { profile: StudentProfile; onSaved: (value: StudentProfile) => void }) {
  const [saved, setSaved] = useState(false);
  const request = useApiRequest<StudentProfile>();
  const pending = useRef(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending.current) return;
    const form = new FormData(event.currentTarget);
    const text = (name: string) => String(form.get(name) ?? "").trim();
    const languages = Object.keys(languageLabels).flatMap((language) => {
      const level = text(language);
      return level ? [{ language, level }] : [];
    });
    pending.current = true;
    setSaved(false);
    try {
      const result = await request.execute((signal) => saveStudentProfile({
        experience: text("summary"), preferredCity: text("city"), availability: text("availability"),
        skills: text("skills").split(",").map((value) => value.trim()).filter(Boolean), languages,
      }, signal));
      if (result) {
        onSaved(result);
        setSaved(true);
      }
    } finally {
      pending.current = false;
    }
  }

  return <form onSubmit={submit} className="grid min-w-0 gap-4">
    <label className={field}>Resumen profesional
      <textarea name="summary" rows={4} className={control} defaultValue={profile.experience ?? ""} />
    </label>
    <div className="grid min-w-0 gap-3 @xl:grid-cols-2">
      <label className={field}>Departamento
        <select name="city" className={control} defaultValue={profile.preferredCity ?? ""}>
          <option value="">Sin especificar</option>
          {[...new Set([...(profile.preferredCity ? [profile.preferredCity] : []), ...NICARAGUA_DEPARTMENTS])].map((item) => <option key={item}>{item}</option>)}
        </select>
      </label>
      <label className={field}>Disponibilidad
        <select name="availability" className={control} defaultValue={profile.availability ?? ""}>
          <option value="">Sin especificar</option>
          {[...new Set([...(profile.availability ? [profile.availability] : []), ...availabilityOptions])].map((item) => <option key={item}>{item}</option>)}
        </select>
      </label>
    </div>
    <label className={field}>Habilidades
      <Input name="skills" defaultValue={profile.skills.join(", ")} aria-describedby="skill-hint" />
      <span id="skill-hint" className="text-xs text-uam-muted">Separa las habilidades con comas.</span>
    </label>
    <fieldset className="grid min-w-0 gap-3 rounded-xl border bg-uam-page p-3 @xl:grid-cols-2">
      <legend className="px-1 text-sm font-semibold">Idiomas y niveles</legend>
      {Object.entries(languageLabels).map(([code, label]) => <label key={code} className={field}>
        {label}
        <select name={code} className={control} defaultValue={profile.languages.find(({ language }) => language === code)?.level ?? ""}>
          <option value="">Sin especificar</option>
          {Object.entries(levelLabels).map(([value, level]) => <option key={value} value={value}>{level}</option>)}
        </select>
      </label>)}
    </fieldset>
    {request.error && <p role="alert" className="text-sm text-destructive">{request.error.message}</p>}
    {saved && <p role="status" className="text-sm font-medium text-primary">Perfil actualizado correctamente.</p>}
    <div className="campus-form-footer">
      <Button type="submit" loading={request.loading} className="sm:whitespace-normal">
        {!request.loading && <Save aria-hidden="true" />} Guardar cambios
      </Button>
    </div>
  </form>;
}
