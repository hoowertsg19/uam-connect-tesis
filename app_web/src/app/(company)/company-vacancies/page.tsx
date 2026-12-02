import { Suspense } from "react";
import type { Metadata } from "next";

import { CompanyRouteLoading } from "@/components/layout/company-layout";
import { VacancyListView } from "@/features/company/vacancies/vacancy-list-view";

export const metadata: Metadata = {
  title: "Gestión de vacantes",
  description:
    "Administra borradores, oportunidades publicadas, revisiones y estado operativo de tus vacantes UAM Connect.",
};

export default function CompanyVacanciesRoutePage() {
  return (
    <Suspense fallback={<CompanyRouteLoading />}>
      <VacancyListView />
    </Suspense>
  );
}
