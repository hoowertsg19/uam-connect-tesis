import type { Metadata } from "next";

import { CompanyRegisterView } from "@/features/auth/components/company-register-view";

export const metadata: Metadata = {
  title: "Registro de empresa aliada",
  description:
    "Solicitud de registro empresarial en UAM Connect For Business para publicar vacantes y pasantías.",
};

interface CompanyRegisterPageProps {
  searchParams: Promise<{ termsAccepted?: string }>;
}

export default async function CompanyRegisterPage({
  searchParams,
}: CompanyRegisterPageProps) {
  const params = await searchParams;
  return (
    <CompanyRegisterView termsPreaccepted={params.termsAccepted === "true"} />
  );
}
