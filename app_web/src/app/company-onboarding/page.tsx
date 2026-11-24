import type { Metadata } from "next";

import { ProtectedRouteGuard } from "@/features/auth/components/protected-route-guard";
import { CompanyOnboardingView } from "@/features/auth/components/company-onboarding-view";

export const metadata: Metadata = {
  title: "Presentación empresarial",
  description:
    "Configuración del perfil institucional de empresa aliada en UAM Connect.",
};

export default function CompanyOnboardingPage() {
  return (
    <ProtectedRouteGuard allowedRoles={["COMPANY"]} loginTrack="company">
      <CompanyOnboardingView />
    </ProtectedRouteGuard>
  );
}
