import type { Metadata } from "next";

import { ProtectedRouteGuard } from "@/features/auth/components/protected-route-guard";
import { CompanyJobApplicantsView } from "@/features/company/applicants-views";
import { MAX_COMPARED_CANDIDATES } from "@/features/company/candidate-profile";
import { parseComparisonIds } from "@/lib/legacy-navigation";

export const metadata: Metadata = {
  title: "Postulantes de vacante",
  description:
    "Consulta y filtra las postulaciones recibidas para una oportunidad laboral o pasantía.",
};

export default async function CompanyJobApplicantsRoutePage({
  params,
  searchParams,
}: {
  params: Promise<{ jobId: string }>;
  searchParams: Promise<{ selected?: string | string[] }>;
}) {
  const [{ jobId }, { selected }] = await Promise.all([params, searchParams]);
  const initialIds = parseComparisonIds(selected, MAX_COMPARED_CANDIDATES, 1);
  return (
    <ProtectedRouteGuard allowedRoles={["COMPANY"]} loginTrack="company">
      <CompanyJobApplicantsView key={JSON.stringify([jobId, ...initialIds])} jobId={jobId} initialIds={initialIds} />
    </ProtectedRouteGuard>
  );
}
