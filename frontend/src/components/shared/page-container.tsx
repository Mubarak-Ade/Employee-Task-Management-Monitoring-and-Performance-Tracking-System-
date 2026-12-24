import type * as React from "react";
import { cn } from "@/lib/utils";

export function PageContainer({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <main
      className={cn(
        "mx-auto flex w-full max-w-screen-2xl flex-1 flex-col gap-6 p-4 sm:p-6 lg:p-8",
        className,
      )}
    >
      {children}
    </main>
  );
}
