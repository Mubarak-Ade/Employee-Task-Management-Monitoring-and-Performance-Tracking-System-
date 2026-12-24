import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes } from "react-router";
import { ResetPasswordPage } from "@/features/auth/ResetPasswordPage";
import {
  getPasswordResetInfo,
  resetPasswordRequest,
} from "@/features/auth/api";

vi.mock("@/features/auth/api", () => ({
  getActivationInfo: vi.fn(),
  activateAccountRequest: vi.fn(),
  forgotPasswordRequest: vi.fn(),
  getPasswordResetInfo: vi.fn(),
  resetPasswordRequest: vi.fn(),
}));

const mockedGetInfo = vi.mocked(getPasswordResetInfo);
const mockedReset = vi.mocked(resetPasswordRequest);

function renderReset(entry = "/reset-password?token=reset-token") {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[entry]}>
        <Routes>
          <Route path="/reset-password" element={<ResetPasswordPage />} />
          <Route path="/login" element={<div>Login page</div>} />
          <Route path="/forgot-password" element={<div>Forgot page</div>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("ResetPasswordPage", () => {
  it("validates matching passwords, resets the password and shows success", async () => {
    mockedGetInfo.mockResolvedValue({
      firstName: "Ada",
      lastName: "Lovelace",
      email: "ada@example.com",
      expiresAt: "2026-12-21T13:00:00.000Z",
    });
    mockedReset.mockResolvedValue(undefined);
    const user = userEvent.setup();
    renderReset();

    expect(await screen.findByText("ada@example.com")).toBeInTheDocument();
    expect(mockedGetInfo).toHaveBeenCalledWith("reset-token");

    await user.type(screen.getByLabelText("New password"), "StrongPass123!");
    await user.type(screen.getByLabelText("Confirm password"), "MismatchPass123!");
    await user.click(screen.getByRole("button", { name: /reset password/i }));

    expect(await screen.findByText("Passwords do not match.")).toBeInTheDocument();
    expect(mockedReset).not.toHaveBeenCalled();

    await user.clear(screen.getByLabelText("Confirm password"));
    await user.type(screen.getByLabelText("Confirm password"), "StrongPass123!");
    await user.click(screen.getByRole("button", { name: /reset password/i }));

    await waitFor(() => {
      expect(mockedReset).toHaveBeenCalledWith({
        token: "reset-token",
        password: "StrongPass123!",
      });
    });
    expect(await screen.findByText("Password updated")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /sign in with new password/i }),
    ).toBeInTheDocument();
  });

  it("shows an invalid link state with a request-new-link action", async () => {
    mockedGetInfo.mockRejectedValue(new Error("This link has expired"));
    renderReset();

    expect(await screen.findByText("Reset link unavailable")).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("This link has expired");
    expect(screen.getByRole("link", { name: /request a new reset link/i })).toHaveAttribute(
      "href",
      "/forgot-password",
    );
  });
});
