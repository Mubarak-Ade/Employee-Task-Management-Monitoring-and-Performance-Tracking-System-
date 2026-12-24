import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  activateAccountRequest,
  forgotPasswordRequest,
  loginRequest,
  logoutRequest,
} from "@/features/auth/api";
import { queryKeys } from "@/lib/api/keys";
import { restoreSession } from "@/lib/api/session";
import type { AuthResponse, AuthUser } from "@/lib/api/types";
import { useAuthStore } from "@/stores/auth-store";

export interface LoginCredentials {
  email: string;
  password: string;
}

export interface ActivationCredentials {
  token: string;
  password: string;
}

function clearNonAuthQueries(queryClient: ReturnType<typeof useQueryClient>): void {
  queryClient.removeQueries({
    predicate: (query) => query.queryKey[0] !== "auth",
  });
}

export function useLoginMutation() {
  const setSession = useAuthStore((state) => state.setSession);
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (credentials: LoginCredentials) => loginRequest(credentials),
    onSuccess: (data) => {
      clearNonAuthQueries(queryClient);
      setSession({
        user: data.user as AuthUser,
        permissions: data.permissions,
      });
      queryClient.setQueryData(queryKeys.auth.session, data);
    },
  });
}

export function useActivateAccountMutation() {
  const setSession = useAuthStore((state) => state.setSession);
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (credentials: ActivationCredentials) =>
      activateAccountRequest(credentials),
    onSuccess: (data: AuthResponse) => {
      clearNonAuthQueries(queryClient);
      setSession({
        user: data.user,
        permissions: data.permissions,
      });
      queryClient.setQueryData(queryKeys.auth.session, data);
    },
  });
}

export function useLogoutMutation() {
  const clearSession = useAuthStore((state) => state.clearSession);
  return useMutation({
    mutationFn: () => logoutRequest(),
    onSettled: () => {
      clearSession();
    },
  });
}

export function useForgotPasswordMutation() {
  return useMutation({
    mutationFn: (email: string) => forgotPasswordRequest(email),
  });
}

export function useAuthSessionRestoreQuery(enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.auth.session,
    queryFn: () => restoreSession(),
    enabled,
    retry: false,
    staleTime: Infinity,
    refetchOnMount: false,
    refetchOnReconnect: false,
    refetchOnWindowFocus: false,
  });
}
