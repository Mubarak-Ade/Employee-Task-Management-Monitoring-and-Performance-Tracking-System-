import { beforeEach, describe, expect, it } from "vitest";
import { useAuthStore } from "@/stores/auth-store";

const USER = {
  id: "user-1",
  firstName: "Ada",
  lastName: "Lovelace",
  email: "ada@example.com",
  role: "staff" as const,
  departmentId: "dept-1",
};

const PERMISSIONS = ["tasks:view_assigned", "daily_reports:submit"];

beforeEach(() => {
  useAuthStore.setState({ status: "loading", user: null, permissions: [] });
});

describe("auth store", () => {
  it("stores an authenticated session from user and permission data", () => {
    useAuthStore.getState().setSession({ user: USER, permissions: PERMISSIONS });
    expect(useAuthStore.getState()).toMatchObject({
      status: "authenticated",
      user: USER,
      permissions: PERMISSIONS,
    });
  });

  it("clears the session to unauthenticated by default or to an explicit status", () => {
    useAuthStore.getState().setSession({ user: USER, permissions: PERMISSIONS });
    useAuthStore.getState().clearSession();
    expect(useAuthStore.getState()).toMatchObject({
      status: "unauthenticated",
      user: null,
      permissions: [],
    });

    useAuthStore.getState().setSession({ user: USER, permissions: PERMISSIONS });
    useAuthStore.getState().clearSession("expired");
    expect(useAuthStore.getState()).toMatchObject({
      status: "expired",
      user: null,
      permissions: [],
    });
  });

  it("handles expiry and acknowledgement", () => {
    useAuthStore.getState().setSession({ user: USER, permissions: PERMISSIONS });
    useAuthStore.getState().markSessionExpired();
    expect(useAuthStore.getState()).toMatchObject({
      status: "expired",
      user: null,
      permissions: [],
    });

    useAuthStore.getState().acknowledgeExpiry();
    expect(useAuthStore.getState().status).toBe("unauthenticated");
  });

  it("checks permissions through store helpers", () => {
    useAuthStore.getState().setSession({
      user: USER,
      permissions: ["tasks:view_assigned"],
    });
    expect(useAuthStore.getState().hasPermission("tasks:view_assigned")).toBe(true);
    expect(useAuthStore.getState().hasPermission("tasks:create")).toBe(false);
    expect(
      useAuthStore.getState().hasAnyPermission(["tasks:create", "tasks:view_assigned"]),
    ).toBe(true);
    expect(useAuthStore.getState().hasAnyPermission(["tasks:create"])).toBe(false);
  });
});
