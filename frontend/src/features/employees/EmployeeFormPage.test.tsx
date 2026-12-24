import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes } from "react-router";
import { listDepartments } from "@/features/departments/api";
import { createEmployee } from "@/features/employees/api";
import { EmployeeFormPage } from "@/features/employees/EmployeeFormPage";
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

const mockedCreate = vi.mocked(createEmployee);
const mockedDepartments = vi.mocked(listDepartments);

const originalAuthState = useAuthStore.getState();

function renderCreateForm() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={["/employees/new"]}>
        <Routes>
          <Route path="/employees/new" element={<EmployeeFormPage mode="create" />} />
          <Route path="/employees/:id" element={<div>Employee detail landed</div>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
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

describe("EmployeeFormPage invitation flow", () => {
  it("creates an invited employee without a password and shows the copyable activation link", async () => {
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
    mockedDepartments.mockResolvedValue({
      items: [
        {
          id: "dept-1",
          name: "Operations",
          code: "OPS",
          description: null,
          managerId: null,
          isActive: true,
          createdAt: "2026-01-01T00:00:00.000Z",
          updatedAt: "2026-01-01T00:00:00.000Z",
        },
      ],
      pagination: { page: 1, limit: 100, total: 1, totalPages: 1 },
    });
    const activationUrl =
      "http://localhost:5173/activation?token=invite-token-123";
    mockedCreate.mockResolvedValue({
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
      activationUrl,
    });
    const user = userEvent.setup();
    const writeText = vi
      .spyOn(navigator.clipboard, "writeText")
      .mockResolvedValue(undefined);
    renderCreateForm();

    expect(screen.queryByLabelText(/password/i)).not.toBeInTheDocument();
    await screen.findByRole("option", { name: "Operations" });

    await user.type(screen.getByLabelText(/first name/i), "Ada");
    await user.type(screen.getByLabelText(/last name/i), "Lovelace");
    await user.type(screen.getByLabelText(/email address/i), "ADA@Example.com");
    await user.selectOptions(screen.getByLabelText(/department/i), "dept-1");
    await user.click(screen.getByRole("button", { name: /create employee/i }));

    await waitFor(() => {
      expect(mockedCreate).toHaveBeenCalledWith({
        firstName: "Ada",
        lastName: "Lovelace",
        email: "ada@example.com",
        role: "staff",
        departmentId: "dept-1",
      });
    });

    expect(await screen.findByText("Invitation sent")).toBeInTheDocument();
    const linkInput = screen.getByLabelText("Activation link");
    expect(linkInput).toHaveValue(activationUrl);

    await user.click(screen.getByRole("button", { name: /copy link/i }));
    await waitFor(() => {
      expect(writeText).toHaveBeenCalledWith(activationUrl);
    });
    expect(screen.getByRole("button", { name: /copied/i })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /^done$/i }));
    expect(await screen.findByText("Employee detail landed")).toBeInTheDocument();
  });
});
