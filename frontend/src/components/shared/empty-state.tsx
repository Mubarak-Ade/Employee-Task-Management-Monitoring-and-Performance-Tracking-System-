import type * as React from "react";
import { Inbox } from "lucide-react";
import { cn } from "@/lib/utils";

export interface EmptyStateProps {
  title: string;
  description?: string;
  icon?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}

export function EmptyState({ title, description, icon, action, className }: EmptyStateProps) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center gap-3 px-6 py-12 text-center",
        className,
      )}
    >
      <span className="flex size-11 items-center justify-center rounded-md bg-surface-secondary text-muted-foreground">
        {icon ?? <Inbox className="size-5" aria-hidden="true" />}
      </span>
      <div className="flex max-w-md flex-col gap-1">
        <h3 className="font-headline text-headline-sm text-foreground">{title}</h3>
        {description ? (
          <p className="font-body text-body-sm text-muted-foreground">{description}</p>
        ) : null}
      </div>
      {action ? <div className="mt-1">{action}</div> : null}
    </div>
  );
}
