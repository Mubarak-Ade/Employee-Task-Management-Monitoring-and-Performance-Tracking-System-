import type { UserRole } from "../../db/schema/enums.js";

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

/**
 * Role capability map.
 *
 * Policy boundaries preserved from the blueprint:
 * - super_admin does NOT receive routine task creation/assignment permissions.
 * - super_admin has oversight/intervention capabilities with explicit scope.
 * - supervisors are scoped to tasks they manage and their own department.
 * - staff are scoped to their own assignments and records.
 */
const ROLE_PERMISSIONS: Record<UserRole, readonly Permission[]> = {
  super_admin: [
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
    PERMISSIONS.ATTACHMENTS_VIEW,
    PERMISSIONS.NOTIFICATIONS_MANAGE_OWN,
    PERMISSIONS.PERFORMANCE_VIEW_ALL,
    PERMISSIONS.PERFORMANCE_EVALUATE_ALL,
    PERMISSIONS.REPORTS_GENERATE_COMPANY,
    PERMISSIONS.SYSTEM_SETTINGS_MANAGE,
  ],
  supervisor: [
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
    PERMISSIONS.ATTACHMENTS_VIEW,
    PERMISSIONS.NOTIFICATIONS_MANAGE_OWN,
    PERMISSIONS.PERFORMANCE_VIEW_TEAM,
    PERMISSIONS.PERFORMANCE_EVALUATE_TEAM,
    PERMISSIONS.REPORTS_GENERATE_TEAM,
  ],
  staff: [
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
    PERMISSIONS.ATTACHMENTS_UPLOAD,
    PERMISSIONS.ATTACHMENTS_VIEW,
    PERMISSIONS.NOTIFICATIONS_MANAGE_OWN,
    PERMISSIONS.PERFORMANCE_VIEW_SELF,
    PERMISSIONS.REPORTS_GENERATE_SELF,
  ],
};

export function getPermissionsForRole(role: UserRole): readonly Permission[] {
  return ROLE_PERMISSIONS[role];
}

export function roleHasPermission(
  role: UserRole,
  permission: Permission,
): boolean {
  return ROLE_PERMISSIONS[role].includes(permission);
}
