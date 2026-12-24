import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cleanup, render, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AxiosError, AxiosHeaders, type AxiosResponse, type InternalAxiosRequestConfig } from "axios";
import { AuthSessionBootstrap, connectAuthSessionBridge } from "@/features/auth/session";
import { apiHttp, apiRequest, resetApiClientForTests } from "@/lib/api/client";
import { useAuthStore } from "@/stores/auth-store";

const USER = {
  id: "user-1",
  firstName: "Ada",
  lastName: "Lovelace",
  email: "ada@example.com",
  role: "staff" as const,
  departmentId: "dept-1",
};

const AUTH_PAYLOAD = {
  user: USER,
  permissions: ["tasks:view_assigned"],
  accessToken: "access-1",
  expiresIn: 900,
};

function installAdapter(status: number, data: unknown) {
  apiHttp.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
    const response: AxiosResponse = {
      data,
      status,
      statusText: "",
      headers: new AxiosHeaders({ "Content-Type": "application/json" }),
      config,
    };
    if (status >= 200 && status < 300) return response;
    throw new AxiosError(
      `Request failed with status code ${status}`,
      AxiosError.ERR_BAD_REQUEST,
      config,
      null,
      response,
    );
  };
}

function renderBootstrap() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <AuthSessionBootstrap />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  resetApiClientForTests();
  connectAuthSessionBridge();
  useAuthStore.setState({ status: "loading", user: null, permissions: [] });
});

afterEach(() => {
  cleanup();
  resetApiClientForTests();
});

describe("auth session bootstrap", () => {
  it("restores an authenticated session through TanStack Query", async () => {
    installAdapter(200, { success: true, data: AUTH_PAYLOAD });
    renderBootstrap();

    await waitFor(() => {
      expect(useAuthStore.getState()).toMatchObject({
        status: "authenticated",
        user: USER,
        permissions: AUTH_PAYLOAD.permissions,
      });
    });
  });

  it("becomes unauthenticated when no refresh session exists", async () => {
    installAdapter(401, {
      success: false,
      error: { code: "UNAUTHORIZED", message: "No refresh cookie" },
    });
    renderBootstrap();

    await waitFor(() => {
      expect(useAuthStore.getState()).toMatchObject({
        status: "unauthenticated",
        user: null,
        permissions: [],
      });
    });
  });

  it("marks the store expired when a request loses its session", async () => {
    installAdapter(401, {
      success: false,
      error: { code: "UNAUTHORIZED", message: "Expired" },
    });
    useAuthStore.getState().setSession({ user: USER, permissions: AUTH_PAYLOAD.permissions });

    await expect(apiRequest("/tasks")).rejects.toMatchObject({ code: "SESSION_EXPIRED" });
    expect(useAuthStore.getState()).toMatchObject({
      status: "expired",
      user: null,
      permissions: [],
    });
  });
});
