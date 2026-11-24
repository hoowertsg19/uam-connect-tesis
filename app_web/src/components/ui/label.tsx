"use client";

import * as React from "react";
import { Label as LabelPrimitive } from "radix-ui";

import { cn } from "@/lib/utils";

export function Label({
  className,
  ...props
}: React.ComponentProps<typeof LabelPrimitive.Root>) {
  return (
    <LabelPrimitive.Root
      data-slot="label"
      className={cn(
        "inline-flex items-center gap-1.5 text-sm leading-snug font-medium text-[#142E38] select-none peer-disabled:cursor-not-allowed peer-disabled:text-[#566D77]",
        className,
      )}
      {...props}
    />
  );
}
