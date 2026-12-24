import { describe, expect, it } from "vitest";
import {
  PERMISSIONS,
  canCancelTask,
  canCreateTask,
  canEvaluateEmployee,
  canExecuteAssignment,
  canManageEmployee,
  canReassignTask,
  canRequestReassignment,
  canRequestTimeAdjustment,
  canReviewDailyReport,
  canReviewDailyReports,
  canReviewTaskReport,
  canReviewTimeAdjustment,
  canUpdateTask,
  canViewAnalytics,
  canViewDailyReport,
  canViewDailyReports,
  canViewDepartments,
  canViewEmployee,
  canViewEmployees,
  canViewPerformance,
  canViewRequests,
  canViewTask,
  canViewTaskReports,
  canViewTasks,
  canViewTimeEntries,
  hasAllPermissions,
  hasAnyPermission,
  hasPermission,
  type PermissionHolder,
} from "@/lib/permissions";

const SUPER_ADMIN: PermissionHolder = {
  id: "admin-1",
  role: "super_admin",
  departmentId: null,
  permissions: [
    PERMISSIONS.DEPARTMENTS_VIEW_ALL,
    PERMISSIONS.DEPARTMENTS_MANAGE,
    PERMISSIONS.EMPLOYEES_VIEW_ALL,
    PERMISSIONS.EMPLOYEES_MANAGE_ALL,
    PERMISSIONS.TASKS_VIEW_ALL,
    PERMISSIONS.TASKS_REASSIGN_INTERVENE,
    PERMISSIONS.TASKS_CANCEL_ANY,
    PERMISSIONS.TIME_ENTRIES_VIEW_ALL,
    PERMISSIONS.TIME_ENTRIES_INTERVENE,
    PERMISSIONS.TASK_REPORTS_VIEW,
    PERMISSIONS.TASK_REPORTS_OVERSIGHT,
    PERMISSIONS.DAILY_REPORTS_VIEW,
    PERMISSIONS.DAILY_REPORTS_OVERSIGHT,
    PERMISSIONS.PERFORMANCE_VIEW_ALL,
    PERMISSIONS.PERFORMANCE_EVALUATE_ALL,
    PERMISSIONS.NOTIFICATIONS_MANAGE_OWN,
  ],
};

const SUPERVISOR: PermissionHolder = {
  id: "sup-1",
  role: "supervisor",
  departmentId: "dept-1",
  permissions: [
    PERMISSIONS.DEPARTMENTS_VIEW_DEPARTMENT,
    PERMISSIONS.EMPLOYEES_VIEW_DEPARTMENT,
    PERMISSIONS.EMPLOYEES_MANAGE_DEPARTMENT,
    PERMISSIONS.TASKS_CREATE,
    PERMISSIONS.TASKS_ASSIGN,
    PERMISSIONS.TASKS_ASSIGN_CROSS_DEPARTMENT,
    PERMISSIONS.TASKS_VIEW_MANAGED,
    PERMISSIONS.TASKS_UPDATE_MANAGED,
    PERMISSIONS.TASKS_REASSIGN,
    PERMISSIONS.TASKS_CANCEL_MANAGED,
    PERMISSIONS.TIME_ENTRIES_VIEW_MANAGED,
    PERMISSIONS.TIME_ENTRIES_REVIEW_ADJUSTMENT,
    PERMISSIONS.TASK_REPORTS_VIEW,
    PERMISSIONS.TASK_REPORTS_REVIEW_ASSIGNED,
    PERMISSIONS.DAILY_REPORTS_VIEW,
    PERMISSIONS.DAILY_REPORTS_REVIEW_DEPARTMENT,
    PERMISSIONS.PERFORMANCE_VIEW_TEAM,
    PERMISSIONS.PERFORMANCE_EVALUATE_TEAM,
    PERMISSIONS.NOTIFICATIONS_MANAGE_OWN,
  ],
};

const STAFF: PermissionHolder = {
  id: "staff-1",
  role: "staff",
  departmentId: "dept-1",
  permissions: [
    PERMISSIONS.EMPLOYEES_VIEW_SELF,
    PERMISSIONS.TASKS_VIEW_ASSIGNED,
    PERMISSIONS.TASKS_REQUEST_REASSIGNMENT,
    PERMISSIONS.ASSIGNMENTS_EXECUTE,
    PERMISSIONS.TIME_ENTRIES_VIEW_ASSIGNED,
    PERMISSIONS.TIME_ENTRIES_LOG_MANUAL,
    PERMISSIONS.TIME_ENTRIES_REQUEST_ADJUSTMENT,
    PERMISSIONS.TASK_REPORTS_VIEW,
    PERMISSIONS.TASK_REPORTS_SUBMIT,
    PERMISSIONS.DAILY_REPORTS_VIEW,
    PERMISSIONS.DAILY_REPORTS_SUBMIT,
    PERMISSIONS.PERFORMANCE_VIEW_SELF,
    PERMISSIONS.NOTIFICATIONS_MANAGE_OWN,
  ],
};

describe("permission primitives", () => {
  it("checks single, any-of and all-of permissions", () => {
    expect(hasPermission(STAFF, PERMISSIONS.TASKS_VIEW_ASSIGNED)).toBe(true);
    expect(hasPermission(STAFF, PERMISSIONS.TASKS_VIEW_ALL)).toBe(false);
    expect(
      hasAnyPermission(STAFF, [
        PERMISSIONS.TASKS_VIEW_ALL,
        PERMISSIONS.TASKS_VIEW_ASSIGNED,
      ]),
    ).toBe(true);
    expect(
      hasAllPermissions(STAFF, [
        PERMISSIONS.TASKS_CREATE,
        PERMISSIONS.TASKS_ASSIGN,
      ]),
    ).toBe(false);
    expect(
      hasAllPermissions(SUPERVISOR, [
        PERMISSIONS.TASKS_CREATE,
        PERMISSIONS.TASKS_ASSIGN,
      ]),
    ).toBe(true);
  });
});

describe("employee and department policies", () => {
  it("applies self, department and all scopes", () => {
    expect(canViewEmployees(STAFF)).toBe(true);
    expect(canViewEmployees(SUPERVISOR)).toBe(true);
    expect(canViewEmployee(STAFF, { id: "staff-1", departmentId: "dept-1" })).toBe(true);
    expect(canViewEmployee(STAFF, { id: "staff-2", departmentId: "dept-1" })).toBe(false);
    expect(canViewEmployee(SUPERVISOR, { id: "staff-2", departmentId: "dept-1" })).toBe(true);
    expect(canViewEmployee(SUPERVISOR, { id: "staff-3", departmentId: "dept-2" })).toBe(false);
    expect(canViewEmployee(SUPER_ADMIN, { id: "staff-3", departmentId: "dept-2" })).toBe(true);
  });

  it("restricts department managers to staff in their department", () => {
    expect(
      canManageEmployee(SUPERVISOR, {
        id: "staff-2",
        departmentId: "dept-1",
        role: "staff",
      }),
    ).toBe(true);
    expect(
      canManageEmployee(SUPERVISOR, {
        id: "sup-2",
        departmentId: "dept-1",
        role: "supervisor",
      }),
    ).toBe(false);
    expect(
      canManageEmployee(SUPERVISOR, {
        id: "staff-3",
        departmentId: "dept-2",
        role: "staff",
      }),
    ).toBe(false);
    expect(
      canManageEmployee(SUPER_ADMIN, {
        id: "admin-2",
        departmentId: null,
        role: "super_admin",
      }),
    ).toBe(true);
    expect(canManageEmployee(STAFF, { id: "staff-1", departmentId: "dept-1", role: "staff" })).toBe(
      false,
    );
  });

  it("allows department directory viewing only with directory permissions", () => {
    expect(canViewDepartments(SUPER_ADMIN)).toBe(true);
    expect(canViewDepartments(SUPERVISOR)).toBe(true);
    expect(canViewDepartments(STAFF)).toBe(false);
  });
});

describe("task and assignment policies", () => {
  it("requires both task create and assign for creation", () => {
    expect(canCreateTask(SUPERVISOR)).toBe(true);
    expect(canCreateTask(SUPER_ADMIN)).toBe(false);
    expect(canCreateTask(STAFF)).toBe(false);
  });

  it("scopes task viewing", () => {
    expect(canViewTasks(STAFF)).toBe(true);
    expect(canViewTasks(SUPERVISOR)).toBe(true);
    expect(canViewTasks(SUPER_ADMIN)).toBe(true);
    expect(
      canViewTask(STAFF, { createdBy: "sup-1", assigneeIds: ["staff-1"] }),
    ).toBe(true);
    expect(
      canViewTask(STAFF, { createdBy: "staff-1", assigneeIds: ["staff-2"] }),
    ).toBe(false);
    expect(
      canViewTask(SUPERVISOR, { createdBy: "sup-1", assigneeIds: ["staff-2"] }),
    ).toBe(true);
    expect(
      canViewTask(SUPERVISOR, { createdBy: "sup-2", assigneeIds: ["staff-2"] }),
    ).toBe(false);
    expect(
      canViewTask(SUPER_ADMIN, { createdBy: "sup-2", assigneeIds: ["staff-2"] }),
    ).toBe(true);
  });

  it("scopes task updates, cancellation and reassignment", () => {
    expect(canUpdateTask(SUPERVISOR, { createdBy: "sup-1" })).toBe(true);
    expect(canUpdateTask(SUPERVISOR, { createdBy: "sup-2" })).toBe(false);
    expect(canUpdateTask(SUPER_ADMIN, { createdBy: "sup-1" })).toBe(false);

    expect(canCancelTask(SUPERVISOR, { createdBy: "sup-1" })).toBe(true);
    expect(canCancelTask(SUPERVISOR, { createdBy: "sup-2" })).toBe(false);
    expect(canCancelTask(SUPER_ADMIN, { createdBy: "sup-2" })).toBe(true);

    expect(canReassignTask(SUPERVISOR, { createdBy: "sup-1" })).toBe(true);
    expect(canReassignTask(SUPERVISOR, { createdBy: "sup-2" })).toBe(false);
    expect(canReassignTask(SUPER_ADMIN, { createdBy: "sup-2" })).toBe(true);
    expect(canReassignTask(STAFF, { createdBy: "sup-1" })).toBe(false);
  });

  it("restricts reassignment requests and assignment execution to the assignee", () => {
    expect(canRequestReassignment(STAFF, "staff-1")).toBe(true);
    expect(canRequestReassignment(STAFF, "staff-2")).toBe(false);
    expect(canRequestReassignment(SUPERVISOR, "sup-1")).toBe(false);
    expect(canExecuteAssignment(STAFF, "staff-1")).toBe(true);
    expect(canExecuteAssignment(STAFF, "staff-2")).toBe(false);
    expect(canExecuteAssignment(SUPER_ADMIN, "admin-1")).toBe(false);
  });

  it("scopes time entries and adjustment decisions", () => {
    expect(canViewTimeEntries(STAFF, { createdBy: "sup-1" }, "staff-1")).toBe(true);
    expect(canViewTimeEntries(STAFF, { createdBy: "sup-1" }, "staff-2")).toBe(false);
    expect(canViewTimeEntries(SUPERVISOR, { createdBy: "sup-1" }, "staff-2")).toBe(true);
    expect(canViewTimeEntries(SUPERVISOR, { createdBy: "sup-2" }, "staff-2")).toBe(false);
    expect(canViewTimeEntries(SUPER_ADMIN, { createdBy: "sup-2" }, "staff-2")).toBe(true);

    expect(canRequestTimeAdjustment(STAFF, "staff-1")).toBe(true);
    expect(canRequestTimeAdjustment(STAFF, "staff-2")).toBe(false);
    expect(canReviewTimeAdjustment(SUPERVISOR, { createdBy: "sup-1" })).toBe(true);
    expect(canReviewTimeAdjustment(SUPERVISOR, { createdBy: "sup-2" })).toBe(false);
    expect(canReviewTimeAdjustment(SUPER_ADMIN, { createdBy: "sup-2" })).toBe(true);
  });

  it("scopes task report viewing and review", () => {
    expect(canViewTaskReports(STAFF, { createdBy: "sup-1" }, "staff-1")).toBe(true);
    expect(canViewTaskReports(STAFF, { createdBy: "sup-1" }, "staff-2")).toBe(false);
    expect(canViewTaskReports(SUPERVISOR, { createdBy: "sup-1" }, "staff-2")).toBe(true);
    expect(canViewTaskReports(SUPERVISOR, { createdBy: "sup-2" }, "staff-2")).toBe(false);
    expect(canViewTaskReports(SUPER_ADMIN, { createdBy: "sup-2" }, "staff-2")).toBe(true);

    expect(canReviewTaskReport(SUPERVISOR, { createdBy: "sup-1" })).toBe(true);
    expect(canReviewTaskReport(SUPERVISOR, { createdBy: "sup-2" })).toBe(false);
    expect(canReviewTaskReport(SUPER_ADMIN, { createdBy: "sup-2" })).toBe(true);
    expect(canReviewTaskReport(STAFF, { createdBy: "sup-1" })).toBe(false);
  });
});

describe("daily report and request policies", () => {
  it("gates daily report visibility and review by role/department manager", () => {
    expect(canViewDailyReports(STAFF)).toBe(true);
    expect(canReviewDailyReports(STAFF)).toBe(false);
    expect(canReviewDailyReports(SUPERVISOR)).toBe(true);
    expect(canReviewDailyReports(SUPER_ADMIN)).toBe(true);

    expect(
      canViewDailyReport(STAFF, {
        employeeId: "staff-1",
        departmentManagerId: "sup-1",
      }),
    ).toBe(true);
    expect(
      canViewDailyReport(STAFF, {
        employeeId: "staff-2",
        departmentManagerId: "sup-1",
      }),
    ).toBe(false);
    expect(
      canViewDailyReport(SUPERVISOR, {
        employeeId: "staff-2",
        departmentManagerId: "sup-1",
      }),
    ).toBe(true);
    expect(
      canViewDailyReport(SUPERVISOR, {
        employeeId: "staff-3",
        departmentManagerId: "sup-2",
      }),
    ).toBe(false);
    expect(
      canViewDailyReport(SUPER_ADMIN, {
        employeeId: "staff-3",
        departmentManagerId: "sup-2",
      }),
    ).toBe(true);
  });

  it("gates daily report review decisions for oversight and department managers", () => {
    expect(
      canReviewDailyReport(SUPERVISOR, {
        employeeId: "staff-1",
        employeeDepartmentId: "dept-1",
        departmentManagerId: "sup-1",
      }),
    ).toBe(true);
    expect(
      canReviewDailyReport(SUPERVISOR, {
        employeeId: "staff-2",
        employeeDepartmentId: "dept-2",
        departmentManagerId: "sup-2",
      }),
    ).toBe(false);
    expect(
      canReviewDailyReport(SUPER_ADMIN, {
        employeeId: "staff-2",
        employeeDepartmentId: "dept-2",
        departmentManagerId: "sup-2",
      }),
    ).toBe(true);
    expect(
      canReviewDailyReport(STAFF, {
        employeeId: "staff-1",
        employeeDepartmentId: "dept-1",
        departmentManagerId: "sup-1",
      }),
    ).toBe(false);
  });

  it("shows requests only to requester, task manager or interveners", () => {
    expect(canViewRequests(STAFF)).toBe(true);
    expect(canViewRequests(SUPERVISOR)).toBe(true);
    expect(canViewRequests(SUPER_ADMIN)).toBe(true);
    expect(
      canViewRequests({ permissions: [PERMISSIONS.NOTIFICATIONS_MANAGE_OWN] }),
    ).toBe(false);
  });
});

describe("analytics and evaluation policies", () => {
  it("gates analytics access and resolves performance view scope", () => {
    expect(canViewAnalytics(SUPER_ADMIN)).toBe(true);
    expect(canViewAnalytics(SUPERVISOR)).toBe(true);
    expect(canViewAnalytics(STAFF)).toBe(true);
    expect(
      canViewAnalytics({ permissions: [PERMISSIONS.NOTIFICATIONS_MANAGE_OWN] }),
    ).toBe(false);

    expect(
      canViewPerformance(SUPER_ADMIN, { id: "staff-3", departmentId: "dept-2" }),
    ).toBe(true);
    expect(
      canViewPerformance(SUPERVISOR, { id: "staff-2", departmentId: "dept-1" }),
    ).toBe(true);
    expect(
      canViewPerformance(SUPERVISOR, { id: "staff-3", departmentId: "dept-2" }),
    ).toBe(false);
    expect(
      canViewPerformance(SUPERVISOR, { id: "sup-1", departmentId: "dept-1" }),
    ).toBe(true);
    expect(
      canViewPerformance(STAFF, { id: "staff-1", departmentId: "dept-1" }),
    ).toBe(true);
    expect(
      canViewPerformance(STAFF, { id: "staff-2", departmentId: "dept-1" }),
    ).toBe(false);
    expect(
      canViewPerformance(STAFF, { id: "staff-3", departmentId: "dept-2" }),
    ).toBe(false);
  });

  it("mirrors the evaluation target policy and never allows self evaluation", () => {
    const activeStaff = {
      id: "staff-2",
      departmentId: "dept-1",
      role: "staff",
      isActive: true,
    };

    expect(canEvaluateEmployee(SUPERVISOR, activeStaff)).toBe(true);
    expect(
      canEvaluateEmployee(SUPERVISOR, { ...activeStaff, isActive: false }),
    ).toBe(false);
    expect(
      canEvaluateEmployee(SUPERVISOR, { ...activeStaff, departmentId: "dept-2" }),
    ).toBe(false);
    expect(
      canEvaluateEmployee(SUPERVISOR, { ...activeStaff, role: "supervisor" }),
    ).toBe(false);
    expect(canEvaluateEmployee(SUPERVISOR, { ...activeStaff, id: "sup-1" })).toBe(false);

    expect(canEvaluateEmployee(SUPER_ADMIN, activeStaff)).toBe(true);
    expect(
      canEvaluateEmployee(SUPER_ADMIN, { ...activeStaff, departmentId: "dept-2" }),
    ).toBe(true);
    expect(
      canEvaluateEmployee(SUPER_ADMIN, {
        ...activeStaff,
        id: "sup-2",
        role: "supervisor",
      }),
    ).toBe(true);
    expect(canEvaluateEmployee(SUPER_ADMIN, { ...activeStaff, id: "admin-1" })).toBe(false);

    expect(canEvaluateEmployee(STAFF, activeStaff)).toBe(false);
    expect(canEvaluateEmployee(STAFF, { ...activeStaff, id: "staff-1" })).toBe(false);
  });
});
