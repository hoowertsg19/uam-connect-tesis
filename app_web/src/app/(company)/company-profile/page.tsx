import type { Metadata } from "next";

import { CompanyProfilePage } from "@/features/company/profile-page";

export const metadata: Metadata = {
  title: "Perfil empresarial",
  description:
    "Administra los datos institucionales, logotipo, métricas de comunidad y galería pública de tu empresa.",
};

export default function CompanyProfileRoutePage() {
  return <CompanyProfilePage />;
}
