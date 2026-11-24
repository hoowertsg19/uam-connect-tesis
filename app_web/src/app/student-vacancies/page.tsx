import type { Metadata } from "next";
import { Suspense } from "react";
import { LoadingState } from "@/components/shared/loading-state";
import { JobCatalog } from "@/features/participant/job-catalog";

export const metadata: Metadata = { title: "Vacantes | Mi espacio" };

export default function VacanciesPage() {
  return <Suspense fallback={<LoadingState title="Cargando vacantes" />}><JobCatalog /></Suspense>;
}
