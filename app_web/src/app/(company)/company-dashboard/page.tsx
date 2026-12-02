import type { Metadata } from "next";

import { CompanyDashboardPage } from "@/features/company/dashboard-page";

export const metadata: Metadata = {
  title: "Panel empresarial",
  description:
    "Panel principal de gestión de vacantes, candidatos y reclutamiento para empresas aliadas UAM Connect.",
};

export default function CompanyDashboardRoutePage() {
  return <CompanyDashboardPage />;
}
