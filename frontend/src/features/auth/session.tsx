import { useEffect } from "react";
import { useAuthSessionRestoreQuery } from "@/features/auth/queries";
import { configureSessionHandlers } from "@/lib/api/session";
import type { AuthUser } from "@/lib/api/types";
import { useAuthStore } from "@/stores/auth-store";

// Keep the in-memory API session and the client auth store in sync. The access
// token is never persisted or exposed through the store.
export function connectAuthSessionBridge(): void {
  configureSessionHandlers({
    onTokenRefreshed: (data) => {
      useAuthStore.getState().setSession({
        user: data.user as AuthUser,
        permissions: data.permissions,
      });
    },
    onSessionExpired: () => {
      useAuthStore.getState().markSessionExpired();
    },
  });
}

connectAuthSessionBridge();

/**
 * Restores the initial session through TanStack Query during app bootstrap.
 * The refresh cookie is HttpOnly and only read by the API client.
 */
export function AuthSessionBootstrap() {
  const status = useAuthStore((state) => state.status);
  const setSession = useAuthStore((state) => state.setSession);
  const clearSession = useAuthStore((state) => state.clearSession);

  const query = useAuthSessionRestoreQuery(status === "loading");

  useEffect(() => {
    if (status !== "loading" || query.isPending) return;
    if (query.data) {
      setSession({
        user: query.data.user as AuthUser,
        permissions: query.data.permissions,
      });
      return;
    }
    clearSession("unauthenticated");
  }, [status, query.isPending, query.data, setSession, clearSession]);

  return null;
}
