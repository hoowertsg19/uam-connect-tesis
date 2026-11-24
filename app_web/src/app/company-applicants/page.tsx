import { Suspense } from "react";
import type { Metadata } from "next";

import { LoadingState } from "@/components/shared/loading-state";
import { ProtectedRouteGuard } from "@/features/auth/components/protected-route-guard";
import { CompanyApplicantsGlobalView } from "@/features/company/applicants-views";

export const metadata: Metadata = {
  title: "Candidatos",
  description:
    "Listado consolidado y paginado de postulaciones recibidas en tu espacio empresarial UAM Connect.",
};

export default function CompanyApplicantsRoutePage() {
  return (
    <ProtectedRouteGuard allowedRoles={["COMPANY"]} loginTrack="company">
      <Suspense fallback={<LoadingState title="Cargando candidatos..." />}>
        <CompanyApplicantsGlobalView />
      </Suspense>
    </ProtectedRouteGuard>
  );
}
