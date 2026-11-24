import type { Metadata } from "next";

import { RouteAccessDenied } from "@/features/auth/components/route-access-denied";

export const metadata: Metadata = {
  title: "Acceso denegado",
  description:
    "La sesión activa en esta pestaña no cuenta con autorización para acceder al módulo solicitado.",
};

export default function RouteDeniedPage() {
  return <RouteAccessDenied />;
}
