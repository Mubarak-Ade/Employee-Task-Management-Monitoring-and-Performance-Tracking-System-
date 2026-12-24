import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes } from "react-router";
import { ForgotPasswordPage } from "@/features/auth/ForgotPasswordPage";
import { forgotPasswordRequest } from "@/features/auth/api";

vi.mock("@/features/auth/api", () => ({
  getActivationInfo: vi.fn(),
  activateAccountRequest: vi.fn(),
  forgotPasswordRequest: vi.fn(),
  getPasswordResetInfo: vi.fn(),
  resetPasswordRequest: vi.fn(),
}));

const mockedForgot = vi.mocked(forgotPasswordRequest);

function renderForgot() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={["/forgot-password"]}>
        <Routes>
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/login" element={<div>Login page</div>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("ForgotPasswordPage", () => {
  it("validates the email and shows the generic confirmation message", async () => {
    mockedForgot.mockResolvedValue({
      message: "If an account exists for that email, a message has been sent.",
    });
    const user = userEvent.setup();
    renderForgot();

    await user.click(screen.getByRole("button", { name: /send reset link/i }));
    expect(await screen.findByText("Email address is required.")).toBeInTheDocument();
    expect(mockedForgot).not.toHaveBeenCalled();

    await user.type(screen.getByLabelText("Email address"), "  ADA@Example.com ");
    await user.click(screen.getByRole("button", { name: /send reset link/i }));

    await waitFor(() => {
      expect(mockedForgot).toHaveBeenCalledWith("ada@example.com");
    });
    expect(await screen.findByText("Check your email")).toBeInTheDocument();
    expect(
      screen.getByText("If an account exists for that email, a message has been sent."),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /back to sign in/i })).toHaveAttribute(
      "href",
      "/login",
    );
  });

  it("shows a request error without revealing account state", async () => {
    mockedForgot.mockRejectedValue(new Error("Unable to reach the server."));
    const user = userEvent.setup();
    renderForgot();

    await user.type(screen.getByLabelText("Email address"), "ada@example.com");
    await user.click(screen.getByRole("button", { name: /send reset link/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Unable to reach the server.",
    );
  });
});
