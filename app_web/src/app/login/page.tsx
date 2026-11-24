import type { Metadata } from "next";

import { AuthLoginView } from "@/features/auth/components/auth-login-view";

export const metadata: Metadata = {
  title: "Acceso participante",
  description:
    "Inicia sesión como estudiante o egresado de la Universidad Americana (UAM Connect).",
};

export default function ParticipantLoginPage() {
  return <AuthLoginView track="participant" />;
}
