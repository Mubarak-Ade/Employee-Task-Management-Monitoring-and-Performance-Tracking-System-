import * as React from "react";
import { BrandMark } from "@/app/layouts/BrandMark";
import { ThemeToggle } from "@/components/shared/theme-toggle";

export { BrandMark } from "@/app/layouts/BrandMark";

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
