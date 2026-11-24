import type { Metadata } from "next";

import { ProtectedRouteGuard } from "@/features/auth/components/protected-route-guard";
import { MAX_COMPARED_CANDIDATES } from "@/features/company/candidate-profile";
import { parseComparisonIds } from "@/lib/legacy-navigation";
import { CompanyApplicantDetailView } from "@/features/company/applicants-views";

export const metadata: Metadata = {
  title: "Evaluación de candidato",
  description:
    "Consulta el perfil académico, CV privado e historial auditable del postulante y registra tu decisión conforme a RN-05.",
};

export default async function CompanyApplicantDetailRoutePage({
  params,
  searchParams,
}: {
  params: Promise<{ jobId: string; applicationId: string }>;
  searchParams: Promise<{ ids?: string | string[] }>;
}) {
  const [{ jobId, applicationId }, { ids }] = await Promise.all([params, searchParams]);
  const comparisonIds = parseComparisonIds(ids, MAX_COMPARED_CANDIDATES);
  return (
    <ProtectedRouteGuard allowedRoles={["COMPANY"]} loginTrack="company">
      <CompanyApplicantDetailView jobId={jobId} applicationId={applicationId} comparisonIds={comparisonIds} />
    </ProtectedRouteGuard>
  );
}
