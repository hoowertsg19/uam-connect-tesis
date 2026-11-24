import type { Metadata } from "next";
import { Suspense } from "react";
import { LoadingState } from "@/components/shared/loading-state";
import { StudentProfilePage } from "@/features/participant/student-profile-page";

export const metadata: Metadata = { title: "Editar perfil | Mi espacio" };

export default function Page() {
  return <Suspense fallback={<LoadingState title="Cargando perfil" />}><StudentProfilePage mode="edit" /></Suspense>;
}
