import type { Metadata } from "next";
import { Suspense } from "react";
import { ParticipantRouteLoading } from "@/components/layout/participant-workspace";
import { JobDetail } from "@/features/participant/job-detail";

export const metadata: Metadata = { title: "Detalle de vacante | Mi espacio" };

export default async function VacancyPage({ params }: { params: Promise<{ jobId: string }> }) {
  const { jobId } = await params;
  return <Suspense fallback={<ParticipantRouteLoading section="jobs" title="Detalle de vacante" message="Cargando vacante" />}><JobDetail id={jobId} /></Suspense>;
}
