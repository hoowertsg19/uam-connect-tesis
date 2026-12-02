"use client";

import { useEffect, useState } from "react";

import { Alert } from "@/components/ui/alert";
import { fetchPrivacyPolicy } from "@/features/auth/api/registration-api";

export const SHARED_REVIEW_WARNING_TEXT =
  "Esta cuenta se comparte para la revisión. Si cambias su contraseña, los demás jueces podrían perder acceso. Para probar el registro o la recuperación, utiliza la identidad y el correo de prueba indicados para ese recorrido.";

export function useAcademicPilotNotice(disabled = false): boolean {
  const [pilotActive, setPilotActive] = useState(false);

  useEffect(() => {
    if (disabled) return;
    let active = true;
    const controller = new AbortController();
    void fetchPrivacyPolicy(controller.signal)
      .then((policy) => {
        if (active && policy.status === "academic-pilot") {
          setPilotActive(true);
        }
      })
      .catch(() => {
        // Silencioso: no altera el flujo si el aviso no puede consultarse aún.
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [disabled]);

  return !disabled && pilotActive;
}

export function SharedReviewNotice({
  visible,
  className,
}: {
  visible: boolean;
  className?: string;
}) {
  if (!visible) return null;

  return (
    <Alert
      variant="warning"
      role="note"
      aria-label="Aviso de cuenta compartida"
      className={className}
    >
      <p className="text-xs leading-relaxed sm:text-sm">
        {SHARED_REVIEW_WARNING_TEXT}
      </p>
    </Alert>
  );
}
