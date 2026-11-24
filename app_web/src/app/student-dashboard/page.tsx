import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { jobsHref, parseJobQuery } from "@/features/participant/job-catalog-api";

import { ProtectedRouteGuard } from "@/features/auth/components/protected-route-guard";
import { ParticipantDashboard } from "@/features/participant/dashboard";

export const metadata: Metadata = {
  title: "Inicio | Mi espacio",
  description: "Oportunidades, postulaciones y perfil del participante en UAM Connect.",
};

export default async function StudentDashboardPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const query = await searchParams;
  if (query.tab === "apps") redirect("/student-applications");
  if (query.tab === "profile") redirect("/student-profile");
  if (query.tab === "vacancies") {
    const filters = new URLSearchParams();
    for (const key of ["view", "modality", "location", "career", "sector", "acceptingOnly", "sort", "page"]) {
      const value = query[key];
      if (typeof value === "string") filters.set(key, value);
    }
    if (typeof query.type === "string") filters.set("opportunityType", query.type);
    if (typeof query.published === "string") filters.set("publishedWithinDays", query.published);
    redirect(jobsHref(parseJobQuery(filters).params));
  }
  return (
    <ProtectedRouteGuard allowedRoles={["STUDENT", "ALUMNI"]} loginTrack="participant">
      <ParticipantDashboard />
    </ProtectedRouteGuard>
  );
}
