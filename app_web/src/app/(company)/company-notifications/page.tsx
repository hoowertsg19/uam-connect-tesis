import type { Metadata } from "next";

import { CompanyNotificationsPage } from "@/features/company/notifications-page";

export const metadata: Metadata = {
  title: "Notificaciones empresariales",
  description:
    "Buzón de avisos sobre nuevas postulaciones y estado de aprobación de tus oportunidades.",
};

export default function CompanyNotificationsRoutePage() {
  return <CompanyNotificationsPage />;
}
