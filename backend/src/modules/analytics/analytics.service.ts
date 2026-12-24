import { env } from "../../app/config/env.js";
import { AppError } from "../../shared/errors/app-error.js";
import type { PaginationMeta } from "../../shared/http/api-response.js";
import type { UserRole } from "../../db/schema/enums.js";
import { PERMISSIONS, roleHasPermission } from "../auth/auth.permissions.js";
import { canViewPerformance } from "../auth/auth.policies.js";
import type { AuthenticatedUser } from "../auth/auth.types.js";
import * as departmentsRepository from "../departments/departments.repository.js";
import * as usersRepository from "../users/users.repository.js";
import type { PublicUser } from "../users/users.repository.js";
import {
  resolveAnalyticsPeriod,
  type ResolvedAnalyticsPeriod,
} from "./analytics-period.js";
import * as analyticsRepository from "./analytics.repository.js";
import type {
  AnalyticsEntityScope,
  PerformanceMetrics,
  TaskPriorityMetrics,
} from "./analytics.repository.js";
import type {
  AnalyticsPeriodQuery,
  DepartmentAnalyticsQuery,
} from "./analytics.schemas.js";

export interface AnalyticsScopeResponse {
  type: "company" | "department" | "self";
  departmentId: string | null;
  employeeId: string | null;
}

export interface AnalyticsPeriodResponse {
  from: string;
  to: string;
  timezone: string;
}

export interface AnalyticsEmployeeSummary {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  role: UserRole;
  departmentId: string | null;
  isActive: boolean;
}

export interface AnalyticsOverview {
  scope: AnalyticsScopeResponse;
  period: AnalyticsPeriodResponse;
  metrics: PerformanceMetrics;
}

export interface TaskAnalytics extends AnalyticsOverview {
  byPriority: TaskPriorityMetrics[];
  byAssignmentStatus: {
    status: "assigned" | "in_progress" | "paused" | "submitted" | "completed";
    count: number;
  }[];
}

export interface EmployeeAnalytics {
  employee: AnalyticsEmployeeSummary;
  department: { id: string; name: string; code: string } | null;
  period: AnalyticsPeriodResponse;
  metrics: PerformanceMetrics;
}

export interface DepartmentAnalytics {
  department: {
    id: string;
    name: string;
    code: string;
    description: string | null;
    isActive: boolean;
  };
  period: AnalyticsPeriodResponse;
  metrics: PerformanceMetrics;
  employees: {
    employee: AnalyticsEmployeeSummary;
    metrics: PerformanceMetrics;
  }[];
  pagination: PaginationMeta;
}

const PRIORITIES = ["low", "medium", "high", "critical"] as const;
const ASSIGNMENT_STATUSES = [
  "assigned",
  "in_progress",
  "paused",
  "submitted",
  "completed",
] as const;

function forbidden(message: string): AppError {
  return new AppError(403, "FORBIDDEN", message);
}

function employeeNotFound(): AppError {
  return new AppError(404, "USER_NOT_FOUND", "Employee not found");
}

function departmentNotFound(): AppError {
  return new AppError(404, "DEPARTMENT_NOT_FOUND", "Department not found");
}

function buildPagination(
  page: number,
  limit: number,
  total: number,
): PaginationMeta {
  return {
    page,
    limit,
    total,
    totalPages: Math.ceil(total / limit),
  };
}

function toPeriodResponse(
  period: ResolvedAnalyticsPeriod,
): AnalyticsPeriodResponse {
  return {
    from: period.from,
    to: period.to,
    timezone: period.timezone,
  };
}

function toEmployeeSummary(user: PublicUser): AnalyticsEmployeeSummary {
  return {
    id: user.id,
    firstName: user.firstName,
    lastName: user.lastName,
    email: user.email,
    role: user.role,
    departmentId: user.departmentId,
    isActive: user.isActive,
  };
}

interface ResolvedScope {
  entity: AnalyticsEntityScope;
  response: AnalyticsScopeResponse;
}

export function resolveAnalyticsScope(
  actor: AuthenticatedUser,
): ResolvedScope {
  if (roleHasPermission(actor.role, PERMISSIONS.PERFORMANCE_VIEW_ALL)) {
    return {
      entity: { type: "company" },
      response: { type: "company", departmentId: null, employeeId: null },
    };
  }

  if (roleHasPermission(actor.role, PERMISSIONS.PERFORMANCE_VIEW_TEAM)) {
    return {
      entity: { type: "department", departmentId: actor.departmentId },
      response: {
        type: "department",
        departmentId: actor.departmentId,
        employeeId: null,
      },
    };
  }

  if (roleHasPermission(actor.role, PERMISSIONS.PERFORMANCE_VIEW_SELF)) {
    return {
      entity: { type: "employee", employeeId: actor.id },
      response: { type: "self", departmentId: null, employeeId: actor.id },
    };
  }

  throw forbidden("You do not have permission to view performance analytics");
}

function resolvePeriod(query: AnalyticsPeriodQuery): {
  period: ResolvedAnalyticsPeriod;
  context: { start: Date; endExclusive: Date; now: Date };
} {
  const now = new Date();
  const period = resolveAnalyticsPeriod({
    from: query.from,
    to: query.to,
    timeZone: env.APP_TIMEZONE,
    now,
  });

  return {
    period,
    context: { start: period.start, endExclusive: period.endExclusive, now },
  };
}

export async function getOverview(
  actor: AuthenticatedUser,
  query: AnalyticsPeriodQuery,
): Promise<AnalyticsOverview> {
  const scope = resolveAnalyticsScope(actor);
  const { period, context } = resolvePeriod(query);
  const metrics = await analyticsRepository.getAggregateMetrics(
    scope.entity,
    context,
  );

  return {
    scope: scope.response,
    period: toPeriodResponse(period),
    metrics,
  };
}

export async function getTaskAnalytics(
  actor: AuthenticatedUser,
  query: AnalyticsPeriodQuery,
): Promise<TaskAnalytics> {
  const scope = resolveAnalyticsScope(actor);
  const { period, context } = resolvePeriod(query);

  const [metrics, priorityRows, statusRows] = await Promise.all([
    analyticsRepository.getAggregateMetrics(scope.entity, context),
    analyticsRepository.getPriorityBreakdown(scope.entity, context),
    analyticsRepository.getAssignmentStatusBreakdown(scope.entity, context),
  ]);

  const byPriority: TaskPriorityMetrics[] = PRIORITIES.map((priority) => {
    const row = priorityRows.find((entry) => entry.priority === priority);
    return (
      row ?? {
        priority,
        tasksAssigned: 0,
        tasksCompleted: 0,
        tasksInProgress: 0,
        tasksOverdue: 0,
        completionRate: null,
      }
    );
  });

  const byAssignmentStatus = ASSIGNMENT_STATUSES.map((status) => ({
    status,
    count: statusRows.find((entry) => entry.status === status)?.count ?? 0,
  }));

  return {
    scope: scope.response,
    period: toPeriodResponse(period),
    metrics,
    byPriority,
    byAssignmentStatus,
  };
}

export async function getEmployeeAnalytics(
  actor: AuthenticatedUser,
  employeeId: string,
  query: AnalyticsPeriodQuery,
): Promise<EmployeeAnalytics> {
  const target = await usersRepository.findUserById(employeeId);
  if (!target) {
    throw employeeNotFound();
  }

  if (
    !canViewPerformance(actor, {
      id: target.id,
      departmentId: target.departmentId,
    })
  ) {
    throw forbidden("You do not have permission to view this employee");
  }

  const { period, context } = resolvePeriod(query);
  const [department, metrics] = await Promise.all([
    target.departmentId
      ? departmentsRepository.findDepartmentById(target.departmentId)
      : Promise.resolve(undefined),
    analyticsRepository.getAggregateMetrics(
      { type: "employee", employeeId: target.id },
      context,
    ),
  ]);

  return {
    employee: toEmployeeSummary(target),
    department: department
      ? { id: department.id, name: department.name, code: department.code }
      : null,
    period: toPeriodResponse(period),
    metrics,
  };
}

export async function getDepartmentAnalytics(
  actor: AuthenticatedUser,
  departmentId: string,
  query: DepartmentAnalyticsQuery,
): Promise<DepartmentAnalytics> {
  const department = await departmentsRepository.findDepartmentById(departmentId);
  if (!department) {
    throw departmentNotFound();
  }

  const canViewAll = roleHasPermission(
    actor.role,
    PERMISSIONS.PERFORMANCE_VIEW_ALL,
  );
  const canViewTeam =
    roleHasPermission(actor.role, PERMISSIONS.PERFORMANCE_VIEW_TEAM) &&
    actor.departmentId !== null &&
    actor.departmentId === department.id;

  if (!canViewAll && !canViewTeam) {
    throw forbidden("You do not have permission to view this department");
  }

  const { period, context } = resolvePeriod(query);
  const [{ users: roster, total }, metrics] = await Promise.all([
    usersRepository.listUsers({
      scope: { type: "department", departmentId: department.id },
      page: query.page,
      limit: query.limit,
    }),
    analyticsRepository.getAggregateMetrics(
      { type: "department", departmentId: department.id },
      context,
    ),
  ]);

  const metricsByEmployee = await analyticsRepository.getMetricsByEmployee(
    roster.map((user) => user.id),
    context,
  );

  const employees = roster.map((user) => ({
    employee: toEmployeeSummary(user),
    metrics:
      metricsByEmployee.get(user.id) ??
      analyticsRepository.createEmptyMetrics(),
  }));

  return {
    department: {
      id: department.id,
      name: department.name,
      code: department.code,
      description: department.description,
      isActive: department.isActive,
    },
    period: toPeriodResponse(period),
    metrics,
    employees,
    pagination: buildPagination(query.page, query.limit, total),
  };
}
