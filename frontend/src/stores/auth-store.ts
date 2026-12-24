import { create } from "zustand";
import type { AuthResponse, AuthUser } from "@/lib/api/types";
import { hasAnyPermission, hasPermission } from "@/lib/permissions";

export type AuthStatus = "loading" | "authenticated" | "unauthenticated" | "expired";

interface AuthState {
  status: AuthStatus;
  user: AuthUser | null;
  permissions: string[];
  setSession: (data: Pick<AuthResponse, "user" | "permissions">) => void;
  clearSession: (status?: Extract<AuthStatus, "unauthenticated" | "expired">) => void;
  markSessionExpired: () => void;
  acknowledgeExpiry: () => void;
  hasPermission: (permission: string) => boolean;
  hasAnyPermission: (permissions: readonly string[]) => boolean;
}

export const useAuthStore = create<AuthState>()((set, get) => ({
  status: "loading",
  user: null,
  permissions: [],

  setSession: (data) => {
    set({
      status: "authenticated",
      user: data.user,
      permissions: data.permissions,
    });
  },

  clearSession: (status = "unauthenticated") => {
    set({ status, user: null, permissions: [] });
  },

  markSessionExpired: () => {
    set({ status: "expired", user: null, permissions: [] });
  },

  acknowledgeExpiry: () => {
    set({ status: "unauthenticated", user: null, permissions: [] });
  },

  hasPermission: (permission) => hasPermission({ permissions: get().permissions }, permission),
  hasAnyPermission: (permissions) => hasAnyPermission({ permissions: get().permissions }, permissions),
}));

export function useCurrentUser(): AuthUser | null {
  return useAuthStore((state) => state.user);
}

/** Builds the actor shape expected by permission policy helpers. */
export function usePermissionHolder() {
  const user = useAuthStore((state) => state.user);
  const permissions = useAuthStore((state) => state.permissions);
  if (!user) return null;
  return { ...user, permissions };
}
