import type { Metadata } from "next";

import { ForgotPasswordView } from "@/features/auth/components/forgot-password-view";

export const metadata: Metadata = {
  title: "Recuperar contraseña",
  description:
    "Recuperación segura de contraseña UAM Connect mediante verificación OTP.",
};

interface ForgotPasswordPageProps {
  searchParams: Promise<{ track?: string }>;
}

export default async function ForgotPasswordPage({
  searchParams,
}: ForgotPasswordPageProps) {
  const params = await searchParams;
  const track = params.track === "company" ? "company" : "participant";

  return <ForgotPasswordView track={track} />;
}
