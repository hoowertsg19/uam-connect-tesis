"use client";

import { useEffect } from "react";
import { legacyFlutterTarget } from "@/lib/legacy-navigation";

export function LegacyFlutterRedirect({ fallback }: { fallback?: string } = {}) {
  useEffect(() => {
    const redirect = () => {
      const target = legacyFlutterTarget(window.location.hash.slice(1)) ?? fallback;
      if (target && target !== window.location.pathname) window.location.replace(target);
    };
    window.addEventListener("hashchange", redirect);
    redirect();
    return () => window.removeEventListener("hashchange", redirect);
  }, [fallback]);
  return fallback ? <a href={fallback}>Continuar a la selección de rol</a> : null;
}
