import * as React from "react";
import { AlertCircle, CheckCircle2, Info, TriangleAlert } from "lucide-react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const alertVariants = cva(
  "flex items-start gap-3 rounded-sm border px-4 py-3 text-body-sm",
  {
    variants: {
      variant: {
        info: "border-info/30 bg-info-tint text-foreground [&_svg]:text-info",
        success: "border-success/30 bg-success-tint text-foreground [&_svg]:text-success",
        warning: "border-warning/30 bg-warning-tint text-foreground [&_svg]:text-warning",
        danger: "border-danger/40 bg-danger-tint text-foreground [&_svg]:text-danger",
      },
    },
    defaultVariants: { variant: "info" },
  },
);

const icons = {
  info: Info,
  success: CheckCircle2,
  warning: TriangleAlert,
  danger: AlertCircle,
} as const;

export interface AlertProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof alertVariants> {
  title?: string;
  role?: "alert" | "status";
}

export function Alert({ className, variant = "info", title, children, role, ...props }: AlertProps) {
  const Icon = icons[variant ?? "info"];
  return (
    <div
      role={role ?? (variant === "danger" ? "alert" : "status")}
      className={cn(alertVariants({ variant }), className)}
      {...props}
    >
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <div className="flex min-w-0 flex-col gap-0.5">
        {title ? <span className="font-label text-label-md text-foreground">{title}</span> : null}
        {children ? <div className="text-body-sm text-secondary-foreground">{children}</div> : null}
      </div>
    </div>
  );
}
