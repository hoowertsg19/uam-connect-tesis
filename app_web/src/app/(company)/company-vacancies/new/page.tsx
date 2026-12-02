import { Suspense } from "react";
import type { Metadata } from "next";

import { CompanyRouteLoading } from "@/components/layout/company-layout";
import { VacancyFormWorkspace } from "@/features/company/vacancies/vacancy-form-workspace";

export const metadata: Metadata = {
  title: "Nueva vacante",
  description:
    "Crea un borrador o envía una nueva vacante o pasantía a revisión institucional en UAM Connect.",
};

export default function CompanyNewVacancyRoutePage() {
  return (
    <Suspense fallback={<CompanyRouteLoading />}>
      <VacancyFormWorkspace />
    </Suspense>
  );
}
