import type { Metadata } from "next";

import { ProtectedRouteGuard } from "@/features/auth/components/protected-route-guard";
import { CompanyDashboardPage } from "@/features/company/dashboard-page";

export const metadata: Metadata = {
  title: "Panel empresarial",
  description:
    "Panel principal de gestión de vacantes, candidatos y reclutamiento para empresas aliadas UAM Connect.",
};

export default function CompanyDashboardRoutePage() {
  return (
    <ProtectedRouteGuard allowedRoles={["COMPANY"]} loginTrack="company">
      <CompanyDashboardPage />
    </ProtectedRouteGuard>
  );
}
