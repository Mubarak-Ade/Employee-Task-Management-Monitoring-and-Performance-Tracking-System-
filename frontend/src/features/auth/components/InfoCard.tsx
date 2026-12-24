import type { ReactNode } from "react";
import { Card } from "@/components/ui/card";

export interface InfoCardProps {
  icon: ReactNode;
  title: string;
  children: ReactNode;
  primaryAction: ReactNode;
  secondaryAction?: ReactNode;
}

export function InfoCard({
  icon,
  title,
  children,
  primaryAction,
  secondaryAction,
}: InfoCardProps) {
  return (
    <Card className="flex flex-col gap-5 p-6 sm:p-8">
      <div className="flex flex-col items-center gap-3 text-center">
        <span className="flex size-12 items-center justify-center rounded-md bg-primary-tint text-primary">
          {icon}
        </span>
        <h1 className="font-headline text-headline-lg text-foreground">{title}</h1>
        <div className="flex flex-col gap-2 font-body text-body-sm text-secondary-foreground">
          {children}
        </div>
      </div>
      <div className="flex flex-col gap-2">
        {primaryAction}
        {secondaryAction}
      </div>
    </Card>
  );
}
