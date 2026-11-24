import type { Metadata } from "next";

import { AuthLoginView } from "@/features/auth/components/auth-login-view";

export const metadata: Metadata = {
  title: "Acceso empresas",
  description:
    "Inicia sesión en el espacio de gestión empresarial de UAM Connect For Business.",
};

export default function CompanyLoginPage() {
  return <AuthLoginView track="company" />;
}
