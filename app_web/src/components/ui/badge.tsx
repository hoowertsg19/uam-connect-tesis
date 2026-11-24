import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex max-w-full items-center justify-center gap-1 rounded-[9px] px-3 py-1 text-center text-xs leading-tight font-semibold whitespace-normal",
  {
    variants: {
      variant: {
        published: "bg-[#E6F5EE] text-[#056044]",
        draft: "bg-[#F0F3F4] text-[#536F79]",
        pending: "bg-[#FFF4DB] text-[#8A5400]",
        rejected: "bg-[#FFF0F0] text-[#AD3434]",
        brand: "bg-[#E7F6F6] text-[#007A87]",
        neutral: "border border-[#D8E3E6] bg-[#F4F7F8] text-[#566D77]",
      },
    },
    defaultVariants: {
      variant: "neutral",
    },
  },
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return (
    <span
      data-slot="badge"
      className={cn(badgeVariants({ variant }), className)}
      {...props}
    />
  );
}

export { badgeVariants };
