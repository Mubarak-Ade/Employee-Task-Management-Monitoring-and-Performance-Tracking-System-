import * as React from "react";
import { Link } from "react-router";
import { Layers } from "lucide-react";
import { ThemeToggle } from "@/components/shared/theme-toggle";
import { cn } from "@/lib/utils";

export function BrandMark({
  compact = false,
  variant = "auth",
}: {
  compact?: boolean;
  variant?: "auth" | "sidebar";
}) {
  const isSidebar = variant === "sidebar";

  return (
    <Link
      to="/"
      className="flex items-center gap-3 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      aria-label="empts home"
    >
      <span
        className={cn(
          "flex shrink-0 items-center justify-center rounded bg-primary text-primary-foreground",
          isSidebar ? "size-8" : "size-9",
        )}
      >
        <Layers className="size-4" aria-hidden="true" />
      </span>
      {!compact ? (
        isSidebar ? (
          <span className="whitespace-nowrap font-headline text-headline-sm text-foreground">
            empts
          </span>
        ) : (
          <span className="flex flex-col leading-tight">
            <span className="font-headline text-headline-sm text-foreground">empts</span>
            <span className="font-label text-label-sm text-muted-foreground">
              Enterprise Ops Platform
            </span>
          </span>
        )
      ) : null}
    </Link>
  );
}

export function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col justify-between bg-background p-4 sm:p-6">
      <header className="mx-auto flex w-full max-w-screen-xl items-center justify-between gap-4">
        <BrandMark />
        <ThemeToggle />
      </header>
      <main className="mx-auto my-8 w-full max-w-md">{children}</main>
      <footer className="mx-auto w-full max-w-screen-xl text-center">
        <p className="font-body text-body-sm text-muted-foreground">
          © 2026 empts · Enterprise Operations &amp; Task System
        </p>
      </footer>
    </div>
  );
}
