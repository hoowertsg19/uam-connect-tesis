import type { ReactNode } from "react";
import { ProtectedRouteGuard } from "@/features/auth/components/protected-route-guard";
import { JobComparisonProvider } from "@/features/participant/job-comparison-state";

export default function VacanciesLayout({ children }: { children: ReactNode }) {
  return <ProtectedRouteGuard allowedRoles={["STUDENT", "ALUMNI"]} loginTrack="participant">
    <JobComparisonProvider>{children}</JobComparisonProvider>
  </ProtectedRouteGuard>;
}
