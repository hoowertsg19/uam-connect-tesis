import { Suspense } from "react";
import type { Metadata } from "next";

import { CompanyRouteLoading } from "@/components/layout/company-layout";
import { CompanyApplicantsGlobalView } from "@/features/company/applicants-views";

export const metadata: Metadata = {
  title: "Candidatos",
  description:
    "Listado consolidado y paginado de postulaciones recibidas en tu espacio empresarial UAM Connect.",
};

export default function CompanyApplicantsRoutePage() {
  return (
    <Suspense fallback={<CompanyRouteLoading />}>
      <CompanyApplicantsGlobalView />
    </Suspense>
  );
}
