import { apiClient } from "@/lib/api";

export type Disclosure = { state: "DECLINED" } | { state: "DECLARED"; value: string };
export type PersonalValues = {
  identityNumber: string | null;
  passportNumber: string | null;
  originCountry: string | null;
  nationality: string | null;
  departmentCode: string | null;
  municipalityCode: string | null;
  maritalStatus: string | null;
  ethnicity: Disclosure | null;
  disability: Disclosure | null;
};
export type SensitiveField = "ethnicity" | "disability";
export type PersonalField = keyof PersonalValues;
export type Option = { code: string; name: string };
type Catalogs = {
  countries: Option[];
  departments: (Option & { municipalities: Option[] })[];
  maritalStatuses: Option[];
};
export type PersonalRecord = { revision: number; values: PersonalValues };
export type PersonalProfile = { enabled: false } | ({
  enabled: true;
  purposes: Record<SensitiveField, string | null>;
  catalogs: Catalogs;
} & PersonalRecord);

const endpoint = "/profile/student/personal-information";
export const loadPersonalProfile = (signal: AbortSignal) =>
  apiClient.get<PersonalProfile>(endpoint, { auth: "required", signal });
export const updatePersonalProfile = (revision: number, changes: Partial<PersonalValues>, signal: AbortSignal) =>
  apiClient.patch<PersonalRecord>(endpoint, { revision, changes }, { auth: "required", signal });

export const personalLabels: Record<PersonalField, string> = {
  identityNumber: "Cédula de identidad",
  passportNumber: "Pasaporte",
  originCountry: "País de procedencia",
  nationality: "Nacionalidad declarada",
  departmentCode: "Departamento o región de procedencia",
  municipalityCode: "Municipio de procedencia",
  maritalStatus: "Estado civil",
  ethnicity: "Etnicidad",
  disability: "Discapacidad",
};
export const foreignNationality = (value: string | null) => value !== null && value !== "NI";

export function profileChanges(previous: PersonalValues, values: PersonalValues) {
  return Object.fromEntries((Object.keys(personalLabels) as PersonalField[])
    .filter(field => JSON.stringify(previous[field]) !== JSON.stringify(values[field]))
    .map(field => [field, values[field]])) as Partial<PersonalValues>;
}

export function validatePersonalDraft(values: PersonalValues, catalogs: Catalogs): { field: PersonalField; message: string } | null {
  if (values.departmentCode && values.originCountry !== "NI") {
    return { field: "departmentCode", message: "Retira el departamento y el municipio anteriores para cambiar el país de procedencia." };
  }
  const department = catalogs.departments.find(option => option.code === values.departmentCode);
  if (values.municipalityCode && !department?.municipalities.some(option => option.code === values.municipalityCode)) {
    return { field: "municipalityCode", message: "Selecciona un municipio del departamento indicado o retira el municipio anterior." };
  }
  if (foreignNationality(values.nationality) && !values.passportNumber) {
    return { field: "passportNumber", message: "Indica tu pasaporte para la nacionalidad extranjera declarada." };
  }
  if (!foreignNationality(values.nationality) && values.passportNumber) {
    return { field: "passportNumber", message: "Retira el pasaporte guardado o indica una nacionalidad extranjera." };
  }
  for (const field of ["identityNumber", "passportNumber"] as const) {
    if (values[field] && !/^[A-Za-z0-9][A-Za-z0-9. /-]{2,39}$/.test(values[field])) {
      return { field, message: "Usa entre 3 y 40 letras, números y separadores válidos." };
    }
  }
  for (const field of ["ethnicity", "disability"] as const) {
    const value = values[field];
    if (value?.state === "DECLARED" && !value.value.trim()) {
      return { field, message: `Completa el dato de ${personalLabels[field].toLowerCase()} o elige no declararlo.` };
    }
  }
  return null;
}
