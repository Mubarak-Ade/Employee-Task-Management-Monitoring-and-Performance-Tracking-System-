import type * as React from "react";
import { Card, CardContent, CardTitle } from "@/components/ui/card";

export function ProfileSection({
  title,
  meta,
  children,
}: {
  title: string;
  meta: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <Card className="flex flex-col" role="region" aria-label={title}>
      <CardContent className="flex flex-1 flex-col gap-5 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
          <CardTitle>{title}</CardTitle>
          <span className="inline-flex items-center gap-1.5 font-label text-label-sm text-secondary-foreground">
            {meta}
          </span>
        </div>
        {children}
      </CardContent>
    </Card>
  );
}
