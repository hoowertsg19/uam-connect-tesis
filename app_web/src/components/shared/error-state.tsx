import * as React from "react";
import { AlertCircle, RefreshCw } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export interface ErrorStateProps {
  title?: string;
  description: string;
  retryLabel?: string;
  onRetry?: () => void;
  className?: string;
}

export function ErrorState({
  title = "No se pudo cargar la información",
  description,
  retryLabel = "Reintentar",
  onRetry,
  className,
}: ErrorStateProps) {
  return (
    <div
      role="alert"
      className={cn(
        "flex flex-col items-start gap-3 rounded-[12px] border border-[#FECACA] bg-[#FDEEEE] p-6",
        className,
      )}
    >
      <div className="flex items-center gap-2.5 text-[#B33232]">
        <AlertCircle className="size-5 shrink-0" aria-hidden="true" />
        <h3 className="text-lg leading-snug font-semibold">{title}</h3>
      </div>
      <p className="text-sm leading-relaxed text-[#566D77]">{description}</p>
      {onRetry && (
        <Button variant="secondary" size="sm" onClick={onRetry}>
          <RefreshCw className="size-4" aria-hidden="true" />
          {retryLabel}
        </Button>
      )}
    </div>
  );
}
