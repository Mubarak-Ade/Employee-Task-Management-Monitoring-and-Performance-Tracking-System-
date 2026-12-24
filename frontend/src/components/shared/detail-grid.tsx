import type * as React from "react";
import { cn } from "@/lib/utils";

export function DetailGrid({
  items,
  columns = 2,
}: {
  items: Array<{ label: string; value: React.ReactNode; fullWidth?: boolean }>;
  columns?: 2 | 3;
}) {
  return (
    <dl
      className={cn(
        "grid grid-cols-1 gap-x-6 gap-y-4",
        columns === 3 ? "sm:grid-cols-2 lg:grid-cols-3" : "sm:grid-cols-2",
      )}
    >
      {items.map((item) => (
        <div
          key={item.label}
          className={cn("flex min-w-0 flex-col gap-1", item.fullWidth && "sm:col-span-2")}
        >
          <dt className="font-label text-label-sm uppercase tracking-wide text-muted-foreground">
            {item.label}
          </dt>
          <dd className="break-words font-body text-body-md text-foreground">{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}
