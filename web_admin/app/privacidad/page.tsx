import Link from "next/link";
import type { Metadata } from "next";
import { PublicPrivacyNotice } from "@/components/public-privacy-notice";

export const metadata: Metadata = {
  title: "Aviso de privacidad del piloto — UAM Connect",
  description: "Consulta el aviso de privacidad vigente del piloto UAM Connect.",
};

export default function PrivacidadPage() {
  return <main className="min-h-dvh bg-background px-4 py-12"><article className="admin-document mx-auto flex max-w-3xl flex-col gap-6 rounded-2xl border bg-card p-6 text-card-foreground sm:p-10">
    <Link href="/" className="text-sm text-primary">Volver al inicio de sesión</Link>
    <h1 className="text-3xl font-bold text-primary">Privacidad del piloto UAM Connect</h1>
    <PublicPrivacyNotice />
    <Link href="/terminos" className="text-sm text-primary">Términos de servicio</Link>
  </article></main>;
}
