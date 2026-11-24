"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, RefreshCw, ShieldCheck } from "lucide-react";

import { InstitutionalFooter } from "@/components/layout/institutional-footer";
import { PublicHeader } from "@/components/layout/public-header";
import { Button } from "@/components/ui/button";
import { fetchPrivacyPolicy } from "@/features/auth/api/registration-api";
import type { PublicPrivacyPolicy } from "@/types/api";

export default function PrivacyPolicyPage() {
  const [policy, setPolicy] = useState<PublicPrivacyPolicy | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    fetchPrivacyPolicy(controller.signal)
      .then((data) => {
        if (controller.signal.aborted) return;
        setPolicy(data);
        setError(null);
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        setError(
          err instanceof Error
            ? err.message
            : "No fue posible cargar el aviso de privacidad institucional.",
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, [reloadTick]);

  const handleRetry = () => {
    setLoading(true);
    setError(null);
    setReloadTick((tick) => tick + 1);
  };

  return (
    <div className="flex min-h-dvh flex-col bg-[#F4F7F8] text-[#142E38]">
      <PublicHeader
        activeTrack="neutral"
        backHref="/role-selection"
        backLabel="Inicio"
        showTrackLinks={false}
        showLoginButton={false}
      />

      <main
        id="main-content"
        className="mx-auto w-full max-w-4xl flex-1 px-4 py-8 sm:px-6 lg:px-8"
      >
        <div className="min-w-0 space-y-6 rounded-3xl border border-[#D8E3E6] bg-white p-4 shadow-sm sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#D8E3E6] pb-4">
            <div className="min-w-0 max-w-full basis-full space-y-1 sm:flex-1 sm:basis-auto">
              <span className="inline-flex max-w-full flex-wrap items-center gap-1.5 rounded-full bg-[#E7F6F6] px-3 py-1 text-xs font-semibold text-[#007A87] wrap-break-word">
                <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Transparencia y protección de datos</span>
              </span>
              <h1 className="text-xl font-bold tracking-tight text-[#073F4B] wrap-break-word sm:text-3xl">
                Aviso de Privacidad UAM Connect
              </h1>
            </div>
            {policy?.version ? (
              <span className="max-w-full rounded-xl bg-[#F4F7F8] px-3 py-1.5 text-xs font-semibold text-[#566D77] wrap-break-word">
                Versión: {policy.version}
              </span>
            ) : null}
          </div>

          {loading ? (
            <p className="py-8 text-sm text-[#566D77]" aria-busy="true">
              Cargando documento oficial desde el servidor...
            </p>
          ) : error ? (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#B33232]/30 bg-[#FDEEEE] p-4 text-sm text-[#B33232]"
            >
              <span>{error}</span>
              <Button type="button" variant="outline" onClick={handleRetry}>
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                Reintentar
              </Button>
            </div>
          ) : policy ? (
            <div className="space-y-6">
              <dl className="grid grid-cols-1 gap-4 rounded-2xl bg-[#FBFDFD] p-4 text-sm wrap-break-word sm:grid-cols-2 sm:p-5">
                <div className="min-w-0">
                  <dt className="text-xs font-semibold uppercase tracking-wide text-[#566D77]">
                    Responsable
                  </dt>
                  <dd className="mt-1 font-medium text-[#142E38]">
                    {policy.responsible}
                  </dd>
                </div>
                <div className="min-w-0">
                  <dt className="text-xs font-semibold uppercase tracking-wide text-[#566D77]">
                    Canal de contacto
                  </dt>
                  <dd className="mt-1 font-medium text-[#142E38]">
                    {policy.contact || "No especificado"}
                  </dd>
                </div>
                <div className="min-w-0">
                  <dt className="text-xs font-semibold uppercase tracking-wide text-[#566D77]">
                    Finalidad del tratamiento
                  </dt>
                  <dd className="mt-1 text-[#142E38]">{policy.purpose}</dd>
                </div>
                <div className="min-w-0">
                  <dt className="text-xs font-semibold uppercase tracking-wide text-[#566D77]">
                    Plazo de conservación
                  </dt>
                  <dd className="mt-1 text-[#142E38]">{policy.retention}</dd>
                </div>
              </dl>

              <article className="whitespace-pre-line text-sm leading-relaxed text-[#142E38] wrap-break-word">
                {policy.content ||
                  "El texto completo del aviso institucional aún no se ha publicado."}
              </article>
            </div>
          ) : null}

          <div className="border-t border-[#D8E3E6] pt-4">
            <Link
              href="/role-selection"
              className="inline-flex min-h-10 items-center gap-2 text-sm font-semibold text-[#007A87] hover:text-[#073F4B]"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Volver a UAM Connect
            </Link>
          </div>
        </div>
      </main>

      <InstitutionalFooter />
    </div>
  );
}
