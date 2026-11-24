"use client";

import { useId } from "react";
import { Input } from "@/components/ui/input";
import { personalLabels, type Disclosure, type SensitiveField } from "./personal-profile-api";

export function DisclosureInput({ name, value, purpose, invalid, onChange, selectClassName = "participant-select min-w-0 max-w-full" }: {
  name: SensitiveField;
  value: Disclosure | null;
  purpose: string | null;
  invalid: boolean;
  onChange: (value: Disclosure | null) => void;
  selectClassName?: string;
}) {
  const id = useId();
  const fieldStyle = "grid min-w-0 gap-1.5 text-sm font-medium";
  return <div className="grid min-w-0 gap-2">
    <label className={fieldStyle}>{personalLabels[name]}
      <select name={name} className={selectClassName} value={value?.state ?? ""}
        aria-describedby={id} aria-invalid={invalid || undefined}
        onChange={event => onChange(event.target.value === "DECLARED" ? { state: "DECLARED", value: "" }
          : event.target.value === "DECLINED" ? { state: "DECLINED" } : null)}>
        <option value="">Sin responder</option>
        <option value="DECLINED">Prefiero no declarar</option>
        {(purpose || value?.state === "DECLARED") && <option value="DECLARED" disabled={!purpose}>Deseo declarar</option>}
      </select>
    </label>
    <p id={id} className="text-xs text-uam-muted">
      Opcional. {purpose ?? "La declaración se habilitará cuando exista una finalidad institucional aprobada."}
    </p>
    {value?.state === "DECLARED" && <label className={fieldStyle}>
      {personalLabels[name]} declarada
      <Input value={value.value} readOnly={!purpose} maxLength={120} autoComplete="off" spellCheck={false} aria-invalid={invalid || undefined}
        aria-describedby={id} onChange={event => onChange({ state: "DECLARED", value: event.target.value })} />
    </label>}
  </div>;
}
