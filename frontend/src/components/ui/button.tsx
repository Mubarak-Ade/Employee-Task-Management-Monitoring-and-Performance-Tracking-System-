import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

export const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 rounded-sm font-label text-label-lg whitespace-nowrap transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-background disabled:pointer-events-none disabled:opacity-60 [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        primary: "bg-primary text-primary-foreground hover:bg-primary-hover",
        secondary:
          "bg-card text-foreground border border-border hover:bg-surface-hover",
        outline:
          "border border-border bg-transparent text-foreground hover:bg-surface-hover",
        ghost: "text-secondary-foreground hover:bg-surface-hover hover:text-foreground",
        tertiary: "text-primary hover:bg-surface-hover",
        danger: "bg-danger text-danger-foreground hover:brightness-110",
        success: "bg-success text-success-foreground hover:brightness-110",
        "danger-outline":
          "border border-danger/40 bg-transparent text-danger hover:bg-danger-tint",
      },
      size: {
        sm: "h-8 px-2.5 text-label-md",
        md: "h-9 px-4 py-2",
        lg: "h-10 px-5 text-label-lg",
        icon: "h-9 w-9 p-0",
        "icon-sm": "h-8 w-8 p-0",
      },
    },
    defaultVariants: {
      variant: "primary",
      size: "md",
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
  loading?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, loading = false, disabled, children, onClick, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    if (asChild) {
      return (
        <Comp
          className={cn(
            buttonVariants({ variant, size }),
            loading && "pointer-events-none opacity-60",
            className,
          )}
          ref={ref}
          aria-busy={loading || undefined}
          aria-disabled={disabled || loading || undefined}
          onClick={(event: React.MouseEvent<HTMLButtonElement>) => {
            if (disabled || loading) {
              event.preventDefault();
              return;
            }
            onClick?.(event);
          }}
          {...props}
        >
          {children}
        </Comp>
      );
    }
    return (
      <button
        ref={ref}
        className={cn(buttonVariants({ variant, size }), className)}
        disabled={disabled || loading}
        onClick={onClick}
        {...props}
      >
        {loading ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
        {children}
      </button>
    );
  },
);
Button.displayName = "Button";
