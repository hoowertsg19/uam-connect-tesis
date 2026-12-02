import type { Metadata } from "next";
import { Suspense } from "react";
import { ParticipantRouteLoading } from "@/components/layout/participant-workspace";
import { JobCatalog } from "@/features/participant/job-catalog";

export const metadata: Metadata = { title: "Vacantes | Mi espacio" };

export default function VacanciesPage() {
  return <Suspense fallback={<ParticipantRouteLoading section="jobs" title="Vacantes" message="Cargando vacantes" />}><JobCatalog /></Suspense>;
}
