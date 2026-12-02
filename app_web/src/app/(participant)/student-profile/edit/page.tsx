import type { Metadata } from "next";
import { Suspense } from "react";
import { ParticipantRouteLoading } from "@/components/layout/participant-workspace";
import { StudentProfilePage } from "@/features/participant/student-profile-page";

export const metadata: Metadata = { title: "Editar perfil | Mi espacio" };

export default function Page() {
  return <Suspense fallback={<ParticipantRouteLoading section="profile" title="Editar perfil" message="Cargando perfil" />}><StudentProfilePage mode="edit" /></Suspense>;
}
