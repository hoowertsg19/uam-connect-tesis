import type { CompanyJobApplicationItem } from "./applicants-api";

export const MAX_COMPARED_CANDIDATES = 3;

export function candidateDisplayName(item: CompanyJobApplicationItem): string {
  const sp = item.user.studentProfile;
  const full = sp ? `${sp.firstName} ${sp.lastName}`.trim() : "";
  return full || item.user.email || "Estudiante UAM";
}

export function formatLanguages(raw: unknown): Array<{ language: string; level: string }> {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((entry): entry is Record<string, unknown> => Boolean(entry && typeof entry === "object"))
    .map((entry) => ({
      language: typeof entry.language === "string" ? entry.language : "",
      level: typeof entry.level === "string" ? entry.level : "",
    }))
    .filter((entry) => entry.language.length > 0);
}
