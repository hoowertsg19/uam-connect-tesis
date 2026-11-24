import type { Metadata } from "next";

import { ParticipantRegisterView } from "@/features/auth/components/participant-register-view";

export const metadata: Metadata = {
  title: "Registro de participante",
  description:
    "Registro institucional UAM Connect para estudiantes y egresados con verificación de CIF y correo electrónico.",
};

interface ParticipantRegisterPageProps {
  searchParams: Promise<{ resume?: string }>;
}

export default async function ParticipantRegisterPage({
  searchParams,
}: ParticipantRegisterPageProps) {
  const params = await searchParams;
  return <ParticipantRegisterView resumeReview={params.resume === "review"} />;
}
