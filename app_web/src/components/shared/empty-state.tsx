import * as React from "react";
import { Inbox } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export interface EmptyStateProps {
  title: string;
  description: string;
  icon?: React.ReactNode;
  action?: React.ReactNode;
  actionLabel?: string;
  onAction?: () => void;
  className?: string;
}

export function EmptyState({
  title,
  description,
  icon,
  action,
  actionLabel,
  onAction,
  className,
}: EmptyStateProps) {
  return (
    <div
      role="status"
      className={cn(
        "flex flex-col items-start gap-3 rounded-[12px] border border-[#D8E3E6] bg-[#F4F7F8] p-6 text-[#566D77]",
        className,
      )}
    >
      <div className="flex size-10 items-center justify-center rounded-[10px] bg-white text-[#007A87] shadow-xs">
        {icon ?? <Inbox className="size-5" aria-hidden="true" />}
      </div>
      <div className="flex flex-col gap-1">
        <h3 className="text-lg leading-snug font-semibold text-[#14343E]">
          {title}
        </h3>
        <p className="text-sm leading-relaxed text-[#566D77]">{description}</p>
      </div>
      {action ??
        (actionLabel && onAction && (
          <Button variant="secondary" size="sm" onClick={onAction}>
            {actionLabel}
          </Button>
        ))}
    </div>
  );
}
