"use client";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const academicLevels = [
  ["SECONDARY", "Secundaria"],
  ["HIGHER_TECHNICAL", "Técnico superior"],
  ["UNIVERSITY_IN_PROGRESS", "Universitario en curso"],
  ["BACHELOR_ENGINEERING", "Licenciatura / Ingeniería"],
  ["SPECIALIZATION", "Especialización"],
  ["MASTERS", "Maestría"],
  ["DOCTORATE", "Doctorado"],
  ["OTHER", "Otro"],
] as const;

interface AcademicLevelFieldProps {
  id: string;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  required?: boolean;
}

export function AcademicLevelField({ id, value, onChange, disabled, required }: AcademicLevelFieldProps) {
  return <div className="grid gap-1.5">
    <Label htmlFor={id}>Nivel académico</Label>
    <select id={id} value={value} onChange={event => onChange(event.target.value)}
      className="company-select w-full" disabled={disabled} required={required}>
      <option value="">Selecciona un nivel</option>
      {academicLevels.map(([code, label]) => <option key={code} value={code}>{label}</option>)}
    </select>
  </div>;
}

export function RecruiterJobTitleField({ id, value, onChange, disabled, required }: AcademicLevelFieldProps) {
  return <div className="grid gap-1.5">
    <Label htmlFor={id}>Cargo del reclutador</Label>
    <Input id={id} value={value} autoComplete="organization-title" maxLength={100}
      disabled={disabled} required={required} onChange={event => onChange(event.target.value)} />
  </div>;
}

export const isRecruiterJobTitle = (value: string) => {
  const normalized = value.trim().replace(/\s+/gu, " ");
  return !/[\p{Cc}\p{Cf}]/u.test(value) && normalized.length >= 2 && normalized.length <= 100;
};

interface CorporatePhoneFieldsProps {
  id: string;
  phone: string;
  extension: string;
  onPhoneChange: (value: string) => void;
  onExtensionChange: (value: string) => void;
  disabled?: boolean;
  required?: boolean;
}

export function CorporatePhoneFields({ id, phone, extension, onPhoneChange, onExtensionChange,
  disabled, required }: CorporatePhoneFieldsProps) {
  const extensionId = id + "-extension";
  return <div className="grid grid-cols-[minmax(0,1fr)_minmax(5.75rem,0.36fr)] items-end gap-2 sm:gap-3">
    <div className="grid gap-1.5">
      <Label htmlFor={id}>Teléfono corporativo</Label>
      <Input id={id} type="tel" autoComplete="section-company tel" value={phone} maxLength={20}
        placeholder="+505 22550000" disabled={disabled} required={required}
        onChange={event => onPhoneChange(event.target.value)} />
    </div>
    <div className="grid gap-1.5">
      <Label htmlFor={extensionId}>Extensión</Label>
      <Input id={extensionId} type="text" inputMode="numeric" pattern="[0-9]{1,10}" maxLength={10}
        placeholder="Opcional" disabled={disabled} value={extension}
        onChange={event => onExtensionChange(event.target.value)} />
    </div>
  </div>;
}

export const isCompanyPhone = (value: string) =>
  /^\+?[0-9 ().-]{1,20}$/.test(value.trim()) && /^\d{7,15}$/.test(value.replace(/\D/g, ""));
export const isPhoneExtension = (value: string) => /^(?:[0-9]{1,10})?$/.test(value.trim());
