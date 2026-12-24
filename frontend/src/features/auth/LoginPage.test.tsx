import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes } from "react-router";
import { LoginPage } from "@/features/auth/LoginPage";
import { useAuthStore } from "@/stores/auth-store";
import { useUIStore } from "@/stores/ui-store";

const clientMocks = vi.hoisted(() => ({
  loginRequest: vi.fn(),
}));

vi.mock("@/features/auth/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/features/auth/api")>();
  return {
    ...actual,
    loginRequest: clientMocks.loginRequest,
  };
});

const mockedLogin = clientMocks.loginRequest;

const AUTH_PAYLOAD = {
  user: {
    id: "user-1",
    firstName: "Ada",
    lastName: "Lovelace",
    email: "ada@example.com",
    role: "staff",
    departmentId: "dept-1",
  },
  permissions: ["tasks:view_assigned"],
  accessToken: "access-1",
  tokenType: "Bearer",
  expiresIn: 900,
};

function renderLogin() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={["/login"]}>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/" element={<div>Dashboard landed</div>} />
          <Route path="/tasks" element={<div>Tasks landed</div>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  useUIStore.getState().resetPreferences();
  useAuthStore.setState({
    status: "unauthenticated",
    user: null,
    permissions: [],
  });
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  useUIStore.getState().resetPreferences();
  useAuthStore.setState({
    status: "unauthenticated",
    user: null,
    permissions: [],
  });
});

describe("LoginPage form validation", () => {
  it("shows required errors and does not submit an empty form", async () => {
    const user = userEvent.setup();
    renderLogin();

    await user.click(screen.getByRole("button", { name: /sign in/i }));

    expect(await screen.findByText("Email address is required")).toBeInTheDocument();
    expect(screen.getByText("Password is required.")).toBeInTheDocument();
    expect(mockedLogin).not.toHaveBeenCalled();
  });

  it("validates the email format", async () => {
    const user = userEvent.setup();
    renderLogin();

    await user.type(screen.getByLabelText(/email address/i), "not-an-email");
    await user.type(screen.getByLabelText(/^password$/i), "secret-password");
    await user.click(screen.getByRole("button", { name: /sign in/i }));

    expect(
      await screen.findByText("Please enter a valid work email address."),
    ).toBeInTheDocument();
    expect(mockedLogin).not.toHaveBeenCalled();
  });

  it("submits trimmed lowercase credentials and uses the default landing page", async () => {
    mockedLogin.mockResolvedValueOnce(AUTH_PAYLOAD);
    useUIStore.getState().setDefaultLandingPath("/tasks");
    const user = userEvent.setup();
    renderLogin();

    await user.type(screen.getByLabelText(/email address/i), "  ADA@Example.com ");
    await user.type(screen.getByLabelText(/^password$/i), "secret-password");
    await user.click(screen.getByRole("button", { name: /sign in/i }));

    await waitFor(() => {
      expect(mockedLogin).toHaveBeenCalledWith({
        email: "ada@example.com",
        password: "secret-password",
      });
    });
    expect(await screen.findByText("Tasks landed")).toBeInTheDocument();
    expect(useAuthStore.getState()).toMatchObject({
      status: "authenticated",
      user: AUTH_PAYLOAD.user,
      permissions: AUTH_PAYLOAD.permissions,
    });
  });

  it("shows authentication failures from the server", async () => {
    mockedLogin.mockRejectedValueOnce(new Error("Invalid email or password"));
    const user = userEvent.setup();
    renderLogin();

    await user.type(screen.getByLabelText(/email address/i), "ada@example.com");
    await user.type(screen.getByLabelText(/^password$/i), "wrong-password");
    await user.click(screen.getByRole("button", { name: /sign in/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Invalid email or password",
    );
  });

  it("toggles password visibility accessibly", async () => {
    const user = userEvent.setup();
    renderLogin();
    const password = screen.getByLabelText(/^password$/i);
    expect(password).toHaveAttribute("type", "password");

    await user.click(screen.getByRole("button", { name: "Show password" }));
    expect(password).toHaveAttribute("type", "text");

    await user.click(screen.getByRole("button", { name: "Hide password" }));
    expect(password).toHaveAttribute("type", "password");
  });
});
