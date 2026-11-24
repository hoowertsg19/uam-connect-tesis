import type { Metadata } from "next";

import { PublicWelcomeView } from "@/features/auth/components/public-welcome-view";

export const metadata: Metadata = {
  title: "Bienvenida",
  description:
    "Conoce UAM Connect, la bolsa de trabajo institucional que conecta talento universitario con empresas aliadas.",
};

export default function WelcomePage() {
  return <PublicWelcomeView />;
}
