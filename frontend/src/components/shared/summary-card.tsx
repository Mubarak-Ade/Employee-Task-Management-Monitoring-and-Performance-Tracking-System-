import type * as React from "react";
import { cn } from "@/lib/utils";

const TONES: Record<string, string> = {
  primary: "bg-primary-tint text-primary",
  success: "bg-success-tint text-success",
  warning: "bg-warning-tint text-warning",
  danger: "bg-danger-tint text-danger",
  info: "bg-info-tint text-info",
};

export function SummaryCard({
  label,
  value,
  helper,
  icon,
  loading = false,
  tone = "primary",
}: {
  label: string;
  value: React.ReactNode;
  helper?: React.ReactNode;
  icon: React.ReactNode;
  loading?: boolean;
  tone?: "primary" | "success" | "warning" | "danger" | "info";
}) {
  return (
    <article className="flex h-full flex-col justify-between gap-3 rounded-md border border-border bg-card p-5 shadow-sm">
      <header className="flex items-start justify-between gap-2">
        <h2 className="font-headline text-headline-sm text-secondary-foreground">{label}</h2>
        <span className={cn("rounded-sm p-2 [&_svg]:size-4", TONES[tone])}>{icon}</span>
      </header>
      <div className="flex items-end justify-between gap-2">
        {loading ? (
          <div className="h-8 w-20 animate-pulse rounded-sm bg-surface-secondary" />
        ) : (
          <p className="font-headline text-headline-lg tabular-nums text-foreground">{value}</p>
        )}
        {helper ? (
          <span className="pb-0.5 text-label-sm text-muted-foreground">{helper}</span>
        ) : null}
      </div>
    </article>
  );
}
