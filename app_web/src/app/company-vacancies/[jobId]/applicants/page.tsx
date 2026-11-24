import type { Metadata } from "next";

import { ProtectedRouteGuard } from "@/features/auth/components/protected-route-guard";
import { CompanyJobApplicantsView } from "@/features/company/applicants-views";

export const metadata: Metadata = {
  title: "Postulantes de vacante",
  description:
    "Consulta y filtra las postulaciones recibidas para una oportunidad laboral o pasantía.",
};

export default async function CompanyJobApplicantsRoutePage({
  params,
}: {
  params: Promise<{ jobId: string }>;
}) {
  const { jobId } = await params;
  return (
    <ProtectedRouteGuard allowedRoles={["COMPANY"]} loginTrack="company">
      <CompanyJobApplicantsView key={jobId} jobId={jobId} />
    </ProtectedRouteGuard>
  );
}
