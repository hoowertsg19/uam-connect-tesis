import type { Metadata } from "next";

import { ProtectedRouteGuard } from "@/features/auth/components/protected-route-guard";
import { CompanyNotificationsPage } from "@/features/company/notifications-page";

export const metadata: Metadata = {
  title: "Notificaciones empresariales",
  description:
    "Buzón de avisos sobre nuevas postulaciones y estado de aprobación de tus oportunidades.",
};

export default function CompanyNotificationsRoutePage() {
  return (
    <ProtectedRouteGuard allowedRoles={["COMPANY"]} loginTrack="company">
      <CompanyNotificationsPage />
    </ProtectedRouteGuard>
  );
}
