import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes } from "react-router";
import { listDepartments } from "@/features/departments/api";
import {
  getEmployee,
  resendEmployeeInvitation,
  revokeEmployeeInvitation,
  sendEmployeePasswordReset,
} from "@/features/employees/api";
import { EmployeeDetailPage } from "@/features/employees/EmployeeDetailPage";
import type { UserRecord } from "@/lib/api/types";
import { PERMISSIONS } from "@/lib/permissions";
import { useAuthStore } from "@/stores/auth-store";

vi.mock("@/features/employees/api", () => ({
  getEmployee: vi.fn(),
  createEmployee: vi.fn(),
  updateEmployee: vi.fn(),
  resendEmployeeInvitation: vi.fn(),
  revokeEmployeeInvitation: vi.fn(),
  sendEmployeePasswordReset: vi.fn(),
  listEmployees: vi.fn(),
}));

vi.mock("@/features/departments/api", () => ({
  listDepartments: vi.fn(),
}));

const mockedGetEmployee = vi.mocked(getEmployee);
const mockedResend = vi.mocked(resendEmployeeInvitation);
const mockedRevoke = vi.mocked(revokeEmployeeInvitation);
const mockedReset = vi.mocked(sendEmployeePasswordReset);
const mockedDepartments = vi.mocked(listDepartments);

const originalAuthState = useAuthStore.getState();

const BASE_EMPLOYEE: UserRecord = {
  id: "user-1",
  firstName: "Ada",
  lastName: "Lovelace",
  email: "ada@example.com",
  role: "staff",
  departmentId: "dept-1",
  isActive: true,
  hasPassword: false,
  invitationPending: true,
  invitationExpiresAt: "2026-12-28T12:00:00.000Z",
  createdAt: "2026-12-21T12:00:00.000Z",
  updatedAt: "2026-12-21T12:00:00.000Z",
};

function renderDetail() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={["/employees/user-1"]}>
        <Routes>
          <Route path="/employees/:id" element={<EmployeeDetailPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

function setAdminSession() {
  useAuthStore.setState({
    status: "authenticated",
    user: {
      id: "admin-1",
      firstName: "Super",
      lastName: "Admin",
      email: "admin@example.com",
      role: "super_admin",
      departmentId: null,
    },
    permissions: [
      PERMISSIONS.EMPLOYEES_MANAGE_ALL,
      PERMISSIONS.EMPLOYEES_VIEW_ALL,
      PERMISSIONS.DEPARTMENTS_VIEW_ALL,
    ],
  });
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  useAuthStore.setState({
    status: originalAuthState.status,
    user: originalAuthState.user,
    permissions: originalAuthState.permissions,
  });
});

describe("EmployeeDetailPage account access actions", () => {
  it("shows pending activation state and supports resending and revoking an invitation", async () => {
    setAdminSession();
    mockedDepartments.mockResolvedValue({
      items: [],
      pagination: { page: 1, limit: 100, total: 0, totalPages: 0 },
    });
    mockedGetEmployee.mockResolvedValue(BASE_EMPLOYEE);
    mockedResend.mockResolvedValue({
      activationUrl: "http://localhost:5173/activation?token=new-token",
      expiresAt: "2026-12-28T12:00:00.000Z",
    });
    mockedRevoke.mockResolvedValue(undefined);

    const user = userEvent.setup();
    renderDetail();

    expect(await screen.findByText("Account Access")).toBeInTheDocument();
    expect(screen.getByText("The employee has not set a password yet.")).toBeInTheDocument();
    expect(screen.getByText("Resend invitation")).toBeInTheDocument();
    const revokeButton = screen.getByRole("button", { name: /revoke invitation/i });
    expect(revokeButton).toBeEnabled();

    await user.click(screen.getByRole("button", { name: /resend invitation/i }));

    expect(
      await screen.findByLabelText("Activation link"),
    ).toHaveValue("http://localhost:5173/activation?token=new-token");
    expect(mockedResend).toHaveBeenCalledWith("user-1");

    await user.click(screen.getByRole("button", { name: /^done$/i }));
    await waitFor(() => {
      expect(screen.queryByLabelText("Activation link")).not.toBeInTheDocument();
    });

    await user.click(screen.getByRole("button", { name: /revoke invitation/i }));
    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: /revoke invitation/i }));

    await waitFor(() => {
      expect(mockedRevoke).toHaveBeenCalledWith("user-1");
    });
  });

  it("sends a password reset link for an activated employee", async () => {
    setAdminSession();
    mockedDepartments.mockResolvedValue({
      items: [],
      pagination: { page: 1, limit: 100, total: 0, totalPages: 0 },
    });
    mockedGetEmployee.mockResolvedValue({
      ...BASE_EMPLOYEE,
      hasPassword: true,
      invitationPending: false,
      invitationExpiresAt: null,
    });
    mockedReset.mockResolvedValue({
      resetUrl: "http://localhost:5173/reset-password?token=reset-token",
      expiresAt: "2026-12-22T13:00:00.000Z",
    });

    const user = userEvent.setup();
    renderDetail();

    expect(await screen.findByText("Password sign-in is configured.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /resend invitation/i })).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /send password reset/i }));

    expect(await screen.findByLabelText("Password reset link")).toHaveValue(
      "http://localhost:5173/reset-password?token=reset-token",
    );
    expect(mockedReset).toHaveBeenCalledWith("user-1");
  });

  it("hides lifecycle actions for read-only viewers", async () => {
    useAuthStore.setState({
      status: "authenticated",
      user: {
        id: "staff-2",
        firstName: "Read",
        lastName: "Only",
        email: "read@example.com",
        role: "staff",
        departmentId: "dept-1",
      },
      permissions: [PERMISSIONS.EMPLOYEES_VIEW_SELF],
    });
    mockedDepartments.mockResolvedValue({
      items: [],
      pagination: { page: 1, limit: 100, total: 0, totalPages: 0 },
    });
    mockedGetEmployee.mockResolvedValue(BASE_EMPLOYEE);

    renderDetail();

    expect(await screen.findByText("Account Access")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /resend invitation/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /revoke invitation/i }),
    ).not.toBeInTheDocument();
  });
});
