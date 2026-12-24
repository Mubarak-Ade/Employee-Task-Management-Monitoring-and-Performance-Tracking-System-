import { useMemo } from "react";
import {
  useMutation,
  useQueries,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { toast } from "sonner";
import { fetchDepartmentById } from "@/features/departments/api";
import { listEmployees } from "@/features/employees/api";
import {
  createDailyReport,
  getDailyReport,
  listDailyReports,
  reviewDailyReport,
  submitDailyReport,
  updateDailyReport,
  type ListDailyReportsParams,
} from "@/features/reports/api";
import { listTasks } from "@/features/tasks/api";
import { queryKeys } from "@/lib/api/keys";
import type {
  DailyReportDetail,
  DailyReportStatus,
  ReviewDecision,
} from "@/lib/api/types";
import { errorMessage } from "@/lib/utils";
import type { AssignmentLabel, AssignmentOption } from "./helpers";
import type { SaveDailyReportVariables } from "./form-schema";

const PENDING_QUEUE_LIMIT = 10;
const PENDING_HISTORY_LIMIT = 5;
const PENDING_HISTORY_STATUSES: readonly DailyReportStatus[] = [
  "approved",
  "changes_requested",
  "rejected",
];

const MY_REPORT_STATUSES: readonly DailyReportStatus[] = [
  "draft",
  "submitted",
  "approved",
  "changes_requested",
  "rejected",
];

export const MY_REPORT_COUNT_STATUSES: readonly (DailyReportStatus | undefined)[] = [
  undefined,
  ...MY_REPORT_STATUSES,
];

function reviewSuccessMessage(decision: ReviewDecision): string {
  return decision === "approved"
    ? "Daily report approved"
    : decision === "rejected"
      ? "Daily report rejected"
      : "Changes requested on daily report";
}

/**
 * Loads the task list visible to the current user to resolve assignment ids
 * referenced by daily report entries. This is a bounded lookup (first 100
 * visible tasks) and falls back gracefully when an assignment is not found.
 */
export function useVisibleAssignments(enabled = true) {
  const query = useQuery({
    queryKey: queryKeys.tasks.list({ scope: "daily-report-options", page: 1, limit: 100 }),
    queryFn: () => listTasks({ page: 1, limit: 100 }),
    enabled,
    staleTime: 60_000,
  });

  const options = useMemo<AssignmentOption[]>(() => {
    const list: AssignmentOption[] = [];
    for (const task of query.data?.items ?? []) {
      for (const assignment of task.assignments) {
        list.push({
          assignmentId: assignment.id,
          taskId: task.id,
          taskTitle: task.title,
          taskStatus: task.status,
          assignmentStatus: assignment.status,
          employeeId: assignment.employeeId,
          responsibilityTitle: assignment.responsibilityTitle,
        });
      }
    }
    return list;
  }, [query.data]);

  const labelByAssignmentId = useMemo(() => {
    const map = new Map<string, AssignmentLabel>();
    for (const option of options) {
      map.set(option.assignmentId, {
        taskTitle: option.taskTitle,
        responsibilityTitle: option.responsibilityTitle,
      });
    }
    return map;
  }, [options]);

  return { query, options, labelByAssignmentId };
}

export function useReportsOverviewQueries(options: {
  canView: boolean;
  canSubmit: boolean;
  canReview: boolean;
}) {
  const { canView, canSubmit, canReview } = options;

  const countQueries = useQueries({
    queries: [
      {
        queryKey: queryKeys.reports.list({ scope: "overview-total" }),
        queryFn: () => listDailyReports({ page: 1, limit: 1 }),
        enabled: canView,
      },
      {
        queryKey: queryKeys.reports.list({ scope: "overview-drafts" }),
        queryFn: () => listDailyReports({ page: 1, limit: 1, status: "draft" }),
        enabled: canSubmit,
      },
      {
        queryKey: queryKeys.reports.list({ scope: "overview-pending" }),
        queryFn: () => listDailyReports({ page: 1, limit: 1, status: "submitted" }),
        enabled: canReview,
      },
    ],
  });

  const previewQuery = useQuery({
    queryKey: queryKeys.reports.list({
      scope: "overview-preview",
      status: canReview ? "submitted" : "draft",
    }),
    queryFn: () =>
      listDailyReports({
        page: 1,
        limit: 5,
        ...(canReview ? { status: "submitted" as const } : { status: "draft" as const }),
      }),
    enabled: canReview || canSubmit,
  });

  return { countQueries, previewQuery };
}

export function useAllActivityReportsQuery(
  params: ListDailyReportsParams,
  enabled: boolean,
) {
  return useQuery({
    queryKey: queryKeys.reports.list({
      ...params,
      scope: "all-activity-reports",
    }),
    queryFn: () => listDailyReports(params),
    enabled,
  });
}

export function useReportEmployeeFilterQuery(enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.employees.list({
      role: "staff",
      page: 1,
      limit: 100,
      scope: "report-employee-filter",
    }),
    queryFn: () => listEmployees({ page: 1, limit: 100, role: "staff" }),
    enabled,
    staleTime: 60_000,
  });
}

export function useMyReportsQuery(
  params: ListDailyReportsParams,
  enabled: boolean,
) {
  return useQuery({
    queryKey: queryKeys.reports.list({ ...params, scope: "my-reports" }),
    queryFn: () => listDailyReports(params),
    enabled,
  });
}

export function useMyReportCountQueries(enabled: boolean) {
  return useQueries({
    queries: MY_REPORT_COUNT_STATUSES.map((status, index) => {
      const countParams = {
        page: 1,
        limit: 1,
        ...(status ? { status } : {}),
      };
      return {
        queryKey: queryKeys.reports.list({
          ...countParams,
          scope: `my-reports-count-${status ?? "all"}-${index}`,
        }),
        queryFn: () => listDailyReports(countParams),
        enabled,
      };
    }),
  });
}

export function usePendingReviewQueueQuery(page: number, enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.reports.list({
      scope: "pending-queue",
      page,
      limit: PENDING_QUEUE_LIMIT,
      status: "submitted",
    }),
    queryFn: () =>
      listDailyReports({
        page,
        limit: PENDING_QUEUE_LIMIT,
        status: "submitted",
      }),
    enabled,
  });
}

export function usePendingReviewHistoryQueries(enabled: boolean) {
  return useQueries({
    queries: PENDING_HISTORY_STATUSES.map((status) => ({
      queryKey: queryKeys.reports.list({
        scope: `pending-history-${status}`,
        page: 1,
        limit: PENDING_HISTORY_LIMIT,
        status,
      }),
      queryFn: () =>
        listDailyReports({ page: 1, limit: PENDING_HISTORY_LIMIT, status }),
      enabled,
    })),
  });
}

export function useDailyReportDetailQuery(id: string, enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.reports.detail(id),
    queryFn: () => getDailyReport(id),
    enabled,
  });
}

export function useEmployeeDepartmentQuery(
  departmentId: string | null,
  enabled: boolean,
) {
  return useQuery({
    queryKey: queryKeys.departments.detail(departmentId ?? "none"),
    queryFn: () => fetchDepartmentById(departmentId ?? ""),
    enabled: departmentId !== null && enabled,
    staleTime: 60_000,
  });
}

export function useSubmitDailyReportMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (reportId: string) => submitDailyReport(reportId),
    onSuccess: (detail) => {
      queryClient.setQueryData(queryKeys.reports.detail(detail.id), detail);
      void queryClient.invalidateQueries({ queryKey: queryKeys.reports.all });
      toast.success("Daily report submitted for review");
    },
    onError: (error) => {
      toast.error(errorMessage(error, "Unable to submit this daily report."));
    },
  });
}

export function useCreateDraftRevisionMutation(options?: {
  onSuccess?: (detail: DailyReportDetail) => void;
}) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (reportDate: string) => createDailyReport({ reportDate }),
    onSuccess: (detail) => {
      queryClient.setQueryData(queryKeys.reports.detail(detail.id), detail);
      void queryClient.invalidateQueries({ queryKey: queryKeys.reports.all });
      options?.onSuccess?.(detail);
      toast.success("Draft revision created");
    },
    onError: (error) => {
      toast.error(errorMessage(error, "Unable to create a draft revision."));
    },
  });
}

export interface DailyReportReviewVariables {
  reportId: string;
  decision: ReviewDecision;
  feedback?: string;
}

export function useDailyReportReviewMutation(options?: {
  onSuccess?: (
    detail: DailyReportDetail,
    variables: DailyReportReviewVariables,
  ) => void;
}) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ reportId, decision, feedback }: DailyReportReviewVariables) =>
      reviewDailyReport(reportId, {
        decision,
        ...(feedback !== undefined ? { feedback } : {}),
      }),
    onSuccess: (detail, variables) => {
      queryClient.setQueryData(queryKeys.reports.detail(detail.id), detail);
      void queryClient.invalidateQueries({ queryKey: queryKeys.reports.all });
      options?.onSuccess?.(detail, variables);
      toast.success(reviewSuccessMessage(variables.decision));
    },
    onError: (error) => {
      toast.error(errorMessage(error, "Unable to record the review decision."));
    },
  });
}

export interface PendingReviewDecisionVariables {
  reportId: string;
  decision: ReviewDecision;
  note?: string;
}

export function usePendingReviewDecisionMutation(options?: {
  onSuccess?: (
    detail: DailyReportDetail,
    variables: PendingReviewDecisionVariables,
  ) => void;
}) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ reportId, decision, note }: PendingReviewDecisionVariables) =>
      reviewDailyReport(reportId, {
        decision,
        ...(note ? { feedback: note } : {}),
      }),
    onSuccess: async (detail, variables) => {
      toast.success(reviewSuccessMessage(variables.decision));
      options?.onSuccess?.(detail, variables);
      await queryClient.invalidateQueries({ queryKey: queryKeys.reports.all });
    },
    onError: (error) => {
      toast.error(errorMessage(error, "Unable to record the review decision."));
    },
  });
}

export function useSaveDailyReportMutation(
  mode: "create" | "edit",
  reportId: string,
  options?: {
    onSuccess?: (
      detail: DailyReportDetail,
      variables: SaveDailyReportVariables,
    ) => void;
  },
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      values,
      submit,
      attachmentIds,
    }: SaveDailyReportVariables) => {
      const content = {
        accomplishments: values.accomplishments.trim(),
        challenges: values.challenges.trim() || null,
        outstandingActivities: values.outstandingActivities.trim() || null,
        remarks: values.remarks.trim() || null,
        entries: values.entries.map((entry) => ({
          assignmentId: entry.assignmentId,
          activitySummary: entry.activitySummary.trim(),
        })),
        attachmentIds,
      };
      let detail: DailyReportDetail;
      if (mode === "edit") {
        detail = await updateDailyReport(reportId, content);
      } else {
        detail = await createDailyReport({
          reportDate: values.reportDate,
          ...content,
        });
      }
      if (submit) {
        detail = await submitDailyReport(detail.id);
      }
      return detail;
    },
    onSuccess: (detail, variables) => {
      queryClient.setQueryData(queryKeys.reports.detail(detail.id), detail);
      void queryClient.invalidateQueries({ queryKey: queryKeys.reports.all });
      toast.success(
        variables.submit ? "Daily report submitted for review" : "Draft saved",
      );
      options?.onSuccess?.(detail, variables);
    },
  });
}
