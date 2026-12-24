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
  departmentManagerId: string | null;
}

export interface AttachmentResource {
  uploadedBy: string;
  taskReportId: string | null;
  dailyReportVersionId: string | null;
}

export interface AttachmentAccessContext {
  task?: TaskResource;
  reportAssignment?: AssignmentEmployeeResource;
  taskReport?: TaskReportResource;
  dailyReport?: DailyReportResource;
}

export interface TaskTimeResource {
  createdBy: string;
}

export interface AssignmentEmployeeResource {
  employeeId: string;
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
    return target.role === "staff" && sameDepartment(actor, target.departmentId);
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

export function canViewTaskReport(
  actor: AuthenticatedUser,
  task: TaskResource,
  assignment: AssignmentEmployeeResource,
  _report?: { id: string },
): boolean {
  if (roleHasPermission(actor.role, PERMISSIONS.TASK_REPORTS_OVERSIGHT)) {
    return true;
  }

  if (
    roleHasPermission(actor.role, PERMISSIONS.TASK_REPORTS_REVIEW_ASSIGNED) &&
    task.createdBy === actor.id
  ) {
    return true;
  }

  return assignment.employeeId === actor.id;
}

export function canViewDailyReport(
  actor: AuthenticatedUser,
  report: DailyReportResource,
): boolean {
  if (roleHasPermission(actor.role, PERMISSIONS.DAILY_REPORTS_OVERSIGHT)) {
    return true;
  }

  if (report.employeeId === actor.id) {
    return true;
  }

  if (
    roleHasPermission(actor.role, PERMISSIONS.DAILY_REPORTS_REVIEW_DEPARTMENT)
  ) {
    return (
      report.departmentManagerId !== null &&
      report.departmentManagerId === actor.id
    );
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
    return (
      report.departmentManagerId !== null &&
      report.departmentManagerId === actor.id
    );
  }

  return false;
}

export function canViewAttachment(
  actor: AuthenticatedUser,
  attachment: AttachmentResource,
  context?: AttachmentAccessContext,
): boolean {
  if (!roleHasPermission(actor.role, PERMISSIONS.ATTACHMENTS_VIEW)) {
    return false;
  }

  if (attachment.taskReportId !== null) {
    if (!context?.task || !context.reportAssignment) {
      return false;
    }

    return canViewTaskReport(
      actor,
      context.task,
      context.reportAssignment,
      { id: attachment.taskReportId },
    );
  }

  if (attachment.dailyReportVersionId !== null) {
    if (!context?.dailyReport) {
      return false;
    }

    return canViewDailyReport(actor, context.dailyReport);
  }

  return attachment.uploadedBy === actor.id;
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

export function canExecuteAssignment(
  actor: AuthenticatedUser,
  assignment: AssignmentEmployeeResource,
): boolean {
  return (
    roleHasPermission(actor.role, PERMISSIONS.ASSIGNMENTS_EXECUTE) &&
    actor.id === assignment.employeeId
  );
}

export function canViewTimeEntries(
  actor: AuthenticatedUser,
  task: TaskTimeResource,
  assignment: AssignmentEmployeeResource,
): boolean {
  if (roleHasPermission(actor.role, PERMISSIONS.TIME_ENTRIES_VIEW_ALL)) {
    return true;
  }

  if (roleHasPermission(actor.role, PERMISSIONS.TIME_ENTRIES_VIEW_MANAGED)) {
    return task.createdBy === actor.id;
  }

  if (
    roleHasPermission(actor.role, PERMISSIONS.TIME_ENTRIES_VIEW_ASSIGNED)
  ) {
    return assignment.employeeId === actor.id;
  }

  return false;
}

export function canReviewTimeAdjustment(
  actor: AuthenticatedUser,
  task: TaskTimeResource,
): boolean {
  if (roleHasPermission(actor.role, PERMISSIONS.TIME_ENTRIES_INTERVENE)) {
    return true;
  }

  if (
    roleHasPermission(actor.role, PERMISSIONS.TIME_ENTRIES_REVIEW_ADJUSTMENT)
  ) {
    return task.createdBy === actor.id;
  }

  return false;
}

export function canRequestTimeAdjustment(
  actor: AuthenticatedUser,
  assignment: AssignmentEmployeeResource,
): boolean {
  return (
    roleHasPermission(actor.role, PERMISSIONS.TIME_ENTRIES_REQUEST_ADJUSTMENT) &&
    actor.id === assignment.employeeId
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

export interface EvaluateEmployeeResource extends EmployeeResource {
  isActive: boolean;
}

export function canEvaluateEmployee(
  actor: AuthenticatedUser,
  target: EvaluateEmployeeResource,
): boolean {
  if (actor.id === target.id) {
    return false;
  }

  if (roleHasPermission(actor.role, PERMISSIONS.PERFORMANCE_EVALUATE_ALL)) {
    return true;
  }

  if (roleHasPermission(actor.role, PERMISSIONS.PERFORMANCE_EVALUATE_TEAM)) {
    return (
      target.isActive &&
      target.role === "staff" &&
      sameDepartment(actor, target.departmentId)
    );
  }

  return false;
}
