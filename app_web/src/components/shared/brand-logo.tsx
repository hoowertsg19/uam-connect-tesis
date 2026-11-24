import * as React from "react";

import { cn } from "@/lib/utils";

export type BrandLogoVariant = "connect" | "business" | "jaguar" | "uam";

export interface BrandLogoProps {
  variant?: BrandLogoVariant;
  className?: string;
  alt?: string;
  decorative?: boolean;
  priority?: boolean;
}

/**
 * Renderiza los recursos oficiales de marca copiados de `app_movil/assets/logos/`
 * preservando sus proporciones originales sin redibujos ni distorsión.
 */
export function BrandLogo({
  variant = "connect",
  className,
  alt,
  decorative = false,
  priority = false,
}: BrandLogoProps) {
  if (variant === "connect") {
    return (
      <span
        className={cn(
          "relative block aspect-[181/71] w-[164px] shrink-0 overflow-hidden",
          className,
        )}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/assets/logos/logo_secundario.png"
          alt={decorative ? "" : (alt ?? "Logotipo oficial UAM Connect")}
          aria-hidden={decorative || undefined}
          fetchPriority={priority ? "high" : undefined}
          className="pointer-events-none absolute top-[-58.7%] left-0 h-[217.39%] w-full max-w-none select-none"
        />
      </span>
    );
  }

  if (variant === "business") {
    return (
      <span
        className={cn(
          "relative block aspect-[194/88] w-[194px] shrink-0 overflow-hidden",
          className,
        )}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/assets/logos/logo_for_business.png"
          alt={decorative ? "" : (alt ?? "Logotipo oficial UAM Connect For Business")}
          aria-hidden={decorative || undefined}
          fetchPriority={priority ? "high" : undefined}
          className="pointer-events-none absolute top-[-68.18%] left-0 h-[227.27%] w-full max-w-none select-none"
        />
      </span>
    );
  }

  if (variant === "uam") {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src="/assets/logos/uamletras.png"
        alt={decorative ? "" : (alt ?? "Universidad Americana UAM")}
        aria-hidden={decorative || undefined}
        width={223}
        height={91}
        className={cn("h-8 w-auto shrink-0 object-contain select-none", className)}
      />
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src="/assets/logos/logo.png"
      alt={decorative ? "" : (alt ?? "Emblema Jaguar UAM Connect")}
      aria-hidden={decorative || undefined}
      width={500}
      height={500}
      className={cn("aspect-square h-auto w-28 shrink-0 object-contain select-none", className)}
    />
  );
}
