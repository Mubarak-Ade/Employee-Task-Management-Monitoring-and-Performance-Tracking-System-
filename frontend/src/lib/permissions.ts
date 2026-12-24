/**
 * Permission names and resource-level policy helpers mirrored from the backend
 * (`backend/src/modules/auth/auth.permissions.ts` and `auth.policies.ts`).
 *
 * UI gating is a convenience layer only; the server remains the source of truth.
 */

export const PERMISSIONS = {
  DEPARTMENTS_VIEW_ALL: "departments:view_all",
  DEPARTMENTS_VIEW_DEPARTMENT: "departments:view_department",
  DEPARTMENTS_MANAGE: "departments:manage",

  EMPLOYEES_VIEW_ALL: "employees:view_all",
  EMPLOYEES_VIEW_DEPARTMENT: "employees:view_department",
  EMPLOYEES_VIEW_SELF: "employees:view_self",
  EMPLOYEES_MANAGE_ALL: "employees:manage_all",
  EMPLOYEES_MANAGE_DEPARTMENT: "employees:manage_department",

  TASKS_CREATE: "tasks:create",
  TASKS_ASSIGN: "tasks:assign",
  TASKS_ASSIGN_CROSS_DEPARTMENT: "tasks:assign_cross_department",
  TASKS_VIEW_ALL: "tasks:view_all",
  TASKS_VIEW_MANAGED: "tasks:view_managed",
  TASKS_VIEW_ASSIGNED: "tasks:view_assigned",
  TASKS_UPDATE_MANAGED: "tasks:update_managed",
  TASKS_REASSIGN: "tasks:reassign",
  TASKS_REASSIGN_INTERVENE: "tasks:reassign_intervene",
  TASKS_REQUEST_REASSIGNMENT: "tasks:request_reassignment",
  TASKS_CANCEL_MANAGED: "tasks:cancel_managed",
  TASKS_CANCEL_ANY: "tasks:cancel_any",

  ASSIGNMENTS_EXECUTE: "assignments:execute",

  TIME_ENTRIES_VIEW_ALL: "time_entries:view_all",
  TIME_ENTRIES_VIEW_MANAGED: "time_entries:view_managed",
  TIME_ENTRIES_VIEW_ASSIGNED: "time_entries:view_assigned",
  TIME_ENTRIES_LOG_MANUAL: "time_entries:log_manual",
  TIME_ENTRIES_REQUEST_ADJUSTMENT: "time_entries:request_adjustment",
  TIME_ENTRIES_REVIEW_ADJUSTMENT: "time_entries:review_adjustment",
  TIME_ENTRIES_INTERVENE: "time_entries:intervene",

  TASK_REPORTS_VIEW: "task_reports:view",
  TASK_REPORTS_SUBMIT: "task_reports:submit",
  TASK_REPORTS_REVIEW_ASSIGNED: "task_reports:review_assigned",
  TASK_REPORTS_OVERSIGHT: "task_reports:oversight",

  DAILY_REPORTS_VIEW: "daily_reports:view",
  DAILY_REPORTS_SUBMIT: "daily_reports:submit",
  DAILY_REPORTS_REVIEW_DEPARTMENT: "daily_reports:review_department",
  DAILY_REPORTS_OVERSIGHT: "daily_reports:oversight",

  ATTACHMENTS_UPLOAD: "attachments:upload",
  ATTACHMENTS_VIEW: "attachments:view",

  NOTIFICATIONS_MANAGE_OWN: "notifications:manage_own",

  PERFORMANCE_VIEW_ALL: "performance:view_all",
  PERFORMANCE_VIEW_TEAM: "performance:view_team",
  PERFORMANCE_VIEW_SELF: "performance:view_self",
  PERFORMANCE_EVALUATE_TEAM: "performance:evaluate_team",
  PERFORMANCE_EVALUATE_ALL: "performance:evaluate_all",

  REPORTS_GENERATE_COMPANY: "reports:generate_company",
  REPORTS_GENERATE_TEAM: "reports:generate_team",
  REPORTS_GENERATE_SELF: "reports:generate_self",

  SYSTEM_SETTINGS_MANAGE: "system:settings_manage",
} as const;

export type Permission = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];

export interface Actor {
  id: string;
  role: string;
  departmentId: string | null;
}

export interface PermissionHolder {
  id: string;
  role: string;
  departmentId: string | null;
  permissions: readonly string[];
}

export function hasPermission(holder: Pick<PermissionHolder, "permissions">, permission: string): boolean {
  return holder.permissions.includes(permission);
}

export function hasAnyPermission(
  holder: Pick<PermissionHolder, "permissions">,
  permissions: readonly string[],
): boolean {
  return permissions.some((permission) => holder.permissions.includes(permission));
}

export function hasAllPermissions(
  holder: Pick<PermissionHolder, "permissions">,
  permissions: readonly string[],
): boolean {
  return permissions.every((permission) => holder.permissions.includes(permission));
}

function sameDepartment(actor: Actor, departmentId: string | null): boolean {
  return actor.departmentId !== null && actor.departmentId === departmentId;
}

export function canViewEmployees(holder: Pick<PermissionHolder, "permissions">): boolean {
  return hasAnyPermission(holder, [
    PERMISSIONS.EMPLOYEES_VIEW_ALL,
    PERMISSIONS.EMPLOYEES_VIEW_DEPARTMENT,
    PERMISSIONS.EMPLOYEES_VIEW_SELF,
  ]);
}

export function canViewEmployee(
  holder: PermissionHolder,
  target: { id: string; departmentId: string | null },
): boolean {
  if (hasPermission(holder, PERMISSIONS.EMPLOYEES_VIEW_ALL)) return true;
  if (hasPermission(holder, PERMISSIONS.EMPLOYEES_VIEW_DEPARTMENT)) {
    return sameDepartment(holder, target.departmentId);
  }
  if (hasPermission(holder, PERMISSIONS.EMPLOYEES_VIEW_SELF)) {
    return holder.id === target.id;
  }
  return false;
}

export function canManageEmployee(
  holder: PermissionHolder,
  target: { id: string; departmentId: string | null; role: string },
): boolean {
  if (hasPermission(holder, PERMISSIONS.EMPLOYEES_MANAGE_ALL)) return true;
  if (hasPermission(holder, PERMISSIONS.EMPLOYEES_MANAGE_DEPARTMENT)) {
    return target.role === "staff" && sameDepartment(holder, target.departmentId);
  }
  return false;
}

export function canViewDepartments(holder: Pick<PermissionHolder, "permissions">): boolean {
  return hasAnyPermission(holder, [
    PERMISSIONS.DEPARTMENTS_VIEW_ALL,
    PERMISSIONS.DEPARTMENTS_VIEW_DEPARTMENT,
  ]);
}

export function canViewTasks(holder: Pick<PermissionHolder, "permissions">): boolean {
  return hasAnyPermission(holder, [
    PERMISSIONS.TASKS_VIEW_ALL,
    PERMISSIONS.TASKS_VIEW_MANAGED,
    PERMISSIONS.TASKS_VIEW_ASSIGNED,
  ]);
}

export function canViewTask(
  holder: PermissionHolder,
  task: { createdBy: string; assigneeIds: readonly string[] },
): boolean {
  if (hasPermission(holder, PERMISSIONS.TASKS_VIEW_ALL)) return true;
  if (hasPermission(holder, PERMISSIONS.TASKS_VIEW_MANAGED)) {
    return task.createdBy === holder.id;
  }
  if (hasPermission(holder, PERMISSIONS.TASKS_VIEW_ASSIGNED)) {
    return task.assigneeIds.includes(holder.id);
  }
  return false;
}

export function canCreateTask(holder: Pick<PermissionHolder, "permissions">): boolean {
  return hasAllPermissions(holder, [PERMISSIONS.TASKS_CREATE, PERMISSIONS.TASKS_ASSIGN]);
}

export function canUpdateTask(holder: PermissionHolder, task: { createdBy: string }): boolean {
  return hasPermission(holder, PERMISSIONS.TASKS_UPDATE_MANAGED) && task.createdBy === holder.id;
}

export function canCancelTask(holder: PermissionHolder, task: { createdBy: string }): boolean {
  if (hasPermission(holder, PERMISSIONS.TASKS_CANCEL_ANY)) return true;
  return hasPermission(holder, PERMISSIONS.TASKS_CANCEL_MANAGED) && task.createdBy === holder.id;
}

export function canReassignTask(holder: PermissionHolder, task: { createdBy: string }): boolean {
  if (hasPermission(holder, PERMISSIONS.TASKS_REASSIGN_INTERVENE)) return true;
  return hasPermission(holder, PERMISSIONS.TASKS_REASSIGN) && task.createdBy === holder.id;
}

export function canRequestReassignment(holder: PermissionHolder, assignmentEmployeeId: string): boolean {
  return hasPermission(holder, PERMISSIONS.TASKS_REQUEST_REASSIGNMENT) && holder.id === assignmentEmployeeId;
}

export function canExecuteAssignment(holder: PermissionHolder, assignmentEmployeeId: string): boolean {
  return hasPermission(holder, PERMISSIONS.ASSIGNMENTS_EXECUTE) && holder.id === assignmentEmployeeId;
}

export function canViewTimeEntries(holder: PermissionHolder, task: { createdBy: string }, assignmentEmployeeId: string): boolean {
  if (hasPermission(holder, PERMISSIONS.TIME_ENTRIES_VIEW_ALL)) return true;
  if (hasPermission(holder, PERMISSIONS.TIME_ENTRIES_VIEW_MANAGED)) return task.createdBy === holder.id;
  if (hasPermission(holder, PERMISSIONS.TIME_ENTRIES_VIEW_ASSIGNED)) return assignmentEmployeeId === holder.id;
  return false;
}

export function canReviewTimeAdjustment(holder: PermissionHolder, task: { createdBy: string }): boolean {
  if (hasPermission(holder, PERMISSIONS.TIME_ENTRIES_INTERVENE)) return true;
  return hasPermission(holder, PERMISSIONS.TIME_ENTRIES_REVIEW_ADJUSTMENT) && task.createdBy === holder.id;
}

export function canRequestTimeAdjustment(holder: PermissionHolder, assignmentEmployeeId: string): boolean {
  return hasPermission(holder, PERMISSIONS.TIME_ENTRIES_REQUEST_ADJUSTMENT) && holder.id === assignmentEmployeeId;
}

export function canViewTaskReports(holder: PermissionHolder, task: { createdBy: string }, assignmentEmployeeId: string): boolean {
  if (hasPermission(holder, PERMISSIONS.TASK_REPORTS_OVERSIGHT)) return true;
  if (
    hasPermission(holder, PERMISSIONS.TASK_REPORTS_REVIEW_ASSIGNED) &&
    task.createdBy === holder.id
  ) {
    return true;
  }
  return assignmentEmployeeId === holder.id;
}

export function canReviewTaskReport(holder: PermissionHolder, task: { createdBy: string }): boolean {
  if (hasPermission(holder, PERMISSIONS.TASK_REPORTS_OVERSIGHT)) return true;
  return (
    hasPermission(holder, PERMISSIONS.TASK_REPORTS_REVIEW_ASSIGNED) &&
    task.createdBy === holder.id
  );
}

export function canViewDailyReports(holder: Pick<PermissionHolder, "permissions">): boolean {
  return hasAnyPermission(holder, [
    PERMISSIONS.DAILY_REPORTS_SUBMIT,
    PERMISSIONS.DAILY_REPORTS_REVIEW_DEPARTMENT,
    PERMISSIONS.DAILY_REPORTS_OVERSIGHT,
  ]);
}

export function canReviewDailyReports(holder: Pick<PermissionHolder, "permissions">): boolean {
  return hasAnyPermission(holder, [
    PERMISSIONS.DAILY_REPORTS_REVIEW_DEPARTMENT,
    PERMISSIONS.DAILY_REPORTS_OVERSIGHT,
  ]);
}

export function canViewDailyReport(
  holder: PermissionHolder,
  report: { employeeId: string; departmentManagerId: string | null },
): boolean {
  if (hasPermission(holder, PERMISSIONS.DAILY_REPORTS_OVERSIGHT)) return true;
  if (report.employeeId === holder.id) return true;
  if (hasPermission(holder, PERMISSIONS.DAILY_REPORTS_REVIEW_DEPARTMENT)) {
    return report.departmentManagerId !== null && report.departmentManagerId === holder.id;
  }
  return false;
}

export function canReviewDailyReport(
  holder: PermissionHolder,
  report: { employeeId: string; employeeDepartmentId: string | null; departmentManagerId: string | null },
): boolean {
  if (hasPermission(holder, PERMISSIONS.DAILY_REPORTS_OVERSIGHT)) return true;
  if (hasPermission(holder, PERMISSIONS.DAILY_REPORTS_REVIEW_DEPARTMENT)) {
    return report.departmentManagerId !== null && report.departmentManagerId === holder.id;
  }
  return false;
}

export function authorizationScopeLabel(
  holder: Pick<PermissionHolder, "permissions">,
): "Organization" | "Department" | "Self-service" {
  if (
    hasAnyPermission(holder, [
      PERMISSIONS.EMPLOYEES_VIEW_ALL,
      PERMISSIONS.TASKS_VIEW_ALL,
      PERMISSIONS.DEPARTMENTS_VIEW_ALL,
      PERMISSIONS.DAILY_REPORTS_OVERSIGHT,
    ])
  ) {
    return "Organization";
  }
  if (
    hasAnyPermission(holder, [
      PERMISSIONS.EMPLOYEES_VIEW_DEPARTMENT,
      PERMISSIONS.TASKS_VIEW_MANAGED,
      PERMISSIONS.DEPARTMENTS_VIEW_DEPARTMENT,
      PERMISSIONS.DAILY_REPORTS_REVIEW_DEPARTMENT,
    ])
  ) {
    return "Department";
  }
  return "Self-service";
}

export function canViewRequests(holder: Pick<PermissionHolder, "permissions">): boolean {
  return hasAnyPermission(holder, [
    PERMISSIONS.TASKS_REASSIGN,
    PERMISSIONS.TASKS_REASSIGN_INTERVENE,
    PERMISSIONS.TASKS_REQUEST_REASSIGNMENT,
  ]);
}

export function canViewAnalytics(holder: Pick<PermissionHolder, "permissions">): boolean {
  return hasAnyPermission(holder, [
    PERMISSIONS.PERFORMANCE_VIEW_ALL,
    PERMISSIONS.PERFORMANCE_VIEW_TEAM,
    PERMISSIONS.PERFORMANCE_VIEW_SELF,
  ]);
}

export function canViewPerformance(
  holder: PermissionHolder,
  target: { id: string; departmentId: string | null },
): boolean {
  if (hasPermission(holder, PERMISSIONS.PERFORMANCE_VIEW_ALL)) return true;
  if (hasPermission(holder, PERMISSIONS.PERFORMANCE_VIEW_TEAM)) {
    return sameDepartment(holder, target.departmentId);
  }
  if (hasPermission(holder, PERMISSIONS.PERFORMANCE_VIEW_SELF)) {
    return holder.id === target.id;
  }
  return false;
}

export interface EvaluateEmployeeTarget {
  id: string;
  departmentId: string | null;
  role: string;
  isActive: boolean;
}

export function canEvaluateEmployee(
  holder: PermissionHolder,
  target: EvaluateEmployeeTarget,
): boolean {
  if (holder.id === target.id) return false;
  if (hasPermission(holder, PERMISSIONS.PERFORMANCE_EVALUATE_ALL)) return true;
  if (hasPermission(holder, PERMISSIONS.PERFORMANCE_EVALUATE_TEAM)) {
    return target.isActive && target.role === "staff" && sameDepartment(holder, target.departmentId);
  }
  return false;
}
