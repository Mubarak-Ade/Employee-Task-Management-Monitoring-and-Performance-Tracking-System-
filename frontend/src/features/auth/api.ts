import { apiRequest, requestWithMeta } from "@/lib/api/client";
import { clearLocalSession, setAccessToken } from "@/lib/api/session";
import type { AccountTokenInfo, AuthResponse } from "@/lib/api/types";

export async function loginRequest(body: {
  email: string;
  password: string;
}): Promise<AuthResponse> {
  const result = await requestWithMeta<AuthResponse>("/auth/login", {
    method: "POST",
    body,
    auth: false,
    skipRefresh: true,
  });
  setAccessToken(result.data.accessToken, result.data.expiresIn);
  return result.data;
}

export async function logoutRequest(): Promise<void> {
  try {
    await requestWithMeta<void>("/auth/logout", { method: "POST", skipRefresh: true });
  } catch {
    // Local session is cleared regardless of network/revocation outcome.
  } finally {
    clearLocalSession();
  }
}

export function getActivationInfo(token: string): Promise<AccountTokenInfo> {
  return apiRequest<AccountTokenInfo>(
    `/auth/activation/${encodeURIComponent(token)}`,
    { auth: false, skipRefresh: true },
  );
}

export async function activateAccountRequest(body: {
  token: string;
  password: string;
}): Promise<AuthResponse> {
  const result = await requestWithMeta<AuthResponse>("/auth/activation", {
    method: "POST",
    body,
    auth: false,
    skipRefresh: true,
  });
  setAccessToken(result.data.accessToken, result.data.expiresIn);
  return result.data;
}

export function forgotPasswordRequest(email: string): Promise<{ message: string }> {
  return apiRequest<{ message: string }>("/auth/forgot-password", {
    method: "POST",
    body: { email },
    auth: false,
    skipRefresh: true,
  });
}

export function getPasswordResetInfo(token: string): Promise<AccountTokenInfo> {
  return apiRequest<AccountTokenInfo>(
    `/auth/password-reset/${encodeURIComponent(token)}`,
    { auth: false, skipRefresh: true },
  );
}

export async function resetPasswordRequest(body: {
  token: string;
  password: string;
}): Promise<void> {
  await requestWithMeta<void>("/auth/password-reset", {
    method: "POST",
    body,
    auth: false,
    skipRefresh: true,
  });
}
