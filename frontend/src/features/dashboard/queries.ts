import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import type { ApprovalTarget } from "@/features/dashboard/types";
import { listEmployees } from "@/features/employees/api";
import { listNotifications } from "@/features/notifications/api";
import { listDailyReports, reviewDailyReport } from "@/features/reports/api";
import {
  decideReassignmentRequest,
  listReassignmentRequests,
} from "@/features/requests/api";
import { listTasks } from "@/features/tasks/api";
import { queryKeys } from "@/lib/api/keys";
import { errorMessage } from "@/lib/utils";

export function useDashboardTasksQuery(enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.tasks.list({
      page: 1,
      limit: 100,
      status: "active",
      scope: "dashboard-active",
    }),
    queryFn: () => listTasks({ page: 1, limit: 100, status: "active" }),
    enabled,
  });
}

export function useDashboardEmployeesQuery(enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.employees.list({
      page: 1,
      limit: 1,
      scope: "dashboard-total",
    }),
    queryFn: () => listEmployees({ page: 1, limit: 1 }),
    enabled,
  });
}

export function useDashboardActiveEmployeesQuery(enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.employees.list({
      page: 1,
      limit: 1,
      isActive: true,
      scope: "dashboard-active-total",
    }),
    queryFn: () => listEmployees({ page: 1, limit: 1, isActive: true }),
    enabled,
  });
}

export function useDashboardReportsTotalQuery(enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.reports.list({
      page: 1,
      limit: 1,
      scope: "dashboard-total",
    }),
    queryFn: () => listDailyReports({ page: 1, limit: 1 }),
    enabled,
  });
}

export function useDashboardDraftReportsQuery(enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.reports.list({
      page: 1,
      limit: 1,
      status: "draft",
      scope: "dashboard-drafts",
    }),
    queryFn: () =>
      listDailyReports({ page: 1, limit: 1, status: "draft" }),
    enabled,
  });
}

export function useDashboardSubmittedReportsQuery(enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.reports.list({
      page: 1,
      limit: 10,
      status: "submitted",
      scope: "dashboard-submitted",
    }),
    queryFn: () =>
      listDailyReports({ page: 1, limit: 10, status: "submitted" }),
    enabled,
  });
}

export function useDashboardPendingRequestsQuery(enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.requests.list({
      page: 1,
      limit: 100,
      status: "pending",
      scope: "dashboard-pending",
    }),
    queryFn: () =>
      listReassignmentRequests({ page: 1, limit: 100, status: "pending" }),
    enabled,
  });
}

export function useDashboardNotificationsQuery(enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.notifications.list({
      page: 1,
      limit: 50,
      status: "all",
      scope: "dashboard-summary",
    }),
    queryFn: () => listNotifications({ page: 1, limit: 50, status: "all" }),
    enabled,
  });
}

export function useDashboardApprovalMutation(options?: {
  onSuccess?: () => void;
}) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (target: ApprovalTarget) => {
      if (target.kind === "daily_report") {
        await reviewDailyReport(target.report.id, { decision: "approved" });
      } else {
        await decideReassignmentRequest(target.request.id, {
          status: "approved",
        });
      }
    },
    onSuccess: (_, target) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.tasks.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.reports.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.requests.all });
      options?.onSuccess?.();
      toast.success(
        target.kind === "daily_report"
          ? "Daily report approved"
          : "Reassignment request approved — reassign the employee from the task to complete it.",
      );
    },
    onError: (error) => {
      toast.error(
        errorMessage(error, "Unable to approve this item. Please try again."),
      );
    },
  });
}
