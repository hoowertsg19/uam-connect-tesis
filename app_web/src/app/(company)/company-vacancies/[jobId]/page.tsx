import { Suspense } from "react";
import type { Metadata } from "next";

import { CompanyRouteLoading } from "@/components/layout/company-layout";
import { VacancyFormWorkspace } from "@/features/company/vacancies/vacancy-form-workspace";

export const metadata: Metadata = {
  title: "Editar vacante",
  description:
    "Consulta, edita, previsualiza o gestiona revisiones de una oportunidad empresarial en UAM Connect.",
};

export default async function CompanyEditVacancyRoutePage({
  params,
}: {
  params: Promise<{ jobId: string }>;
}) {
  const { jobId } = await params;
  return (
    <Suspense fallback={<CompanyRouteLoading />}>
      <VacancyFormWorkspace jobId={jobId} />
    </Suspense>
  );
}
