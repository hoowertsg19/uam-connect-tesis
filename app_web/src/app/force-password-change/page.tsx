import type { Metadata } from "next";

import { ForcePasswordView } from "@/features/auth/components/force-password-view";

export const metadata: Metadata = {
  title: "Cambio obligatorio de contraseña",
  description:
    "Actualización inicial obligatoria de contraseña temporal en UAM Connect.",
};

export default function ForcePasswordChangePage() {
  return <ForcePasswordView />;
}
