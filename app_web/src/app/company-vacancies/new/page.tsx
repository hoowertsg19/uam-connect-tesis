import { Suspense } from "react";
import type { Metadata } from "next";

import { LoadingState } from "@/components/shared/loading-state";
import { ProtectedRouteGuard } from "@/features/auth/components/protected-route-guard";
import { VacancyFormWorkspace } from "@/features/company/vacancies/vacancy-form-workspace";

export const metadata: Metadata = {
  title: "Nueva vacante",
  description:
    "Crea un borrador o envía una nueva vacante o pasantía a revisión institucional en UAM Connect.",
};

export default function CompanyNewVacancyRoutePage() {
  return (
    <ProtectedRouteGuard allowedRoles={["COMPANY"]} loginTrack="company">
      <Suspense fallback={<LoadingState title="Cargando formulario de vacante..." />}>
        <VacancyFormWorkspace />
      </Suspense>
    </ProtectedRouteGuard>
  );
}
