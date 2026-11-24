import * as React from "react";
import { Loader2 } from "lucide-react";

import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

export interface LoadingStateProps {
  title?: string;
  description?: string;
  variant?: "skeleton" | "spinner";
  rows?: number;
  className?: string;
}

export function LoadingState({
  title = "Cargando información",
  description = "Estamos preparando los datos de tu espacio UAM Connect.",
  variant = "skeleton",
  rows = 3,
  className,
}: LoadingStateProps) {
  if (variant === "spinner") {
    return (
      <div
        role="status"
        aria-live="polite"
        className={cn(
          "flex flex-col items-center justify-center gap-3 rounded-[12px] border border-[#D8E3E6] bg-white p-8 text-center",
          className,
        )}
      >
        <Loader2
          className="size-7 animate-spin text-[#007985]"
          aria-hidden="true"
        />
        <div className="flex flex-col gap-1">
          <p className="text-sm font-semibold text-[#14343E]">{title}</p>
          <p className="text-sm text-[#566D77]">{description}</p>
        </div>
      </div>
    );
  }

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={title}
      className={cn(
        "flex flex-col gap-4 rounded-[12px] border border-[#D8E3E6] bg-white p-6",
        className,
      )}
    >
      <span className="sr-only">{title}</span>
      {Array.from({ length: rows }).map((_, index) => (
        <div key={index} className="flex flex-col gap-2">
          <Skeleton className="h-4 w-3/4 max-w-[280px]" />
          <Skeleton className="h-4 w-full max-w-[340px]" />
          <Skeleton className="h-4 w-1/2 max-w-[200px]" />
        </div>
      ))}
    </div>
  );
}
