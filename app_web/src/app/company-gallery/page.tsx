import type { Metadata } from "next";

import { ProtectedRouteGuard } from "@/features/auth/components/protected-route-guard";
import { CompanyGalleryPage } from "@/features/company/gallery-page";

export const metadata: Metadata = { title: "Galería empresarial" };

export default function GalleryPage() {
  return (
    <ProtectedRouteGuard allowedRoles={["COMPANY"]} loginTrack="company">
      <CompanyGalleryPage />
    </ProtectedRouteGuard>
  );
}
