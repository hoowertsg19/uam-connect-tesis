import type { ParticipantProfile } from "./dashboard-api";

export function getProfileCompletion(profile: Omit<ParticipantProfile, "cvUrl"> & { cvUrl?: string | null; hasCv?: boolean }) {
  const hasText = (value: string | null | undefined) => Boolean(value?.trim());
  // Equivalencia con student_profile_completion.dart. La API entrega los campos, no el porcentaje.
  const fields = [
    { label: "Foto de perfil", weight: 15, present: Boolean(profile.profilePictureUrl) },
    { label: "Departamento", weight: 15, present: hasText(profile.preferredCity) },
    { label: "Disponibilidad", weight: 15, present: hasText(profile.availability) },
    { label: "Idiomas", weight: 15, present: profile.languages.some((item) => hasText(item.language) && hasText(item.level)) },
    { label: "CV", weight: 15, present: profile.hasCv ?? Boolean(profile.cvUrl) },
    { label: "Habilidades", weight: 10, present: profile.skills.some(hasText) },
    { label: "Experiencias o proyectos", weight: 15, present: profile.experienceProjects.length > 0 },
  ];
  return {
    percent: fields.reduce((score, field) => score + (field.present ? field.weight : 0), 0),
    missing: fields.filter((field) => !field.present).map((field) => field.label),
  };
}
