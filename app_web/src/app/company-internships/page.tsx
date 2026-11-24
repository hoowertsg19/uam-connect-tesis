import { Suspense } from "react";
import type { Metadata } from "next";
import { LoadingState } from "@/components/shared/loading-state";
import { ProtectedRouteGuard } from "@/features/auth/components/protected-route-guard";
import { CompanyInternshipsPage } from "@/features/company/internships-page";

export const metadata: Metadata = { title: "Mis pasantes" };

export default function CompanyInternshipsRoute() {
  return <ProtectedRouteGuard allowedRoles={["COMPANY"]} loginTrack="company">
    <Suspense fallback={<LoadingState title="Cargando pasantes…" />}><CompanyInternshipsPage /></Suspense>
  </ProtectedRouteGuard>;
}
