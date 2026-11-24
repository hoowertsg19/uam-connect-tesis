import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { Loader2 } from "lucide-react";
import { Slot } from "radix-ui";

import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex max-w-full shrink-0 cursor-pointer items-center justify-center gap-2 rounded-[8px] border border-transparent text-center text-sm font-medium whitespace-normal sm:whitespace-nowrap transition-[background-color,border-color,color,box-shadow,transform] duration-140 outline-none select-none focus-visible:ring-3 focus-visible:ring-[#0099A8] focus-visible:ring-offset-2 disabled:pointer-events-none disabled:cursor-not-allowed [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        primary:
          "bg-[#007985] text-white hover:bg-[#142E38] active:translate-y-px disabled:bg-[#D8E3E6] disabled:text-[#566D77]",
        default:
          "bg-[#007985] text-white hover:bg-[#142E38] active:translate-y-px disabled:bg-[#D8E3E6] disabled:text-[#566D77]",
        secondary:
          "border-[#D8E3E6] bg-white text-[#007985] hover:bg-[#E7F6F6] focus-visible:border-[#007985] disabled:bg-[#F4F7F8] disabled:text-[#566D77]",
        outline:
          "border-[#D8E3E6] bg-white text-[#142E38] hover:bg-[#F0FAFB] hover:border-[#0099A8] disabled:bg-[#F4F7F8] disabled:text-[#566D77]",
        ghost:
          "bg-transparent text-[#142E38] hover:bg-[#E7F6F6] hover:text-[#007A87] disabled:text-[#566D77]",
        destructive:
          "bg-[#B33232] text-white hover:bg-[#8E2424] disabled:bg-[#FDEEEE] disabled:text-[#B33232]/60",
        link: "h-auto rounded-sm px-1 py-0.5 text-[#007A87] underline-offset-4 hover:underline",
      },
      size: {
        default: "min-h-11 px-5 py-2.5",
        sm: "min-h-9 px-3.5 py-2 text-xs",
        lg: "min-h-12 px-6 py-3 text-base",
        icon: "size-11",
      },
    },
    defaultVariants: {
      variant: "primary",
      size: "default",
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
  loading?: boolean;
}

export function Button({
  className,
  variant,
  size,
  asChild = false,
  loading = false,
  disabled,
  children,
  ...props
}: ButtonProps) {
  if (asChild) {
    return (
      <Slot.Root
        data-slot="button"
        className={cn(buttonVariants({ variant, size, className }))}
        aria-disabled={disabled || loading || undefined}
        {...props}
      >
        {children}
      </Slot.Root>
    );
  }

  return (
    <button
      data-slot="button"
      type={props.type ?? "button"}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    >
      {loading && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
      {children}
    </button>
  );
}

export { buttonVariants };
