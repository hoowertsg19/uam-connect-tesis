import type { Metadata } from "next";

import { LegacyFlutterRedirect } from "@/features/auth/components/legacy-flutter-redirect";
import { LandingView } from "@/features/landing/components/landing-view";

export const metadata: Metadata = {
  title: { absolute: "UAM Connect — Bolsa de trabajo de la Universidad Americana" },
  description:
    "UAM Connect reúne a estudiantes y egresados de la Universidad Americana con empresas que ofrecen empleo y pasantías.",
};

export default function HomePage() {
  return (
    <>
      <LegacyFlutterRedirect />
      <LandingView />
    </>
  );
}
