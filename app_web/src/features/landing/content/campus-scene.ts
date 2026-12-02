export interface CampusActor {
  id: string;
  artwork?: string;
  x: number;
  compactX?: number;
  depth: "front" | "back";
  audience: "participant" | "company";
  display: "all" | "tablet" | "wide";
}

export const campusActors: CampusActor[] = [
  { id: "student-male-01", x: 0.09, depth: "front", audience: "participant", display: "tablet" },
  { id: "student-female-01", x: 0.22, compactX: 0.146, depth: "front", audience: "participant", display: "all" },
  { id: "graduate-female", x: 0.325, compactX: 0.336, depth: "back", audience: "participant", display: "all" },
  { id: "graduate-male", x: 0.409, depth: "front", audience: "participant", display: "wide" },
  { id: "student-male-02", x: 0.569, depth: "back", audience: "participant", display: "wide" },
  { id: "recruiter-female", artwork: "recruiter-female-formal.svg", x: 0.679, compactX: 0.664, depth: "front", audience: "company", display: "all" },
  { id: "recruiter-male", artwork: "recruiter-male-formal.svg", x: 0.797, compactX: 0.853, depth: "back", audience: "company", display: "all" },
  { id: "student-female-02", x: 0.916, depth: "front", audience: "participant", display: "tablet" },
];

export const scenePhases = [
  { id: "published", title: "Vacante publicada", from: "company", to: "participant", message: "company", duration: 3200 },
  { id: "applied", title: "Postulación enviada", from: "participant", to: "company", message: "participant", duration: 3000 },
  { id: "received", title: "Candidatura recibida", from: "participant", to: "company", message: "company", duration: 2700 },
  { id: "reviewing", title: "Postulación en revisión", from: "company", to: "participant", message: "participant", duration: 3500 },
] as const;

export const cycleDuration = scenePhases.reduce((total, phase) => total + phase.duration, 0);
