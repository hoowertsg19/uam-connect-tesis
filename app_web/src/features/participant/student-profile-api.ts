import { CV_ACCEPT, validateCvSelection, type CvMetadata } from "@/lib/cv-file";
import { apiClient } from "@/lib/api";
import type { ParticipantProfile } from "./dashboard-api";

export const PROFILE_PATH = "/student-profile";
const endpoint = "/profile/student";
const entries = `${endpoint}/experience-projects`;

export const entryTypes = {
  ACADEMIC_PROJECT: "Proyecto académico", INTERNSHIP: "Pasantía", VOLUNTEERING: "Voluntariado",
  PRACTICE: "Práctica", RESEARCH: "Investigación", WORK: "Trabajo", OTHER: "Otro",
} as const;
export const languageLabels = { SPANISH: "Español", ENGLISH: "Inglés", FRENCH: "Francés", PORTUGUESE: "Portugués", MANDARIN: "Mandarín" } as const;
export const levelLabels = { BASIC: "Básico", INTERMEDIATE: "Intermedio", ADVANCED: "Avanzado", NATIVE: "Nativo" } as const;

export interface ProfileLanguage {
  language: string;
  level: string;
  label?: string;
  levelLabel?: string;
}

export interface ProfileEntryInput {
  type: keyof typeof entryTypes;
  title: string;
  organization: string;
  startDate: string;
  endDate: string | null;
  isCurrent: boolean;
  description: string;
  skills: string[];
  projectUrl: string | null;
  location: string | null;
}
export interface ProfileEntry extends ProfileEntryInput { id: string }

interface ProfileResponse extends ParticipantProfile {
  cvDocument?: CvMetadata | null;
  currentCvDocumentId?: string | null;
  personalInformationEnabled?: boolean;
  academicEnrollmentsEnabled?: boolean;
  experience: string | null;
  languages: ProfileLanguage[];
  experienceProjects: ProfileEntry[];
}
export type StudentProfile = Omit<ProfileResponse, "cvUrl"> & { hasCv: boolean };

function toProfile({ cvUrl, ...profile }: ProfileResponse): StudentProfile {
  return { ...profile, hasCv: Boolean(cvUrl || profile.cvDocument) };
}

export async function loadStudentProfile(signal: AbortSignal) {
  return toProfile(await apiClient.get<ProfileResponse>(endpoint, { auth: "required", signal }));
}

export async function saveStudentProfile(values: {
  experience: string; preferredCity: string; availability: string; skills: string[]; languages: ProfileLanguage[];
}, signal: AbortSignal) {
  const { experience, preferredCity, availability, skills, languages } = values;
  return toProfile(await apiClient.patch<ProfileResponse>(endpoint, {
    experience, preferredCity, availability, skills, languages: languages.map(({ language, level }) => ({ language, level })),
  }, { auth: "required", signal }));
}

export async function saveProfileEntry(id: string | undefined, payload: ProfileEntryInput, signal: AbortSignal) {
  return id
    ? apiClient.put<{ experienceProject: ProfileEntry }>(`${entries}/${encodeURIComponent(id)}`, payload, { auth: "required", signal })
    : apiClient.post<{ experienceProject: ProfileEntry }>(entries, payload, { auth: "required", signal });
}

export function removeProfileEntry(id: string, signal: AbortSignal) {
  return apiClient.delete<{ id: string }>(`${entries}/${encodeURIComponent(id)}`, { auth: "required", signal });
}

export const fileRules = {
  cv: { max: 5, accept: CV_ACCEPT },
  photo: { max: 2, accept: "image/png,image/jpeg,image/jpg" },
};

export async function validateProfileFile(file: File, kind: keyof typeof fileRules) {
  const { max } = fileRules[kind];
  if (!file.size || file.size > max * 1024 * 1024) return `Selecciona un archivo de hasta ${max} MB.`;
  if (kind === "cv") return validateCvSelection(file);
  const bytes = new Uint8Array(await file.slice(0, 8).arrayBuffer());
  const png = file.type === "image/png" && [137, 80, 78, 71, 13, 10, 26, 10].every((byte, i) => bytes[i] === byte);
  const jpeg = /^image\/jpe?g$/.test(file.type) && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255;
  if (!png && !jpeg) return "Selecciona una imagen PNG o JPEG válida.";
  return null;
}

export async function uploadCv(file: File, replace: boolean, signal: AbortSignal) {
  const body = new FormData();
  body.set("cv", file);
  const options = { auth: "required", signal } as const;
  return toProfile(await (replace
    ? apiClient.patch<ProfileResponse>(`${endpoint}/cv`, body, options)
    : apiClient.post<ProfileResponse>(`${endpoint}/cv`, body, options)));
}

export function uploadPhoto(file: File, signal: AbortSignal) {
  const body = new FormData();
  body.set("image", file);
  return apiClient.post<{ profilePictureUrl: string }>(`${endpoint}/picture`, body, { auth: "required", signal });
}

export function downloadCv(signal: AbortSignal) {
  return apiClient.getPrivateCv(`${endpoint}/cv/download`, signal);
}

export async function removeCv(signal: AbortSignal) {
  return toProfile(await apiClient.delete<ProfileResponse>(`${endpoint}/cv`, { auth: "required", signal }));
}

export function profileLink(value: string | null) {
  if (!value) return null;
  try {
    const url = new URL(value);
    return ["https:", "http:"].includes(url.protocol) && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}
