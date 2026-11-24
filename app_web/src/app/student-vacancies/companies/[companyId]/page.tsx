import type { Metadata } from "next";
import { Suspense } from "react";
import { LoadingState } from "@/components/shared/loading-state";
import { CompanyProfile } from "@/features/participant/company-profile";

export const metadata: Metadata = { title: "Perfil público de empresa | Mi espacio" };

export default async function PublicCompanyPage({ params }: { params: Promise<{ companyId: string }> }) {
  const { companyId } = await params;
  return <Suspense fallback={<LoadingState title="Cargando empresa" />}><CompanyProfile id={companyId} /></Suspense>;
}
