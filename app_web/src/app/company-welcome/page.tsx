import type { Metadata } from "next";

import { ProtectedRouteGuard } from "@/features/auth/components/protected-route-guard";
import { CompanyWelcomeView } from "@/features/auth/components/company-welcome-view";

export const metadata: Metadata = {
  title: "Bienvenida empresarial",
  description:
    "Introducción inicial para empresas aliadas aprobadas en UAM Connect For Business.",
};

export default function CompanyWelcomePage() {
  return (
    <ProtectedRouteGuard allowedRoles={["COMPANY"]} loginTrack="company">
      <CompanyWelcomeView />
    </ProtectedRouteGuard>
  );
}
