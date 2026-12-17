import { describe, expect, it } from "vitest";
import {
  PERMISSIONS,
  getPermissionsForRole,
  roleHasPermission,
} from "../../src/modules/auth/auth.permissions.js";
import {
  canCancelTask,
  canManageEmployee,
  canReassignTask,
  canRequestReassignment,
  canReviewDailyReport,
  canReviewTaskReport,
  canViewEmployee,
  canViewPerformance,
  canViewTask,
} from "../../src/modules/auth/auth.policies.js";
import type { AuthenticatedUser } from "../../src/modules/auth/auth.types.js";
import type { UserRole } from "../../src/db/schema/enums.js";

function actor(
  role: UserRole,
  overrides: Partial<AuthenticatedUser> = {},
): AuthenticatedUser {
  return {
    id: `${role}-1`,
    firstName: "Test",
    lastName: role,
    email: `${role}@example.com`,
    role,
    departmentId: "dept-a",
    ...overrides,
  };
}

describe("role permission matrix", () => {
  it("keeps routine task creation/assignment away from super_admin", () => {
    expect(roleHasPermission("super_admin", PERMISSIONS.TASKS_CREATE)).toBe(false);
    expect(roleHasPermission("super_admin", PERMISSIONS.TASKS_ASSIGN)).toBe(false);
    expect(
      roleHasPermission("super_admin", PERMISSIONS.TASK_REPORTS_SUBMIT),
    ).toBe(false);

    expect(roleHasPermission("super_admin", PERMISSIONS.TASKS_VIEW_ALL)).toBe(true);
    expect(roleHasPermission("super_admin", PERMISSIONS.TASKS_CANCEL_ANY)).toBe(true);
    expect(
      roleHasPermission("super_admin", PERMISSIONS.TASK_REPORTS_OVERSIGHT),
    ).toBe(true);
    expect(
      roleHasPermission("super_admin", PERMISSIONS.SYSTEM_SETTINGS_MANAGE),
    ).toBe(true);
  });

  it("gives supervisors task and department-scoped capabilities", () => {
    expect(roleHasPermission("supervisor", PERMISSIONS.TASKS_CREATE)).toBe(true);
    expect(roleHasPermission("supervisor", PERMISSIONS.TASKS_ASSIGN)).toBe(true);
    expect(
      roleHasPermission(
        "supervisor",
        PERMISSIONS.TASKS_ASSIGN_CROSS_DEPARTMENT,
      ),
    ).toBe(true);
    expect(
      roleHasPermission(
        "supervisor",
        PERMISSIONS.TASK_REPORTS_REVIEW_ASSIGNED,
      ),
    ).toBe(true);
    expect(
      roleHasPermission("supervisor", PERMISSIONS.EMPLOYEES_VIEW_DEPARTMENT),
    ).toBe(true);
    expect(
      roleHasPermission(
        "supervisor",
        PERMISSIONS.DEPARTMENTS_VIEW_DEPARTMENT,
      ),
    ).toBe(true);
    expect(
      roleHasPermission("supervisor", PERMISSIONS.DEPARTMENTS_VIEW_ALL),
    ).toBe(false);

    expect(roleHasPermission("supervisor", PERMISSIONS.TASKS_VIEW_ALL)).toBe(false);
    expect(roleHasPermission("supervisor", PERMISSIONS.TASKS_CANCEL_ANY)).toBe(false);
    expect(roleHasPermission("supervisor", PERMISSIONS.EMPLOYEES_VIEW_ALL)).toBe(false);
    expect(
      roleHasPermission("supervisor", PERMISSIONS.TASK_REPORTS_OVERSIGHT),
    ).toBe(false);
    expect(
      roleHasPermission("supervisor", PERMISSIONS.SYSTEM_SETTINGS_MANAGE),
    ).toBe(false);
  });

  it("scopes staff to their own tasks, reports and performance", () => {
    expect(roleHasPermission("staff", PERMISSIONS.TASK_REPORTS_SUBMIT)).toBe(true);
    expect(roleHasPermission("staff", PERMISSIONS.DAILY_REPORTS_SUBMIT)).toBe(true);
    expect(
      roleHasPermission("staff", PERMISSIONS.TASKS_REQUEST_REASSIGNMENT),
    ).toBe(true);
    expect(roleHasPermission("staff", PERMISSIONS.PERFORMANCE_VIEW_SELF)).toBe(true);

    expect(roleHasPermission("staff", PERMISSIONS.TASKS_CREATE)).toBe(false);
    expect(roleHasPermission("staff", PERMISSIONS.TASKS_ASSIGN)).toBe(false);
    expect(
      roleHasPermission("staff", PERMISSIONS.TASK_REPORTS_REVIEW_ASSIGNED),
    ).toBe(false);
    expect(roleHasPermission("staff", PERMISSIONS.TASKS_VIEW_ALL)).toBe(false);
    expect(
      roleHasPermission("staff", PERMISSIONS.DEPARTMENTS_VIEW_DEPARTMENT),
    ).toBe(false);
  });

  it("returns a non-empty permission list per role", () => {
    for (const role of ["super_admin", "supervisor", "staff"] as const) {
      expect(getPermissionsForRole(role).length).toBeGreaterThan(0);
    }
  });
});

describe("resource-level authorization policies", () => {
  const superAdmin = actor("super_admin", {
    id: "sa-1",
    departmentId: null,
  });
  const supervisor = actor("supervisor", {
    id: "sup-1",
    departmentId: "dept-a",
  });
  const otherSupervisor = actor("supervisor", {
    id: "sup-2",
    departmentId: "dept-b",
  });
  const staff = actor("staff", { id: "staff-1", departmentId: "dept-a" });
  const otherStaff = actor("staff", {
    id: "staff-2",
    departmentId: "dept-b",
  });

  it("restricts employee viewing by role scope", () => {
    const targetA = { id: "staff-1", departmentId: "dept-a", role: "staff" as const };
    const targetB = { id: "staff-2", departmentId: "dept-b", role: "staff" as const };

    expect(canViewEmployee(superAdmin, targetB)).toBe(true);
    expect(canViewEmployee(supervisor, targetA)).toBe(true);
    expect(canViewEmployee(supervisor, targetB)).toBe(false);
    expect(canViewEmployee(staff, targetA)).toBe(true);
    expect(canViewEmployee(staff, targetB)).toBe(false);
    expect(canViewEmployee(otherSupervisor, targetA)).toBe(false);
  });

  it("restricts employee management by department and role", () => {
    const staffA = { id: "staff-1", departmentId: "dept-a", role: "staff" as const };
    const staffB = { id: "staff-2", departmentId: "dept-b", role: "staff" as const };
    const peerSupervisor = {
      id: "sup-3",
      departmentId: "dept-a",
      role: "supervisor" as const,
    };
    const owner = {
      id: "sa-1",
      departmentId: "dept-a",
      role: "super_admin" as const,
    };

    expect(canManageEmployee(superAdmin, staffB)).toBe(true);
    expect(canManageEmployee(supervisor, staffA)).toBe(true);
    expect(canManageEmployee(supervisor, staffB)).toBe(false);
    expect(canManageEmployee(supervisor, owner)).toBe(false);
    expect(canManageEmployee(supervisor, peerSupervisor)).toBe(false);
    expect(canManageEmployee(staff, staffA)).toBe(false);
  });

  it("restricts task visibility to managed or assigned tasks", () => {
    const managedTask = { createdBy: supervisor.id, assigneeIds: [staff.id] };
    const otherTask = { createdBy: otherSupervisor.id, assigneeIds: [otherStaff.id] };

    expect(canViewTask(superAdmin, otherTask)).toBe(true);
    expect(canViewTask(supervisor, managedTask)).toBe(true);
    expect(canViewTask(supervisor, otherTask)).toBe(false);
    expect(canViewTask(staff, managedTask)).toBe(true);
    expect(canViewTask(staff, otherTask)).toBe(false);
  });

  it("allows task report review only by the assigning supervisor or oversight", () => {
    const report = { taskCreatedBy: supervisor.id };

    expect(canReviewTaskReport(supervisor, report)).toBe(true);
    expect(canReviewTaskReport(otherSupervisor, report)).toBe(false);
    expect(canReviewTaskReport(superAdmin, report)).toBe(true);
    expect(canReviewTaskReport(staff, report)).toBe(false);
  });

  it("allows daily report review only in the reviewer's department or oversight", () => {
    const reportA = { employeeId: staff.id, employeeDepartmentId: "dept-a" };
    const reportB = { employeeId: otherStaff.id, employeeDepartmentId: "dept-b" };

    expect(canReviewDailyReport(supervisor, reportA)).toBe(true);
    expect(canReviewDailyReport(supervisor, reportB)).toBe(false);
    expect(canReviewDailyReport(superAdmin, reportB)).toBe(true);
    expect(canReviewDailyReport(staff, reportA)).toBe(false);
  });

  it("restricts cancellation and reassignment", () => {
    const ownTask = { createdBy: supervisor.id };
    const otherTask = { createdBy: otherSupervisor.id };

    expect(canCancelTask(superAdmin, otherTask)).toBe(true);
    expect(canCancelTask(supervisor, ownTask)).toBe(true);
    expect(canCancelTask(supervisor, otherTask)).toBe(false);
    expect(canCancelTask(staff, ownTask)).toBe(false);

    expect(canReassignTask(superAdmin, otherTask)).toBe(true);
    expect(canReassignTask(supervisor, ownTask)).toBe(true);
    expect(canReassignTask(supervisor, otherTask)).toBe(false);
    expect(canReassignTask(staff, ownTask)).toBe(false);

    expect(canRequestReassignment(staff, staff.id)).toBe(true);
    expect(canRequestReassignment(staff, otherStaff.id)).toBe(false);
    expect(canRequestReassignment(supervisor, supervisor.id)).toBe(false);
  });

  it("restricts performance visibility by team and self scope", () => {
    const staffA = { id: staff.id, departmentId: "dept-a" };
    const staffB = { id: otherStaff.id, departmentId: "dept-b" };

    expect(canViewPerformance(superAdmin, staffB)).toBe(true);
    expect(canViewPerformance(supervisor, staffA)).toBe(true);
    expect(canViewPerformance(supervisor, staffB)).toBe(false);
    expect(canViewPerformance(staff, staffA)).toBe(true);
    expect(canViewPerformance(staff, staffB)).toBe(false);
  });
});
