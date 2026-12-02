import type { Metadata } from "next";
import { Suspense } from "react";
import { ParticipantRouteLoading } from "@/components/layout/participant-workspace";
import { JobComparison } from "@/features/participant/job-comparison";

export const metadata: Metadata = { title: "Comparar oportunidades | Mi espacio" };

export default function ComparePage() {
  return <Suspense fallback={<ParticipantRouteLoading section="comparison" title="Comparar oportunidades" message="Cargando comparación" />}><JobComparison /></Suspense>;
}
