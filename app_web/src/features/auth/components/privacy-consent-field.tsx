"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { AlertTriangle, FileText, RefreshCw, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { fetchPrivacyPolicy } from "@/features/auth/api/registration-api";
import type { PublicPrivacyPolicy } from "@/types/api";

interface PrivacyConsentFieldProps {
  accepted: boolean;
  onAcceptedChange: (accepted: boolean) => void;
  onPolicyLoaded?: (policy: PublicPrivacyPolicy | null) => void;
  error?: string | null;
  disabled?: boolean;
  campus?: boolean;
}

export function PrivacyConsentField({
  accepted,
  onAcceptedChange,
  onPolicyLoaded,
  error,
  disabled = false,
  campus = false,
}: PrivacyConsentFieldProps) {
  const [policy, setPolicy] = useState<PublicPrivacyPolicy | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [reloadTick, setReloadTick] = useState(0);
  const onPolicyLoadedRef = useRef(onPolicyLoaded);

  useEffect(() => {
    onPolicyLoadedRef.current = onPolicyLoaded;
  }, [onPolicyLoaded]);

  useEffect(() => {
    const controller = new AbortController();
    fetchPrivacyPolicy(controller.signal)
      .then((data) => {
        if (controller.signal.aborted) return;
        setPolicy(data);
        setLoadError(null);
        onPolicyLoadedRef.current?.(data);
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        setPolicy(null);
        onPolicyLoadedRef.current?.(null);
        setLoadError(
          err instanceof Error
            ? err.message
            : "No se pudo obtener el aviso de privacidad vigente.",
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, [reloadTick]);

  const handleRetryPolicy = () => {
    setLoading(true);
    setLoadError(null);
    setReloadTick((tick) => tick + 1);
  };

  useEffect(() => {
    if (!modalOpen || campus) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setModalOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [campus, modalOpen]);

  const unavailable = Boolean(policy && !policy.registrationAvailable);
  const title = `Aviso de Privacidad UAM Connect${policy?.version ? ` (${policy.version})` : ""}`;
  const details = policy && (
    <>
      <dl className="grid grid-cols-1 gap-3 rounded-2xl bg-[#F4F7F8] p-4 text-xs sm:grid-cols-2">
        <div>
          <dt className="font-semibold text-[#566D77]">Responsable</dt>
          <dd className="mt-0.5 text-[#142E38]">{policy.responsible}</dd>
        </div>
        <div>
          <dt className="font-semibold text-[#566D77]">Contacto</dt>
          <dd className="mt-0.5 text-[#142E38]">{policy.contact || "soporte@uamv.edu.ni"}</dd>
        </div>
        <div>
          <dt className="font-semibold text-[#566D77]">Finalidad</dt>
          <dd className="mt-0.5 text-[#142E38]">{policy.purpose}</dd>
        </div>
        <div>
          <dt className="font-semibold text-[#566D77]">Retención</dt>
          <dd className="mt-0.5 text-[#142E38]">{policy.retention}</dd>
        </div>
      </dl>
      <div className="whitespace-pre-line text-sm text-[#142E38]">{policy.content}</div>
    </>
  );

  return (
    <div className="space-y-2.5">
      {loading ? (
        <div
          aria-busy="true"
          className="rounded-2xl border border-[#D8E3E6] bg-[#FBFDFD] p-4 text-sm text-[#566D77]"
        >
          Cargando aviso de privacidad institucional...
        </div>
      ) : loadError ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#B33232]/30 bg-[#FDEEEE] p-4 text-sm text-[#B33232]"
        >
          <span>{loadError}</span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleRetryPolicy}
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Reintentar
          </Button>
        </div>
      ) : unavailable ? (
        <div
          role="alert"
          className="space-y-2 rounded-2xl border border-[#D9822B]/40 bg-[#FFF4D9] p-4 text-sm text-[#825500]"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <div className="space-y-1">
              <p className="font-semibold">
                Registro temporalmente deshabilitado por aviso de privacidad pendiente
              </p>
              <p className="text-xs leading-relaxed">
                La versión oficial del aviso de privacidad institucional aún se
                encuentra pendiente de aprobación administrativa.
              </p>
            </div>
          </div>
        </div>
      ) : policy ? (
        <div className="rounded-2xl border border-[#D8E3E6] bg-[#FBFDFD] p-4">
          <div className="flex items-start gap-3">
            <input
              id="privacy-consent-checkbox"
              type="checkbox"
              checked={accepted}
              disabled={disabled || !policy.registrationAvailable}
              onChange={(event) => onAcceptedChange(event.target.checked)}
              aria-invalid={Boolean(error)}
              className="mt-1 h-4 w-4 shrink-0 rounded border-[#566D77] accent-[#0099A8] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0099A8]"
            />
            <div className="min-w-0 flex-1 space-y-2 text-xs leading-relaxed text-[#566D77]">
              <label
                htmlFor="privacy-consent-checkbox"
                className="block cursor-pointer text-sm font-medium text-[#142E38]"
              >
                Acepto el Aviso de Privacidad y tratamiento institucional de
                datos de UAM Connect{" "}
                {policy.version ? (
                  <span className="font-semibold text-[#007A87]">
                    ({policy.version})
                  </span>
                ) : null}
                .
              </label>
              <p>
                Responsable: {policy.responsible}. Finalidad:{" "}
                {policy.purpose || "Gestión de vinculación laboral institucional."}
              </p>
              <div className="flex flex-wrap items-center gap-3 pt-0.5">
                 {campus ? (
                   <Dialog open={modalOpen} onOpenChange={setModalOpen}>
                     <DialogTrigger asChild>
                       <Button type="button" variant="link" className="min-h-11 px-0">
                         <FileText size={16} aria-hidden="true" /> Leer aviso completo aquí
                       </Button>
                     </DialogTrigger>
                     <DialogContent aria-describedby={undefined} className="campus-overlay max-w-2xl wrap-anywhere">
                       <DialogTitle className="pr-11">{title}</DialogTitle>
                       <div className="grid gap-4">{details}</div>
                       <div className="flex flex-wrap justify-end gap-2 border-t pt-4">
                         <DialogClose asChild><Button type="button" variant="outline">Cerrar</Button></DialogClose>
                         {policy.registrationAvailable && (
                           <DialogClose asChild><Button type="button" onClick={() => onAcceptedChange(true)}>Aceptar y continuar</Button></DialogClose>
                         )}
                       </div>
                     </DialogContent>
                   </Dialog>
                 ) : <button
                  type="button"
                  onClick={() => setModalOpen(true)}
                  className="inline-flex min-h-8 items-center gap-1.5 font-semibold text-[#007A87] underline underline-offset-4 hover:text-[#073F4B] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0099A8]"
                >
                  <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                  Leer aviso completo aquí
                 </button>}
                <Link
                  href="/privacidad"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-8 items-center font-medium text-[#566D77] underline underline-offset-4 hover:text-[#073F4B]"
                >
                  Abrir en página dedicada
                </Link>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {error ? (
        <p role="alert" className="text-xs font-medium text-[#B33232]">
          {error}
        </p>
      ) : null}

      {!campus && modalOpen && policy ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="privacy-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#073F4B]/60 p-4 backdrop-blur-xs"
        >
          <div className="flex max-h-[85dvh] w-full max-w-2xl flex-col rounded-3xl border border-[#D8E3E6] bg-white shadow-xl">
            <div className="flex items-start justify-between gap-4 border-b border-[#D8E3E6] px-6 py-4">
              <div>
                <h2
                  id="privacy-modal-title"
                  className="text-lg font-bold text-[#073F4B]"
                >
                   {title}
                </h2>
                <p className="text-xs text-[#566D77]">{policy.responsible}</p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Cerrar aviso de privacidad"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[#566D77] hover:bg-[#F4F7F8] hover:text-[#073F4B] focus-visible:outline-2 focus-visible:outline-[#0099A8]"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <div className="space-y-4 overflow-y-auto px-6 py-5 text-sm leading-relaxed text-[#142E38]">
               {details}
            </div>

            <div className="flex flex-wrap items-center justify-end gap-3 border-t border-[#D8E3E6] px-6 py-4">
              <Button
                type="button"
                variant="outline"
                onClick={() => setModalOpen(false)}
              >
                Cerrar
              </Button>
              {policy.registrationAvailable ? (
                <Button
                  type="button"
                  onClick={() => {
                    onAcceptedChange(true);
                    setModalOpen(false);
                  }}
                >
                  Aceptar y continuar
                </Button>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
