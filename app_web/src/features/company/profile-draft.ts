import type { CompanyProfileUpdatePayload } from "@/types/company";

export type CompanyProfileDraft = Required<{ [Field in keyof CompanyProfileUpdatePayload]: string }>;

export function companyProfileDraft(profile?: Partial<Record<keyof CompanyProfileDraft, string | null>>): CompanyProfileDraft {
  return {
    phone: profile?.phone ?? "",
    recruiterAcademicLevel: profile?.recruiterAcademicLevel ?? "",
    recruiterJobTitle: profile?.recruiterJobTitle ?? "",
    corporatePhone: profile?.corporatePhone ?? "",
    phoneExtension: profile?.phoneExtension ?? "",
    sector: profile?.sector ?? "",
    location: profile?.location ?? "",
    officeAddress: profile?.officeAddress ?? "",
    description: profile?.description ?? "",
    website: profile?.website ?? "",
  };
}

export function companyProfilePatch(original: CompanyProfileDraft, draft: CompanyProfileDraft): CompanyProfileUpdatePayload {
  const changes: CompanyProfileUpdatePayload = {};
  for (const field of Object.keys(original) as (keyof CompanyProfileDraft)[]) {
    if (draft[field] === original[field]) continue;
    const value = draft[field].trim();
    if (field === "description" || field === "website" || field === "phoneExtension") changes[field] = value || null;
    else changes[field] = value;
  }
  return changes;
}
