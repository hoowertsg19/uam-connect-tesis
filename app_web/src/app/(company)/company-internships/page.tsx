import { Suspense } from "react";
import type { Metadata } from "next";
import { CompanyRouteLoading } from "@/components/layout/company-layout";
import { CompanyInternshipsPage } from "@/features/company/internships-page";

export const metadata: Metadata = { title: "Mis pasantes" };

export default function CompanyInternshipsRoute() {
  return <Suspense fallback={<CompanyRouteLoading />}><CompanyInternshipsPage /></Suspense>;
}
