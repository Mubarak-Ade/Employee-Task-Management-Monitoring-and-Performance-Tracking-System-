import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes } from "react-router";
import { ActivationPage } from "@/features/auth/ActivationPage";
import { activateAccountRequest, getActivationInfo } from "@/features/auth/api";
import { useAuthStore } from "@/stores/auth-store";
import { useUIStore } from "@/stores/ui-store";

vi.mock("@/features/auth/api", () => ({
  getActivationInfo: vi.fn(),
  activateAccountRequest: vi.fn(),
  forgotPasswordRequest: vi.fn(),
  getPasswordResetInfo: vi.fn(),
  resetPasswordRequest: vi.fn(),
}));

const mockedGetInfo = vi.mocked(getActivationInfo);
const mockedActivate = vi.mocked(activateAccountRequest);

const AUTH_RESPONSE = {
  user: {
    id: "user-1",
    firstName: "Ada",
    lastName: "Lovelace",
    email: "ada@example.com",
    role: "staff" as const,
    departmentId: "dept-1",
  },
  permissions: ["tasks:view_assigned"],
  accessToken: "access-1",
  tokenType: "Bearer" as const,
  expiresIn: 900,
};

function renderActivation(entry = "/activation?token=token-123") {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[entry]}>
        <Routes>
          <Route path="/activation" element={<ActivationPage />} />
          <Route path="/" element={<div>Dashboard landed</div>} />
          <Route path="/login" element={<div>Login page</div>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  useUIStore.getState().resetPreferences();
  useAuthStore.setState({ status: "unauthenticated", user: null, permissions: [] });
});

describe("ActivationPage", () => {
  it("validates passwords, then activates the account and signs the user in", async () => {
    mockedGetInfo.mockResolvedValue({
      firstName: "Ada",
      lastName: "Lovelace",
      email: "ada@example.com",
      expiresAt: "2026-12-28T12:00:00.000Z",
    });
    mockedActivate.mockResolvedValue(AUTH_RESPONSE);
    useUIStore.getState().setDefaultLandingPath("/");
    const user = userEvent.setup();
    renderActivation();

    expect(
      await screen.findByText(/Welcome, Ada/),
    ).toBeInTheDocument();
    expect(screen.getByText("ada@example.com")).toBeInTheDocument();
    expect(mockedGetInfo).toHaveBeenCalledWith("token-123");

    await user.type(screen.getByLabelText("New password"), "StrongPass123!");
    await user.type(screen.getByLabelText("Confirm password"), "DifferentPass123!");
    await user.click(screen.getByRole("button", { name: /activate account/i }));

    expect(await screen.findByText("Passwords do not match.")).toBeInTheDocument();
    expect(mockedActivate).not.toHaveBeenCalled();

    await user.clear(screen.getByLabelText("Confirm password"));
    await user.type(screen.getByLabelText("Confirm password"), "StrongPass123!");
    await user.click(screen.getByRole("button", { name: /activate account/i }));

    await waitFor(() => {
      expect(mockedActivate).toHaveBeenCalledWith({
        token: "token-123",
        password: "StrongPass123!",
      });
    });
    expect(await screen.findByText("Dashboard landed")).toBeInTheDocument();
    expect(useAuthStore.getState()).toMatchObject({
      status: "authenticated",
      user: AUTH_RESPONSE.user,
      permissions: AUTH_RESPONSE.permissions,
    });
  });

  it("shows server errors when activation fails", async () => {
    mockedGetInfo.mockResolvedValue({
      firstName: "Ada",
      lastName: "Lovelace",
      email: "ada@example.com",
      expiresAt: "2026-12-28T12:00:00.000Z",
    });
    mockedActivate.mockRejectedValue(new Error("This link has expired"));
    const user = userEvent.setup();
    renderActivation();

    await screen.findByText(/Welcome, Ada/);
    await user.type(screen.getByLabelText("New password"), "StrongPass123!");
    await user.type(screen.getByLabelText("Confirm password"), "StrongPass123!");
    await user.click(screen.getByRole("button", { name: /activate account/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent("This link has expired");
  });

  it("shows an unavailable state for invalid or expired links", async () => {
    mockedGetInfo.mockRejectedValue(new Error("This activation link has expired"));
    renderActivation();

    expect(await screen.findByText("Activation link unavailable")).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("This activation link has expired");
    expect(screen.getByRole("link", { name: /back to sign in/i })).toHaveAttribute(
      "href",
      "/login",
    );
  });

  it("shows an unavailable state when the token is missing", async () => {
    renderActivation("/activation");

    expect(screen.getByText("Activation link unavailable")).toBeInTheDocument();
    expect(mockedGetInfo).not.toHaveBeenCalled();
  });
});
