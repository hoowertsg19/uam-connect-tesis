import type { Metadata } from "next";
import { Suspense } from "react";
import { LoadingState } from "@/components/shared/loading-state";
import { JobDetail } from "@/features/participant/job-detail";

export const metadata: Metadata = { title: "Detalle de vacante | Mi espacio" };

export default async function VacancyPage({ params }: { params: Promise<{ jobId: string }> }) {
  const { jobId } = await params;
  return <Suspense fallback={<LoadingState title="Cargando vacante" />}><JobDetail id={jobId} /></Suspense>;
}
