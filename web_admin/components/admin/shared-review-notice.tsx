"use client";

import { AlertTriangle } from "lucide-react";

export const SHARED_REVIEW_WARNING_TEXT =
  "Esta cuenta se comparte para la revisión. Si cambias su contraseña, los demás jueces podrían perder acceso. Para probar el registro o la recuperación, utiliza la identidad y el correo de prueba indicados para ese recorrido.";

export function SharedReviewNotice({
  visible,
  className = "",
}: {
  visible: boolean;
  className?: string;
}) {
  if (!visible) return null;

  return (
    <div
      role="note"
      aria-label="Aviso de cuenta compartida"
      className={`flex items-start gap-3 rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-xs leading-relaxed text-amber-950 sm:text-sm ${className}`.trim()}
    >
      <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-700" aria-hidden="true" />
      <p>{SHARED_REVIEW_WARNING_TEXT}</p>
    </div>
  );
}
