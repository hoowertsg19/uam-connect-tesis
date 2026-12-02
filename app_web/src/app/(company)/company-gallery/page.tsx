import type { Metadata } from "next";

import { CompanyGalleryPage } from "@/features/company/gallery-page";

export const metadata: Metadata = { title: "Galería empresarial" };

export default function GalleryPage() {
  return <CompanyGalleryPage />;
}
