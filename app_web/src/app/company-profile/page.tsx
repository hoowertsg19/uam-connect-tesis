import type { Metadata } from "next";

import { ProtectedRouteGuard } from "@/features/auth/components/protected-route-guard";
import { CompanyProfilePage } from "@/features/company/profile-page";

export const metadata: Metadata = {
  title: "Perfil empresarial",
  description:
    "Administra los datos institucionales, logotipo, métricas de comunidad y galería pública de tu empresa.",
};

export default function CompanyProfileRoutePage() {
  return (
    <ProtectedRouteGuard allowedRoles={["COMPANY"]} loginTrack="company">
      <CompanyProfilePage />
    </ProtectedRouteGuard>
  );
}
