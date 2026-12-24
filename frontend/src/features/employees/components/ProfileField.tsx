import type * as React from "react";
import { cn } from "@/lib/utils";

export function ProfileField({
  label,
  value,
  fullWidth = false,
  tabular = false,
}: {
  label: string;
  value: React.ReactNode;
  fullWidth?: boolean;
  tabular?: boolean;
}) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-1.5", fullWidth && "sm:col-span-2")}>
      <dt className="font-label text-label-md text-secondary-foreground">{label}</dt>
      <dd
        className={cn(
          "flex min-h-9 min-w-0 items-center break-words rounded-sm border border-border bg-surface-secondary px-3 py-2 font-body text-body-sm text-foreground",
          tabular && "tabular-nums",
        )}
      >
        {value}
      </dd>
    </div>
  );
}
