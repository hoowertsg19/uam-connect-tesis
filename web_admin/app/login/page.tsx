"use client";

import LoginPage from "../page";
import Link from "next/link";

/**
 * Ruta pública /login — Panel Administrativo UAM Connect
 * Incluye enlaces directos a Política de Privacidad (/privacidad) y Términos (/terminos)
 * conforme a la Ley N.º 787 de Nicaragua y RNF-09.
 */
export default function ExplicitLoginRoutePage() {
  return (
    <div className="relative">
      <LoginPage />
      <nav
        aria-label="Enlaces legales Ley N.º 787"
        className="sr-only"
      >
        <Link href="/privacidad">Política de Privacidad (Ley N.º 787)</Link>
        <Link href="/terminos">Términos de Servicio</Link>
      </nav>
    </div>
  );
}
