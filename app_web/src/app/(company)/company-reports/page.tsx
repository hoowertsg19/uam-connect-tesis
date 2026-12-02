import type { Metadata } from "next";

import { CompanyReportsPage } from "@/features/company/reports-page";

export const metadata: Metadata = {
  title: "Reportes empresariales",
  description:
    "Métricas de vacantes y postulaciones con exportación privada en formato Excel (.xlsx).",
};

export default function CompanyReportsRoutePage() {
  return <CompanyReportsPage />;
}
