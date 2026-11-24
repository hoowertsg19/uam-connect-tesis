import type { Metadata } from "next";

import { AuthRestartView } from "@/features/auth/components/auth-restart-view";

export const metadata: Metadata = {
  title: "Recuperación de flujo",
  description:
    "Recuperación y reinicio seguro de flujos de registro o verificación en UAM Connect.",
};

interface AuthRestartPageProps {
  params: Promise<{ step: string }>;
}

export default async function AuthRestartPage({
  params,
}: AuthRestartPageProps) {
  const { step } = await params;
  return <AuthRestartView step={step} />;
}
