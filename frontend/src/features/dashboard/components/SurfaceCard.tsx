import type { ReactNode } from "react";

export function SurfaceCard({
  children,
  ariaLabelledBy,
}: {
  children: ReactNode;
  ariaLabelledBy?: string;
}) {
  return (
    <article
      aria-labelledby={ariaLabelledBy}
      className="flex flex-col gap-4 rounded-md border border-border bg-card p-6 shadow-sm"
    >
      {children}
    </article>
  );
}
