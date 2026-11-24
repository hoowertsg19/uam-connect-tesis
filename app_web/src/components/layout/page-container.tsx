import * as React from "react";

import { cn } from "@/lib/utils";

export interface PageContainerProps
  extends React.HTMLAttributes<HTMLDivElement> {
  size?: "narrow" | "default" | "wide";
}

const MAX_WIDTH_MAP = {
  narrow: "max-w-[720px]",
  default: "max-w-[1220px]",
  wide: "max-w-[1440px]",
} as const;

export function PageContainer({
  size = "wide",
  className,
  children,
  ...props
}: PageContainerProps) {
  return (
    <div
      className={cn(
        "mx-auto w-full px-4 sm:px-6 lg:px-8",
        MAX_WIDTH_MAP[size],
        className,
      )}
      {...props}
    >
      {children}
    </div>
  );
}
