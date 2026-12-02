import type { Metadata } from "next";
import { Suspense } from "react";
import { ParticipantRouteLoading } from "@/components/layout/participant-workspace";
import { StudentProfilePage } from "@/features/participant/student-profile-page";

export const metadata: Metadata = { title: "Completitud del perfil | Mi espacio" };

export default function Page() {
  return <Suspense fallback={<ParticipantRouteLoading section="profile" title="Completitud del perfil" message="Cargando perfil" />}><StudentProfilePage mode="completion" /></Suspense>;
}
