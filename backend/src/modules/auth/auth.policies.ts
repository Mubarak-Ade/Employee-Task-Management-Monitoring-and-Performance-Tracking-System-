import type { UserRole } from "../../db/schema/enums.js";
import { PERMISSIONS, roleHasPermission } from "./auth.permissions.js";
import type { AuthenticatedUser } from "./auth.types.js";

/**
 * Resource-level authorization helpers.
 *
 * Broad role/permission checks happen in middleware; these functions enforce
 * ownership, department and management scope against the actual record.
 */

export interface EmployeeResource {
  id: string;
  departmentId: string | null;
  role: UserRole;
}

export interface TaskResource {
  createdBy: string;
  assigneeIds: readonly string[];
}

export interface TaskReportResource {
  taskCreatedBy: string;
}

export interface DailyReportResource {
  employeeId: string;
  employeeDepartmentId: string | null;
}

function sameDepartment(
  actor: AuthenticatedUser,
  departmentId: string | null,
): boolean {
  return actor.departmentId !== null && actor.departmentId === departmentId;
}

export function canViewEmployee(
  actor: AuthenticatedUser,
  target: EmployeeResource,
): boolean {
  if (roleHasPermission(actor.role, PERMISSIONS.EMPLOYEES_VIEW_ALL)) {
    return true;
  }

  if (roleHasPermission(actor.role, PERMISSIONS.EMPLOYEES_VIEW_DEPARTMENT)) {
    return sameDepartment(actor, target.departmentId);
  }

  if (roleHasPermission(actor.role, PERMISSIONS.EMPLOYEES_VIEW_SELF)) {
    return actor.id === target.id;
  }

  return false;
}

export function canManageEmployee(
  actor: AuthenticatedUser,
  target: EmployeeResource,
): boolean {
  if (roleHasPermission(actor.role, PERMISSIONS.EMPLOYEES_MANAGE_ALL)) {
    return true;
  }

  if (roleHasPermission(actor.role, PERMISSIONS.EMPLOYEES_MANAGE_DEPARTMENT)) {
    return (
      target.role !== "super_admin" && sameDepartment(actor, target.departmentId)
    );
  }

  return false;
}

export function canViewTask(
  actor: AuthenticatedUser,
  task: TaskResource,
): boolean {
  if (roleHasPermission(actor.role, PERMISSIONS.TASKS_VIEW_ALL)) {
    return true;
  }

  if (roleHasPermission(actor.role, PERMISSIONS.TASKS_VIEW_MANAGED)) {
    return task.createdBy === actor.id;
  }

  if (roleHasPermission(actor.role, PERMISSIONS.TASKS_VIEW_ASSIGNED)) {
    return task.assigneeIds.includes(actor.id);
  }

  return false;
}

export function canReviewTaskReport(
  actor: AuthenticatedUser,
  report: TaskReportResource,
): boolean {
  if (roleHasPermission(actor.role, PERMISSIONS.TASK_REPORTS_OVERSIGHT)) {
    return true;
  }

  if (
    roleHasPermission(actor.role, PERMISSIONS.TASK_REPORTS_REVIEW_ASSIGNED)
  ) {
    return report.taskCreatedBy === actor.id;
  }

  return false;
}

export function canReviewDailyReport(
  actor: AuthenticatedUser,
  report: DailyReportResource,
): boolean {
  if (roleHasPermission(actor.role, PERMISSIONS.DAILY_REPORTS_OVERSIGHT)) {
    return true;
  }

  if (
    roleHasPermission(actor.role, PERMISSIONS.DAILY_REPORTS_REVIEW_DEPARTMENT)
  ) {
    return sameDepartment(actor, report.employeeDepartmentId);
  }

  return false;
}

export function canCancelTask(
  actor: AuthenticatedUser,
  task: { createdBy: string },
): boolean {
  if (roleHasPermission(actor.role, PERMISSIONS.TASKS_CANCEL_ANY)) {
    return true;
  }

  if (roleHasPermission(actor.role, PERMISSIONS.TASKS_CANCEL_MANAGED)) {
    return task.createdBy === actor.id;
  }

  return false;
}

export function canReassignTask(
  actor: AuthenticatedUser,
  task: { createdBy: string },
): boolean {
  if (roleHasPermission(actor.role, PERMISSIONS.TASKS_REASSIGN_INTERVENE)) {
    return true;
  }

  if (roleHasPermission(actor.role, PERMISSIONS.TASKS_REASSIGN)) {
    return task.createdBy === actor.id;
  }

  return false;
}

export function canRequestReassignment(
  actor: AuthenticatedUser,
  assignmentEmployeeId: string,
): boolean {
  return (
    roleHasPermission(actor.role, PERMISSIONS.TASKS_REQUEST_REASSIGNMENT) &&
    actor.id === assignmentEmployeeId
  );
}

export function canViewPerformance(
  actor: AuthenticatedUser,
  target: { id: string; departmentId: string | null },
): boolean {
  if (roleHasPermission(actor.role, PERMISSIONS.PERFORMANCE_VIEW_ALL)) {
    return true;
  }

  if (roleHasPermission(actor.role, PERMISSIONS.PERFORMANCE_VIEW_TEAM)) {
    return sameDepartment(actor, target.departmentId);
  }

  if (roleHasPermission(actor.role, PERMISSIONS.PERFORMANCE_VIEW_SELF)) {
    return actor.id === target.id;
  }

  return false;
}
