import { Suspense } from "react";
import type { Metadata } from "next";

import { LoadingState } from "@/components/shared/loading-state";
import { ProtectedRouteGuard } from "@/features/auth/components/protected-route-guard";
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
    <ProtectedRouteGuard allowedRoles={["COMPANY"]} loginTrack="company">
      <Suspense fallback={<LoadingState title="Cargando vacante..." />}>
        <VacancyFormWorkspace jobId={jobId} />
      </Suspense>
    </ProtectedRouteGuard>
  );
}
