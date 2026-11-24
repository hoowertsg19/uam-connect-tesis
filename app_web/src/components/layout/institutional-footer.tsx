import * as React from "react";

import { cn } from "@/lib/utils";

export interface InstitutionalFooterProps {
  className?: string;
}

export function InstitutionalFooter({ className }: InstitutionalFooterProps) {
  return (
    <footer
      className={cn(
        "w-full border-t border-[#D8E3E6] border-b-4 border-b-[#0099A8] bg-white",
        className,
      )}
    >
      <div className="mx-auto flex w-full max-w-[1440px] flex-col gap-2 px-4 py-6 text-xs text-[#566D77] sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
        <p className="font-medium text-[#566D77]">
          Universidad Americana · UAM Connect
        </p>
        <p className="text-[#647982]">Talento que conecta con el futuro.</p>
      </div>
    </footer>
  );
}
