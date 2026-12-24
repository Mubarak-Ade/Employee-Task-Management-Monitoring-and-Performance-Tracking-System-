import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function KpiCard({
  label,
  value,
  helper,
  icon,
  iconClassName,
  loading = false,
  error = false,
}: {
  label: string;
  value: ReactNode;
  helper: string;
  icon: ReactNode;
  iconClassName: string;
  loading?: boolean;
  error?: boolean;
}) {
  return (
    <article className="flex h-full flex-col gap-2 rounded-md border border-border bg-card p-5 shadow-sm">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-label text-label-md text-secondary-foreground">
          {label}
        </h2>
        <span className={cn("shrink-0", iconClassName)}>{icon}</span>
      </div>
      {loading ? (
        <>
          <div
            className="h-[34px] w-20 animate-pulse rounded-sm bg-surface-secondary"
            aria-hidden="true"
          />
          <div
            className="h-5 w-40 max-w-full animate-pulse rounded-sm bg-surface-secondary"
            aria-hidden="true"
          />
        </>
      ) : (
        <>
          <p className="font-headline text-headline-lg text-foreground tabular-nums">
            {error ? "—" : value}
          </p>
          <p className="font-body text-body-sm text-muted-foreground tabular-nums">
            {error ? "Unable to load" : helper}
          </p>
        </>
      )}
    </article>
  );
}
