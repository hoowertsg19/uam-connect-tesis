import type { Metadata } from "next";

import { CompanySettingsPage } from "@/features/company/settings-page";

export const metadata: Metadata = {
  title: "Configuración empresarial",
  description:
    "Preferencias de notificaciones, seguridad de cuenta y cambio de contraseña del espacio empresarial.",
};

export default function CompanySettingsRoutePage() {
  return <CompanySettingsPage />;
}
