import type { Metadata } from "next";
import { Suspense } from "react";
import { LoadingState } from "@/components/shared/loading-state";
import { JobComparison } from "@/features/participant/job-comparison";

export const metadata: Metadata = { title: "Comparar oportunidades | Mi espacio" };

export default function ComparePage() {
  return <Suspense fallback={<LoadingState title="Cargando comparación" />}><JobComparison /></Suspense>;
}
