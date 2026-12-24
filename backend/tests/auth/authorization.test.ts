import { describe, expect, it } from "vitest";
import {
  PERMISSIONS,
  getPermissionsForRole,
  roleHasPermission,
} from "../../src/modules/auth/auth.permissions.js";
import {
  canCancelTask,
  canEvaluateEmployee,
  canExecuteAssignment,
  canManageEmployee,
  canReassignTask,
  canRequestReassignment,
  canRequestTimeAdjustment,
  canReviewDailyReport,
  canReviewTaskReport,
  canReviewTimeAdjustment,
  canViewAttachment,
  canViewDailyReport,
  canViewEmployee,
  canViewPerformance,
  canViewTask,
  canViewTaskReport,
  canViewTimeEntries,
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
    expect(
      roleHasPermission("super_admin", PERMISSIONS.TIME_ENTRIES_VIEW_ALL),
    ).toBe(true);
    expect(
      roleHasPermission("super_admin", PERMISSIONS.TIME_ENTRIES_INTERVENE),
    ).toBe(true);
    expect(
      roleHasPermission("super_admin", PERMISSIONS.ASSIGNMENTS_EXECUTE),
    ).toBe(false);
    expect(
      roleHasPermission("super_admin", PERMISSIONS.TIME_ENTRIES_LOG_MANUAL),
    ).toBe(false);
    expect(
      roleHasPermission("super_admin", PERMISSIONS.ATTACHMENTS_UPLOAD),
    ).toBe(false);
    expect(
      roleHasPermission("super_admin", PERMISSIONS.ATTACHMENTS_VIEW),
    ).toBe(true);
    expect(
      roleHasPermission("super_admin", PERMISSIONS.TASK_REPORTS_VIEW),
    ).toBe(true);
    expect(
      roleHasPermission("super_admin", PERMISSIONS.DAILY_REPORTS_VIEW),
    ).toBe(true);
    expect(
      roleHasPermission("super_admin", PERMISSIONS.PERFORMANCE_EVALUATE_ALL),
    ).toBe(true);
    expect(
      roleHasPermission("super_admin", PERMISSIONS.PERFORMANCE_EVALUATE_TEAM),
    ).toBe(false);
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
    expect(
      roleHasPermission("supervisor", PERMISSIONS.TIME_ENTRIES_VIEW_MANAGED),
    ).toBe(true);
    expect(
      roleHasPermission(
        "supervisor",
        PERMISSIONS.TIME_ENTRIES_REVIEW_ADJUSTMENT,
      ),
    ).toBe(true);
    expect(
      roleHasPermission("supervisor", PERMISSIONS.TIME_ENTRIES_VIEW_ALL),
    ).toBe(false);
    expect(
      roleHasPermission("supervisor", PERMISSIONS.ASSIGNMENTS_EXECUTE),
    ).toBe(false);
    expect(
      roleHasPermission("supervisor", PERMISSIONS.PERFORMANCE_EVALUATE_TEAM),
    ).toBe(true);
    expect(
      roleHasPermission("supervisor", PERMISSIONS.PERFORMANCE_EVALUATE_ALL),
    ).toBe(false);
  });

  it("scopes staff to their own tasks, reports and performance", () => {
    expect(roleHasPermission("staff", PERMISSIONS.TASK_REPORTS_SUBMIT)).toBe(true);
    expect(roleHasPermission("staff", PERMISSIONS.DAILY_REPORTS_SUBMIT)).toBe(true);
    expect(
      roleHasPermission("staff", PERMISSIONS.TASKS_REQUEST_REASSIGNMENT),
    ).toBe(true);
    expect(roleHasPermission("staff", PERMISSIONS.PERFORMANCE_VIEW_SELF)).toBe(true);
    expect(
      roleHasPermission("staff", PERMISSIONS.ASSIGNMENTS_EXECUTE),
    ).toBe(true);
    expect(
      roleHasPermission("staff", PERMISSIONS.TIME_ENTRIES_VIEW_ASSIGNED),
    ).toBe(true);
    expect(
      roleHasPermission("staff", PERMISSIONS.TIME_ENTRIES_LOG_MANUAL),
    ).toBe(true);
    expect(
      roleHasPermission("staff", PERMISSIONS.TIME_ENTRIES_REQUEST_ADJUSTMENT),
    ).toBe(true);
    expect(
      roleHasPermission("staff", PERMISSIONS.ATTACHMENTS_UPLOAD),
    ).toBe(true);
    expect(
      roleHasPermission("staff", PERMISSIONS.ATTACHMENTS_VIEW),
    ).toBe(true);
    expect(
      roleHasPermission("staff", PERMISSIONS.TASK_REPORTS_VIEW),
    ).toBe(true);
    expect(
      roleHasPermission("staff", PERMISSIONS.DAILY_REPORTS_VIEW),
    ).toBe(true);

    expect(roleHasPermission("staff", PERMISSIONS.TASKS_CREATE)).toBe(false);
    expect(roleHasPermission("staff", PERMISSIONS.TASKS_ASSIGN)).toBe(false);
    expect(
      roleHasPermission("staff", PERMISSIONS.TASK_REPORTS_REVIEW_ASSIGNED),
    ).toBe(false);
    expect(roleHasPermission("staff", PERMISSIONS.TASKS_VIEW_ALL)).toBe(false);
    expect(
      roleHasPermission("staff", PERMISSIONS.DEPARTMENTS_VIEW_DEPARTMENT),
    ).toBe(false);
    expect(
      roleHasPermission("staff", PERMISSIONS.PERFORMANCE_EVALUATE_TEAM),
    ).toBe(false);
    expect(
      roleHasPermission("staff", PERMISSIONS.PERFORMANCE_EVALUATE_ALL),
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

  it("allows daily report review only by the designated department manager or oversight", () => {
    const reportA = {
      employeeId: staff.id,
      employeeDepartmentId: "dept-a",
      departmentManagerId: supervisor.id,
    };
    const reportB = {
      employeeId: otherStaff.id,
      employeeDepartmentId: "dept-b",
      departmentManagerId: otherSupervisor.id,
    };
    const reportFromSameDepartmentDifferentManager = {
      employeeId: staff.id,
      employeeDepartmentId: "dept-a",
      departmentManagerId: otherSupervisor.id,
    };

    expect(canReviewDailyReport(supervisor, reportA)).toBe(true);
    expect(canReviewDailyReport(supervisor, reportB)).toBe(false);
    expect(
      canReviewDailyReport(supervisor, reportFromSameDepartmentDifferentManager),
    ).toBe(false);
    expect(canReviewDailyReport(superAdmin, reportB)).toBe(true);
    expect(canReviewDailyReport(staff, reportA)).toBe(false);
  });

  it("scopes task report visibility to the owner, assigning supervisor or oversight", () => {
    const task = { createdBy: supervisor.id, assigneeIds: [staff.id] };
    const assignment = { employeeId: staff.id };
    const report = { id: "report-1" };

    expect(canViewTaskReport(staff, task, assignment, report)).toBe(true);
    expect(canViewTaskReport(otherStaff, task, assignment, report)).toBe(false);
    expect(canViewTaskReport(supervisor, task, assignment, report)).toBe(true);
    expect(
      canViewTaskReport(otherSupervisor, task, assignment, report),
    ).toBe(false);
    expect(canViewTaskReport(superAdmin, task, assignment, report)).toBe(true);
  });

  it("scopes daily report visibility to the employee, designated manager or oversight", () => {
    const report = {
      employeeId: staff.id,
      employeeDepartmentId: "dept-a",
      departmentManagerId: supervisor.id,
    };

    expect(canViewDailyReport(staff, report)).toBe(true);
    expect(canViewDailyReport(otherStaff, report)).toBe(false);
    expect(canViewDailyReport(supervisor, report)).toBe(true);
    expect(canViewDailyReport(otherSupervisor, report)).toBe(false);
    expect(canViewDailyReport(superAdmin, report)).toBe(true);
  });

  it("scopes attachment visibility by linked report or uploader for unlinked files", () => {
    const task = { createdBy: supervisor.id, assigneeIds: [staff.id] };
    const reportAssignment = { employeeId: staff.id };
    const unlinked = {
      uploadedBy: staff.id,
      taskReportId: null,
      dailyReportVersionId: null,
    };
    const taskAttachment = {
      uploadedBy: staff.id,
      taskReportId: "task-report-1",
      dailyReportVersionId: null,
    };
    const dailyAttachment = {
      uploadedBy: staff.id,
      taskReportId: null,
      dailyReportVersionId: "daily-version-1",
    };
    const dailyReport = {
      employeeId: staff.id,
      employeeDepartmentId: "dept-a",
      departmentManagerId: supervisor.id,
    };

    expect(canViewAttachment(staff, unlinked)).toBe(true);
    expect(canViewAttachment(supervisor, unlinked)).toBe(false);
    expect(canViewAttachment(superAdmin, unlinked)).toBe(false);
    expect(
      canViewAttachment(staff, taskAttachment, {
        task,
        reportAssignment,
        taskReport: { taskCreatedBy: supervisor.id },
      }),
    ).toBe(true);
    expect(
      canViewAttachment(supervisor, taskAttachment, {
        task,
        reportAssignment,
        taskReport: { taskCreatedBy: supervisor.id },
      }),
    ).toBe(true);
    expect(
      canViewAttachment(otherSupervisor, taskAttachment, {
        task,
        reportAssignment,
        taskReport: { taskCreatedBy: supervisor.id },
      }),
    ).toBe(false);
    expect(
      canViewAttachment(supervisor, dailyAttachment, {
        dailyReport,
      }),
    ).toBe(true);
    expect(
      canViewAttachment(superAdmin, dailyAttachment, { dailyReport }),
    ).toBe(true);
    expect(
      canViewAttachment(otherSupervisor, dailyAttachment, { dailyReport }),
    ).toBe(false);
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

  it("restricts performance evaluations to scoped active employees and never self", () => {
    const staffA = {
      id: staff.id,
      departmentId: "dept-a",
      role: "staff" as const,
      isActive: true,
    };
    const inactiveStaffA = { ...staffA, isActive: false };
    const staffB = {
      id: otherStaff.id,
      departmentId: "dept-b",
      role: "staff" as const,
      isActive: true,
    };
    const supervisorA = {
      id: otherSupervisor.id,
      departmentId: "dept-a",
      role: "supervisor" as const,
      isActive: true,
    };
    const owner = {
      id: superAdmin.id,
      departmentId: null,
      role: "super_admin" as const,
      isActive: true,
    };

    expect(canEvaluateEmployee(supervisor, staffA)).toBe(true);
    expect(canEvaluateEmployee(supervisor, inactiveStaffA)).toBe(false);
    expect(canEvaluateEmployee(supervisor, staffB)).toBe(false);
    expect(canEvaluateEmployee(supervisor, supervisorA)).toBe(false);
    expect(canEvaluateEmployee(supervisor, owner)).toBe(false);
    expect(canEvaluateEmployee(supervisor, { ...staffA, id: supervisor.id })).toBe(false);

    expect(canEvaluateEmployee(superAdmin, staffA)).toBe(true);
    expect(canEvaluateEmployee(superAdmin, staffB)).toBe(true);
    expect(canEvaluateEmployee(superAdmin, owner)).toBe(false);
    expect(canEvaluateEmployee(superAdmin, supervisorA)).toBe(true);

    expect(canEvaluateEmployee(staff, staffA)).toBe(false);
    expect(canEvaluateEmployee(staff, staffB)).toBe(false);
  });

  it("scopes assignment execution and time entry access", () => {
    const ownAssignment = { employeeId: staff.id };
    const peerAssignment = { employeeId: otherStaff.id };
    const managedTask = { createdBy: supervisor.id };
    const otherTask = { createdBy: otherSupervisor.id };

    expect(canExecuteAssignment(staff, ownAssignment)).toBe(true);
    expect(canExecuteAssignment(staff, peerAssignment)).toBe(false);
    expect(canExecuteAssignment(supervisor, ownAssignment)).toBe(false);
    expect(canExecuteAssignment(superAdmin, ownAssignment)).toBe(false);

    expect(canViewTimeEntries(staff, managedTask, ownAssignment)).toBe(true);
    expect(canViewTimeEntries(staff, otherTask, peerAssignment)).toBe(false);
    expect(canViewTimeEntries(supervisor, managedTask, ownAssignment)).toBe(true);
    expect(canViewTimeEntries(supervisor, otherTask, ownAssignment)).toBe(false);
    expect(canRequestTimeAdjustment(staff, ownAssignment)).toBe(true);
    expect(canRequestTimeAdjustment(staff, peerAssignment)).toBe(false);
    expect(canRequestTimeAdjustment(supervisor, ownAssignment)).toBe(false);
  });

  it("allows time adjustment review by the task creator or oversight", () => {
    const managedTask = { createdBy: supervisor.id };
    const otherTask = { createdBy: otherSupervisor.id };

    expect(canReviewTimeAdjustment(supervisor, managedTask)).toBe(true);
    expect(canReviewTimeAdjustment(supervisor, otherTask)).toBe(false);
    expect(canReviewTimeAdjustment(superAdmin, otherTask)).toBe(true);
    expect(canReviewTimeAdjustment(staff, managedTask)).toBe(false);
    expect(canRequestTimeAdjustment(superAdmin, { employeeId: superAdmin.id })).toBe(
      false,
    );
  });
});
