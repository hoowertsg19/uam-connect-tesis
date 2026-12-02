import * as React from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";

import { BrandLogo, type BrandLogoSize } from "@/components/shared/brand-logo";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export interface PublicHeaderProps {
  activeTrack?: "neutral" | "participant" | "company";
  backHref?: string;
  backLabel?: string;
  showTrackLinks?: boolean;
  showLoginButton?: boolean;
  logoVariant?: "connect" | "business";
  logoSize?: BrandLogoSize;
  logoHref?: "/" | "/role-selection";
  className?: string;
}

export function PublicHeader({
  activeTrack = "neutral",
  backHref,
  backLabel = "Volver",
  showTrackLinks = true,
  showLoginButton = true,
  logoVariant = "connect",
  logoSize = "default",
  logoHref = "/role-selection",
  className,
}: PublicHeaderProps) {
  const hasNavigationContent = showTrackLinks || Boolean(backHref) || showLoginButton;

  return (
    <header
      className={cn(
        "w-full border-b-[3px] border-[#0099A8] bg-white",
        className,
      )}
    >
      <div className="mx-auto flex w-full max-w-[1440px] flex-wrap items-center justify-between gap-2 px-4 py-3 sm:gap-4 sm:px-6 lg:px-8 lg:py-4">
        <Link
          href={logoHref}
          prefetch={logoHref === "/" ? false : undefined}
          aria-label={`${logoVariant === "business" ? "UAM Connect For Business" : "UAM Connect"} — ${logoHref === "/" ? "Inicio" : "Selección de rol"}`}
          className="inline-flex min-w-0 max-w-full items-center rounded-[10px] p-1 transition-opacity hover:opacity-90"
        >
          <BrandLogo
            variant={logoVariant}
            size={logoSize}
            className={cn("max-w-full shrink", logoSize === "default" && "w-[142px] sm:w-[164px]", logoVariant === "business" && "lg:hidden")}
            decorative
            priority
          />
          {logoVariant === "business" && (
            <BrandLogo variant="connect" className="hidden w-[164px] max-w-full shrink lg:block" decorative priority />
          )}
        </Link>

        {hasNavigationContent && (
          <nav
            aria-label="Navegación pública"
            className="flex flex-wrap items-center gap-3 sm:gap-6"
          >
            {showTrackLinks && (
              <div className="hidden items-center gap-6 md:flex">
                <Link
                  href="/login"
                  className={cn(
                    "text-sm font-medium transition-colors hover:text-[#007985]",
                    activeTrack === "participant"
                      ? "text-[#007985] underline decoration-2 underline-offset-8"
                      : "text-[#142E38]",
                  )}
                >
                  Talento UAM
                </Link>
                <Link
                  href="/company-login"
                  className={cn(
                    "text-sm font-medium transition-colors hover:text-[#007985]",
                    activeTrack === "company"
                      ? "text-[#007985] underline decoration-2 underline-offset-8"
                      : "text-[#142E38]",
                  )}
                >
                  Para empresas
                </Link>
              </div>
            )}

            {backHref ? (
              <Button asChild variant="secondary" size="sm">
                <Link href={backHref}>
                  <ArrowLeft className="size-4" aria-hidden="true" />
                  {backLabel}
                </Link>
              </Button>
            ) : showLoginButton ? (
              <Button asChild variant="primary">
                <Link href="/role-selection">Iniciar sesión</Link>
              </Button>
            ) : null}
          </nav>
        )}
      </div>
    </header>
  );
}

export function SkipToMainLink() {
  return (
    <a
      href="#main-content"
      className="sr-only focus:not-sr-only focus:fixed focus:inset-s-2 focus:top-2 focus:z-50 focus:max-w-[calc(100%-1rem)] focus:rounded-md focus:bg-white focus:px-3 focus:py-2 focus:text-[#073F4B]"
    >
      Saltar al contenido
    </a>
  );
}
