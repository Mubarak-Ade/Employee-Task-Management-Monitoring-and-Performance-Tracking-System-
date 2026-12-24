import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { listDepartments } from "@/features/departments/api";
import { listEmployees } from "@/features/employees/api";
import { queryKeys } from "@/lib/api/keys";
import type { PeriodQueryParams } from "./helpers";
import {
  createEvaluation,
  deleteEvaluation,
  getAnalyticsOverview,
  getDepartmentAnalytics,
  getEmployeeAnalytics,
  getTaskAnalytics,
  listEvaluations,
  updateEvaluation,
} from "./api";
import type { EvaluationFormSubmission } from "./EvaluationFormDialog";

export function useAnalyticsOverviewQuery(params: PeriodQueryParams) {
  return useQuery({
    queryKey: queryKeys.analytics.overview(params),
    queryFn: () => getAnalyticsOverview(params),
  });
}

export function useAnalyticsOverviewDepartmentsQuery(enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.departments.list({
      page: 1,
      limit: 100,
      scope: "analytics-overview",
    }),
    queryFn: () => listDepartments({ page: 1, limit: 100 }),
    enabled,
    staleTime: 60_000,
  });
}

export function useTaskAnalyticsQuery(params: PeriodQueryParams) {
  return useQuery({
    queryKey: queryKeys.analytics.tasks(params),
    queryFn: () => getTaskAnalytics(params),
  });
}

export function useAnalyticsEmployeesListQuery({
  page,
  limit,
  search,
  enabled,
}: {
  page: number;
  limit: number;
  search: string;
  enabled: boolean;
}) {
  return useQuery({
    queryKey: queryKeys.employees.list({
      page,
      limit,
      search: search || undefined,
      scope: "analytics-selector",
    }),
    queryFn: () =>
      listEmployees({
        page,
        limit,
        ...(search ? { search } : {}),
      }),
    enabled,
  });
}

export function useAnalyticsDepartmentsListQuery({
  page,
  limit,
  search,
  enabled,
}: {
  page: number;
  limit: number;
  search: string;
  enabled: boolean;
}) {
  return useQuery({
    queryKey: queryKeys.departments.list({
      page,
      limit,
      search: search || undefined,
      scope: "analytics-selector",
    }),
    queryFn: () =>
      listDepartments({
        page,
        limit,
        ...(search ? { search } : {}),
      }),
    enabled,
  });
}

export function useDepartmentAnalyticsQuery({
  departmentId,
  periodParams,
  page,
  limit,
}: {
  departmentId: string;
  periodParams: PeriodQueryParams;
  page: number;
  limit: number;
}) {
  const queryParams = {
    ...periodParams,
    page,
    limit,
  };

  return useQuery({
    queryKey: queryKeys.analytics.department(departmentId, queryParams),
    queryFn: () => getDepartmentAnalytics(departmentId, queryParams),
    enabled: Boolean(departmentId),
  });
}

export function useEmployeeAnalyticsQuery(
  employeeId: string,
  periodParams: PeriodQueryParams,
) {
  return useQuery({
    queryKey: queryKeys.analytics.employee(employeeId, periodParams),
    queryFn: () => getEmployeeAnalytics(employeeId, periodParams),
    enabled: Boolean(employeeId),
  });
}

export function useEmployeeEvaluationsQuery({
  employeeId,
  page,
  limit,
}: {
  employeeId: string;
  page: number;
  limit: number;
}) {
  return useQuery({
    queryKey: queryKeys.evaluations.list(employeeId, {
      page,
      limit,
    }),
    queryFn: () =>
      listEvaluations({
        employeeId,
        page,
        limit,
      }),
    enabled: Boolean(employeeId),
  });
}

export function useSaveEvaluationMutation({
  employeeId,
  onSuccess,
}: {
  employeeId: string;
  onSuccess?: () => void;
}) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      evaluationId,
      values,
    }: {
      evaluationId?: string;
      values: EvaluationFormSubmission;
    }) => {
      if (evaluationId) {
        return updateEvaluation(evaluationId, values);
      }
      return createEvaluation({ employeeId, ...values });
    },
    onSuccess: (_, variables) => {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.evaluations.all,
      });
      void queryClient.invalidateQueries({ queryKey: queryKeys.analytics.all });
      toast.success(
        variables.evaluationId ? "Evaluation updated" : "Evaluation created",
      );
      onSuccess?.();
    },
  });
}

export function useDeleteEvaluationMutation({
  onSuccess,
}: {
  onSuccess?: () => void;
} = {}) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (evaluationId: string) => deleteEvaluation(evaluationId),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.evaluations.all,
      });
      void queryClient.invalidateQueries({ queryKey: queryKeys.analytics.all });
      toast.success("Evaluation deleted");
      onSuccess?.();
    },
  });
}
