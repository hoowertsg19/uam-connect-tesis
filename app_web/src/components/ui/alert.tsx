import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Info,
} from "lucide-react";

import { cn } from "@/lib/utils";

const alertVariants = cva(
  "relative flex w-full items-start gap-3 rounded-[12px] border p-4 text-sm leading-relaxed",
  {
    variants: {
      variant: {
        info: "border-[#BAE6E8] bg-[#E7F6F6] text-[#073F4B]",
        success: "border-[#A7F3D0] bg-[#E9F5EE] text-[#17694A]",
        warning: "border-[#FDE68A] bg-[#FFF4D9] text-[#825500]",
        error: "border-[#FECACA] bg-[#FDEEEE] text-[#B33232]",
      },
    },
    defaultVariants: {
      variant: "info",
    },
  },
);

const ALERT_ICONS = {
  info: Info,
  success: CheckCircle2,
  warning: AlertTriangle,
  error: AlertCircle,
} as const;

export interface AlertProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof alertVariants> {
  showIcon?: boolean;
}

export function Alert({
  className,
  variant = "info",
  showIcon = true,
  children,
  ...props
}: AlertProps) {
  const Icon = ALERT_ICONS[variant ?? "info"];
  const role = variant === "error" || variant === "warning" ? "alert" : "status";

  return (
    <div
      data-slot="alert"
      role={role}
      className={cn(alertVariants({ variant }), className)}
      {...props}
    >
      {showIcon && (
        <Icon className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
      )}
      <div className="flex min-w-0 flex-1 flex-col gap-1">{children}</div>
    </div>
  );
}

export function AlertTitle({
  className,
  ...props
}: React.HTMLAttributes<HTMLHeadingElement>) {
  return (
    <h4
      data-slot="alert-title"
      className={cn("text-sm leading-snug font-semibold", className)}
      {...props}
    />
  );
}

export function AlertDescription({
  className,
  ...props
}: React.HTMLAttributes<HTMLParagraphElement>) {
  return (
    <p
      data-slot="alert-description"
      className={cn("text-sm leading-relaxed text-[#566D77]", className)}
      {...props}
    />
  );
}

export { alertVariants };
