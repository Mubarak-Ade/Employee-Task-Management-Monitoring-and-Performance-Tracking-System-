import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes } from "react-router";
import { listDepartments } from "@/features/departments/api";
import { getEmployee } from "@/features/employees/api";
import { MyProfilePage } from "@/features/employees/MyProfilePage";
import type {
  AuthUser,
  DepartmentRecord,
  PaginatedResult,
  UserRecord,
} from "@/lib/api/types";
import { PERMISSIONS } from "@/lib/permissions";
import { formatDate, formatDateTime } from "@/lib/utils";
import { useAuthStore } from "@/stores/auth-store";

vi.mock("@/features/employees/api", () => ({
  getEmployee: vi.fn(),
}));

vi.mock("@/features/departments/api", () => ({
  listDepartments: vi.fn(),
}));

const mockedGetEmployee = vi.mocked(getEmployee);
const mockedListDepartments = vi.mocked(listDepartments);
const originalAuthState = useAuthStore.getState();

const PROFILE: UserRecord = {
  id: "staff-1",
  firstName: "Ada",
  lastName: "Lovelace",
  email: "ada@example.com",
  role: "staff",
  departmentId: "dept-1",
  isActive: true,
  hasPassword: true,
  invitationPending: false,
  invitationExpiresAt: null,
  createdAt: "2026-03-14T10:00:00.000Z",
  updatedAt: "2026-12-20T09:30:00.000Z",
};

const DEPARTMENT: DepartmentRecord = {
  id: "dept-1",
  name: "Operations",
  code: "OPS",
  description: "Daily operational coordination.",
  managerId: null,
  isActive: true,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};

function paginated<T>(items: T[]): PaginatedResult<T> {
  return {
    items,
    pagination: {
      page: 1,
      limit: 100,
      total: items.length,
      totalPages: items.length === 0 ? 0 : 1,
    },
  };
}

function setSession(user: AuthUser, permissions: string[]) {
  useAuthStore.setState({
    status: "authenticated",
    user,
    permissions,
  });
}

function renderProfile() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={["/profile"]}>
        <Routes>
          <Route path="/profile" element={<MyProfilePage />} />
          <Route
            path="/employees/:id/edit"
            element={<div>Edit employee route</div>}
          />
          <Route
            path="/analytics/employees/:id"
            element={<div>Analytics route</div>}
          />
          <Route path="/settings/account" element={<div>Account settings route</div>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  mockedGetEmployee.mockResolvedValue(PROFILE);
  mockedListDepartments.mockResolvedValue(paginated([DEPARTMENT]));
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  useAuthStore.setState({
    status: originalAuthState.status,
    user: originalAuthState.user,
    permissions: originalAuthState.permissions,
  });
});

describe("MyProfilePage", () => {
  it("renders the Stitch header, identity hero, policy and real read-only fields", async () => {
    const supervisorProfile: UserRecord = {
      ...PROFILE,
      id: "sup-1",
      firstName: "Grace",
      lastName: "Hopper",
      email: "grace@example.com",
      role: "supervisor",
    };
    mockedGetEmployee.mockResolvedValue(supervisorProfile);
    setSession(
      {
        id: "sup-1",
        firstName: "Grace",
        lastName: "Hopper",
        email: "grace@example.com",
        role: "supervisor",
        departmentId: "dept-1",
      },
      [
        PERMISSIONS.EMPLOYEES_VIEW_DEPARTMENT,
        PERMISSIONS.DEPARTMENTS_VIEW_DEPARTMENT,
        PERMISSIONS.PERFORMANCE_VIEW_TEAM,
      ],
    );
    renderProfile();

    expect(
      screen.getByRole("heading", { name: "My Profile", level: 1 }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "View your personal employee record, role assignments, and employment details.",
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Account Settings" }),
    ).toHaveAttribute("href", "/settings/account");

    const identity = await screen.findByRole("region", {
      name: "Profile identity",
    });
    expect(
      screen.getByRole("link", { name: "Performance Analytics" }),
    ).toHaveAttribute("href", "/analytics/employees/sup-1");
    expect(
      within(identity).getByRole("heading", { name: "Grace Hopper", level: 2 }),
    ).toBeInTheDocument();
    expect(within(identity).getByText("Active")).toBeInTheDocument();
    expect(
      await within(identity).findByText("Supervisor · Operations"),
    ).toBeInTheDocument();
    expect(within(identity).getByText("Supervisor")).toBeInTheDocument();
    expect(within(identity).getByText("Operations")).toBeInTheDocument();
    expect(
      within(identity).getByText(
        `Member since ${formatDate(supervisorProfile.createdAt)}`,
      ),
    ).toBeInTheDocument();
    expect(within(identity).getByText("Permission Policy")).toBeInTheDocument();
    expect(
      within(identity).getByText("Read-only: admin-managed record"),
    ).toBeInTheDocument();
    expect(
      within(identity).getByText(
        "Contact your supervisor or system administrator to request changes to your profile.",
      ),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: "Edit Profile" }),
    ).not.toBeInTheDocument();

    const personal = screen.getByRole("region", {
      name: "Personal & Contact Information",
    });
    expect(within(personal).getByText("Contactable")).toBeInTheDocument();
    expect(within(personal).getByText("Full Name")).toBeInTheDocument();
    expect(within(personal).getByText("Grace Hopper")).toBeInTheDocument();
    expect(within(personal).getByText("Email Address")).toBeInTheDocument();
    expect(within(personal).getByText("grace@example.com")).toBeInTheDocument();
    expect(within(personal).getByText("Account Status")).toBeInTheDocument();
    expect(within(personal).getByText("Active")).toBeInTheDocument();
    expect(within(personal).getByText("Last Updated")).toBeInTheDocument();
    expect(
      within(personal).getByText(formatDateTime(supervisorProfile.updatedAt)),
    ).toBeInTheDocument();

    const organization = screen.getByRole("region", {
      name: "Organization & Employment",
    });
    expect(
      within(organization).getByText("HR / Admin Managed"),
    ).toBeInTheDocument();
    expect(within(organization).getByText("Department")).toBeInTheDocument();
    expect(within(organization).getByText("Operations")).toBeInTheDocument();
    expect(
      within(organization).getByText("Primary System Role"),
    ).toBeInTheDocument();
    expect(within(organization).getByText("Supervisor")).toBeInTheDocument();
    expect(within(organization).getByText("Member Since")).toBeInTheDocument();
    expect(
      within(organization).getByText(formatDate(supervisorProfile.createdAt)),
    ).toBeInTheDocument();

    for (const omitted of [
      "Employee ID",
      "Phone Number",
      "Office Location",
      "Job Title",
      "Employment Type",
      "Reporting Manager",
      "Save Changes",
      "Self-Service",
      "Admin Override",
      "Read-Only",
    ]) {
      expect(screen.queryByText(omitted)).not.toBeInTheDocument();
    }
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("hides performance analytics and edit actions for staff without permissions", async () => {
    setSession(
      {
        id: "staff-1",
        firstName: "Ada",
        lastName: "Lovelace",
        email: "ada@example.com",
        role: "staff",
        departmentId: "dept-1",
      },
      [PERMISSIONS.EMPLOYEES_VIEW_SELF],
    );
    renderProfile();

    const identity = await screen.findByRole("region", {
      name: "Profile identity",
    });
    expect(
      await within(identity).findByText("Staff · Assigned"),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: "Performance Analytics" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: "Edit Profile" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Account Settings" }),
    ).toHaveAttribute("href", "/settings/account");
    expect(mockedListDepartments).not.toHaveBeenCalled();
  });

  it("shows Performance Analytics for staff with self performance access", async () => {
    setSession(
      {
        id: "staff-1",
        firstName: "Ada",
        lastName: "Lovelace",
        email: "ada@example.com",
        role: "staff",
        departmentId: "dept-1",
      },
      [PERMISSIONS.EMPLOYEES_VIEW_SELF, PERMISSIONS.PERFORMANCE_VIEW_SELF],
    );
    renderProfile();

    expect(
      await screen.findByRole("link", { name: "Performance Analytics" }),
    ).toHaveAttribute("href", "/analytics/employees/staff-1");
    expect(
      screen.queryByRole("link", { name: "Edit Profile" }),
    ).not.toBeInTheDocument();
  });

  it("lets administrators edit the profile and shows the editable policy", async () => {
    const adminProfile: UserRecord = {
      ...PROFILE,
      id: "admin-1",
      firstName: "Super",
      lastName: "Admin",
      email: "admin@example.com",
      role: "super_admin",
    };
    mockedGetEmployee.mockResolvedValue(adminProfile);
    setSession(
      {
        id: "admin-1",
        firstName: "Super",
        lastName: "Admin",
        email: "admin@example.com",
        role: "super_admin",
        departmentId: "dept-1",
      },
      [
        PERMISSIONS.EMPLOYEES_VIEW_ALL,
        PERMISSIONS.EMPLOYEES_MANAGE_ALL,
        PERMISSIONS.DEPARTMENTS_VIEW_ALL,
        PERMISSIONS.PERFORMANCE_VIEW_ALL,
      ],
    );
    renderProfile();

    const identity = await screen.findByRole("region", {
      name: "Profile identity",
    });
    expect(
      await within(identity).findByText("System Admin · Operations"),
    ).toBeInTheDocument();
    expect(
      within(identity).getByText("Admin-managed: profile fields editable"),
    ).toBeInTheDocument();
    expect(
      within(identity).getByText(
        "Use Edit Profile to update name, email, role, department, or account status.",
      ),
    ).toBeInTheDocument();
    expect(
      within(identity).queryByText("Read-only: admin-managed record"),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Edit Profile" }),
    ).toHaveAttribute("href", "/employees/admin-1/edit");
    expect(
      screen.getByRole("link", { name: "Performance Analytics" }),
    ).toHaveAttribute("href", "/analytics/employees/admin-1");
  });

  it("renders unassigned and inactive states from the real record", async () => {
    const inactiveProfile: UserRecord = {
      ...PROFILE,
      departmentId: null,
      isActive: false,
    };
    mockedGetEmployee.mockResolvedValue(inactiveProfile);
    setSession(
      {
        id: "staff-1",
        firstName: "Ada",
        lastName: "Lovelace",
        email: "ada@example.com",
        role: "staff",
        departmentId: null,
      },
      [PERMISSIONS.EMPLOYEES_VIEW_SELF],
    );
    renderProfile();

    const identity = await screen.findByRole("region", {
      name: "Profile identity",
    });
    expect(
      await within(identity).findByText("Staff · Unassigned"),
    ).toBeInTheDocument();
    expect(within(identity).getByText("Inactive")).toBeInTheDocument();
    const organization = screen.getByRole("region", {
      name: "Organization & Employment",
    });
    expect(within(organization).getByText("Unassigned")).toBeInTheDocument();
    expect(within(organization).getByText("Inactive")).toBeInTheDocument();
  });

  it("shows a loading skeleton while the profile is pending", async () => {
    mockedGetEmployee.mockReturnValue(new Promise<UserRecord>(() => {}));
    setSession(
      {
        id: "staff-1",
        firstName: "Ada",
        lastName: "Lovelace",
        email: "ada@example.com",
        role: "staff",
        departmentId: "dept-1",
      },
      [PERMISSIONS.EMPLOYEES_VIEW_SELF],
    );
    renderProfile();

    expect(screen.getByRole("status")).toHaveTextContent("Loading profile…");
    expect(
      screen.queryByRole("region", { name: "Profile identity" }),
    ).not.toBeInTheDocument();
  });

  it("shows an error state and retries loading the profile", async () => {
    mockedGetEmployee
      .mockRejectedValueOnce(new Error("Profile service unavailable"))
      .mockResolvedValueOnce(PROFILE);
    setSession(
      {
        id: "staff-1",
        firstName: "Ada",
        lastName: "Lovelace",
        email: "ada@example.com",
        role: "staff",
        departmentId: "dept-1",
      },
      [PERMISSIONS.EMPLOYEES_VIEW_SELF],
    );
    const user = userEvent.setup();
    renderProfile();

    const alert = await screen.findByRole("alert");
    expect(
      within(alert).getByText("Unable to load your profile"),
    ).toBeInTheDocument();
    expect(
      within(alert).getByText("Profile service unavailable"),
    ).toBeInTheDocument();

    await user.click(within(alert).getByRole("button", { name: "Try again" }));

    const identity = await screen.findByRole("region", {
      name: "Profile identity",
    });
    expect(
      within(identity).getByRole("heading", { name: "Ada Lovelace", level: 2 }),
    ).toBeInTheDocument();
    expect(mockedGetEmployee).toHaveBeenCalledTimes(2);
  });
});
