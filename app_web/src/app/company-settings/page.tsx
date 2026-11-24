import type { Metadata } from "next";

import { ProtectedRouteGuard } from "@/features/auth/components/protected-route-guard";
import { CompanySettingsPage } from "@/features/company/settings-page";

export const metadata: Metadata = {
  title: "Configuración empresarial",
  description:
    "Preferencias de notificaciones, seguridad de cuenta y cambio de contraseña del espacio empresarial.",
};

export default function CompanySettingsRoutePage() {
  return (
    <ProtectedRouteGuard allowedRoles={["COMPANY"]} loginTrack="company">
      <CompanySettingsPage />
    </ProtectedRouteGuard>
  );
}
