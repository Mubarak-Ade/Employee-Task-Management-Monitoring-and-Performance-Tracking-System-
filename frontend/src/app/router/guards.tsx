import type { ReactNode } from "react";
import { Navigate, Outlet, useLocation } from "react-router";
import { Loader2 } from "lucide-react";
import { useAuthStore } from "@/stores/auth-store";

function FullPageLoader({ label = "Restoring your workspace…" }: { label?: string }) {
  return (
    <div
      className="flex min-h-screen flex-col items-center justify-center gap-3 bg-background px-4"
      role="status"
      aria-live="polite"
    >
      <span className="flex size-10 items-center justify-center rounded-md bg-primary-tint text-primary">
        <Loader2 className="size-5 animate-spin" aria-hidden="true" />
      </span>
      <p className="font-body text-body-sm text-muted-foreground">{label}</p>
    </div>
  );
}

export function RequireAuth({ children }: { children?: ReactNode }) {
  const status = useAuthStore((state) => state.status);
  const location = useLocation();

  if (status === "loading") {
    return <FullPageLoader />;
  }
  if (status === "expired") {
    return <Navigate to="/session-expired" replace />;
  }
  if (status === "unauthenticated") {
    const from = `${location.pathname}${location.search}`;
    return (
      <Navigate
        to="/login"
        replace
        state={from && from !== "/" ? { from } : undefined}
      />
    );
  }
  return <>{children ?? <Outlet />}</>;
}

export function GuestOnly({ children }: { children: ReactNode }) {
  const status = useAuthStore((state) => state.status);
  if (status === "loading") {
    return <FullPageLoader label="Checking your session…" />;
  }
  if (status === "authenticated") {
    return <Navigate to="/" replace />;
  }
  if (status === "expired") {
    return <Navigate to="/session-expired" replace />;
  }
  return <>{children}</>;
}

export function RequirePermission({
  anyOf,
  allOf,
  children,
}: {
  anyOf?: readonly string[];
  allOf?: readonly string[];
  children?: ReactNode;
}) {
  const permissions = useAuthStore((state) => state.permissions);
  const allowedAny =
    !anyOf || anyOf.length === 0 || anyOf.some((permission) => permissions.includes(permission));
  const allowedAll =
    !allOf || allOf.length === 0 || allOf.every((permission) => permissions.includes(permission));
  if (!allowedAny || !allowedAll) {
    return <Navigate to="/403" replace />;
  }
  return <>{children ?? <Outlet />}</>;
}
