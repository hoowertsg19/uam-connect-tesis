import { Suspense } from "react";
import type { Metadata } from "next";
import { CompanyRouteLoading } from "@/components/layout/company-layout";
import { VacancyFormWorkspace } from "@/features/company/vacancies/vacancy-form-workspace";

export const metadata: Metadata = { title: "Vista previa de vacante" };

export default async function CompanyVacancyPreviewPage({ params }: { params: Promise<{ jobId: string }> }) {
  const { jobId } = await params;
  return (
    <Suspense fallback={<CompanyRouteLoading />}>
      <VacancyFormWorkspace key={jobId} jobId={jobId} previewOnly />
    </Suspense>
  );
}
