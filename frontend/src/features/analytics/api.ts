import {
  apiRequest,
  requestWithMeta,
  type QueryParams,
} from "@/lib/api/client";
import type {
  AnalyticsOverview,
  DepartmentAnalytics,
  EmployeeAnalytics,
  PaginationMeta,
  PerformanceEvaluation,
  PerformanceEvaluationInput,
  PerformanceEvaluationListResult,
  PerformanceEvaluationUpdateInput,
  TaskAnalytics,
} from "@/lib/api/types";
import type { PeriodQueryParams } from "./helpers";

export interface DepartmentAnalyticsParams extends PeriodQueryParams {
  page?: number;
  limit?: number;
}

export interface ListEvaluationsParams {
  employeeId: string;
  page?: number;
  limit?: number;
}

function periodQuery(params: PeriodQueryParams): QueryParams {
  return { from: params.from, to: params.to };
}

export function getAnalyticsOverview(
  params: PeriodQueryParams = {},
): Promise<AnalyticsOverview> {
  return apiRequest<AnalyticsOverview>("/analytics/overview", {
    query: periodQuery(params),
  });
}

export function getTaskAnalytics(
  params: PeriodQueryParams = {},
): Promise<TaskAnalytics> {
  return apiRequest<TaskAnalytics>("/analytics/tasks", {
    query: periodQuery(params),
  });
}

export function getEmployeeAnalytics(
  employeeId: string,
  params: PeriodQueryParams = {},
): Promise<EmployeeAnalytics> {
  return apiRequest<EmployeeAnalytics>(
    `/analytics/employees/${employeeId}`,
    { query: periodQuery(params) },
  );
}

export async function getDepartmentAnalytics(
  departmentId: string,
  params: DepartmentAnalyticsParams = {},
): Promise<DepartmentAnalytics> {
  const page = params.page ?? 1;
  const limit = params.limit ?? 20;
  const result = await requestWithMeta<
    Omit<DepartmentAnalytics, "pagination">,
    { pagination?: PaginationMeta }
  >(`/analytics/departments/${departmentId}`, {
    query: { ...periodQuery(params), page, limit },
  });
  const pagination = result.meta?.pagination ?? {
    page,
    limit,
    total: result.data.employees.length,
    totalPages: 1,
  };
  return { ...result.data, pagination };
}

export async function listEvaluations(
  params: ListEvaluationsParams,
): Promise<PerformanceEvaluationListResult> {
  const page = params.page ?? 1;
  const limit = params.limit ?? 20;
  const result = await requestWithMeta<
    { evaluations: PerformanceEvaluation[] },
    { pagination?: PaginationMeta }
  >("/performance-evaluations", {
    query: { employeeId: params.employeeId, page, limit },
  });
  const pagination = result.meta?.pagination ?? {
    page,
    limit,
    total: result.data.evaluations.length,
    totalPages: 1,
  };
  return { evaluations: result.data.evaluations, pagination };
}

export function getEvaluation(id: string): Promise<PerformanceEvaluation> {
  return apiRequest<PerformanceEvaluation>(`/performance-evaluations/${id}`);
}

export function createEvaluation(
  body: PerformanceEvaluationInput,
): Promise<PerformanceEvaluation> {
  return apiRequest<PerformanceEvaluation>("/performance-evaluations", {
    method: "POST",
    body,
  });
}

export function updateEvaluation(
  id: string,
  body: PerformanceEvaluationUpdateInput,
): Promise<PerformanceEvaluation> {
  return apiRequest<PerformanceEvaluation>(`/performance-evaluations/${id}`, {
    method: "PATCH",
    body,
  });
}

export function deleteEvaluation(id: string): Promise<void> {
  return apiRequest<void>(`/performance-evaluations/${id}`, {
    method: "DELETE",
  });
}
