import type { ReactNode } from "react";
import { AuthLayout } from "@/app/layouts/AuthLayout";
import { Card } from "@/components/ui/card";

export function ErrorPage({
  icon,
  code,
  title,
  description,
  actions,
}: {
  icon: ReactNode;
  code: string;
  title: string;
  description: ReactNode;
  actions: ReactNode;
}) {
  return (
    <AuthLayout>
      <Card className="flex flex-col gap-5 p-6 text-center sm:p-8">
        <div className="flex flex-col items-center gap-3">
          <span className="flex size-14 items-center justify-center rounded-md bg-danger-tint text-danger">
            {icon}
          </span>
          <span className="font-label text-label-md uppercase tracking-widest text-muted-foreground">
            {code}
          </span>
          <h1 className="font-headline text-headline-lg text-foreground">{title}</h1>
          <div className="flex flex-col gap-2 font-body text-body-sm text-secondary-foreground">
            {description}
          </div>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:justify-center">
          {actions}
        </div>
      </Card>
    </AuthLayout>
  );
}
