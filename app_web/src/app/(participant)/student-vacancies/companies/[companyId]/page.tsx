import type { Metadata } from "next";
import { Suspense } from "react";
import { ParticipantRouteLoading } from "@/components/layout/participant-workspace";
import { CompanyProfile } from "@/features/participant/company-profile";

export const metadata: Metadata = { title: "Perfil público de empresa | Mi espacio" };

export default async function PublicCompanyPage({ params }: { params: Promise<{ companyId: string }> }) {
  const { companyId } = await params;
  return <Suspense fallback={<ParticipantRouteLoading section="company" title="Perfil público de empresa" message="Cargando empresa" />}><CompanyProfile id={companyId} /></Suspense>;
}
