import { Suspense } from "react";
import type { Metadata } from "next";

import { LoadingState } from "@/components/shared/loading-state";
import { ProtectedRouteGuard } from "@/features/auth/components/protected-route-guard";
import { VacancyListView } from "@/features/company/vacancies/vacancy-list-view";

export const metadata: Metadata = {
  title: "Gestión de vacantes",
  description:
    "Administra borradores, oportunidades publicadas, revisiones y estado operativo de tus vacantes UAM Connect.",
};

export default function CompanyVacanciesRoutePage() {
  return (
    <ProtectedRouteGuard allowedRoles={["COMPANY"]} loginTrack="company">
      <Suspense fallback={<LoadingState title="Cargando vacantes..." />}>
        <VacancyListView />
      </Suspense>
    </ProtectedRouteGuard>
  );
}
