import * as React from "react";

import { cn } from "@/lib/utils";

export type InputProps = React.InputHTMLAttributes<HTMLInputElement>;

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, type = "text", ...props }, ref) => {
    return (
      <input
        ref={ref}
        type={type}
        data-slot="input"
        className={cn(
          "flex min-h-11 w-full rounded-[8px] border border-[#D8E3E6] bg-white px-3 py-2.5 text-sm text-[#142E38] transition-[border-color,box-shadow,background-color] duration-140 outline-none placeholder:text-[#566D77] focus-visible:border-2 focus-visible:border-[#007985] focus-visible:ring-2 focus-visible:ring-[#0099A8]/20 disabled:cursor-not-allowed disabled:bg-[#F4F7F8] disabled:text-[#566D77] aria-invalid:border-[#B33232] aria-invalid:ring-2 aria-invalid:ring-[#B33232]/20",
          className,
        )}
        {...props}
      />
    );
  },
);

Input.displayName = "Input";
