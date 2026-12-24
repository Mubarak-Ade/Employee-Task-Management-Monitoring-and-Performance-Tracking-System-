import { useMemo } from "react";
import type { ApprovalRow, RecentActivityRow } from "@/features/dashboard/types";
import { pluralize } from "@/features/dashboard/helpers";
import {
  useDashboardActiveEmployeesQuery,
  useDashboardDraftReportsQuery,
  useDashboardEmployeesQuery,
  useDashboardNotificationsQuery,
  useDashboardPendingRequestsQuery,
  useDashboardReportsTotalQuery,
  useDashboardSubmittedReportsQuery,
  useDashboardTasksQuery,
} from "@/features/dashboard/queries";
import {
  PERMISSIONS,
  authorizationScopeLabel,
  canCreateTask,
  canReassignTask,
  canReviewDailyReports,
  canViewDailyReports,
  canViewRequests,
  canViewTasks,
  hasPermission,
  type PermissionHolder,
} from "@/lib/permissions";
import type { AuthUser } from "@/lib/api/types";
import {
  errorMessage,
  formatDate,
  formatRelative,
  fullName,
  initials,
  isOverdue,
  roleLabel,
  toDate,
  truncate,
} from "@/lib/utils";

export function useDashboardOverview(
  holder: PermissionHolder,
  user: AuthUser | null,
) {
  const canSeeTasks = canViewTasks(holder);
  const canSeeReports = canViewDailyReports(holder);
  const canReviewReports = canReviewDailyReports(holder);
  const canSeeNotifications = hasPermission(
    holder,
    PERMISSIONS.NOTIFICATIONS_MANAGE_OWN,
  );
  const canSeeRequests = canViewRequests(holder);
  const canDecideRequests =
    hasPermission(holder, PERMISSIONS.TASKS_REASSIGN_INTERVENE) ||
    hasPermission(holder, PERMISSIONS.TASKS_REASSIGN);
  const canSubmitReport = hasPermission(
    holder,
    PERMISSIONS.DAILY_REPORTS_SUBMIT,
  );
  const canCreate = canCreateTask(holder);
  const canManageEmployees =
    hasPermission(holder, PERMISSIONS.EMPLOYEES_MANAGE_ALL) ||
    hasPermission(holder, PERMISSIONS.EMPLOYEES_MANAGE_DEPARTMENT);
  const canSeeDirectory =
    hasPermission(holder, PERMISSIONS.EMPLOYEES_VIEW_ALL) ||
    hasPermission(holder, PERMISSIONS.EMPLOYEES_VIEW_DEPARTMENT);

  const scopeLabel = authorizationScopeLabel(holder);
  const isOrganizationScope = scopeLabel === "Organization";
  const showApprovals =
    canReviewReports || (canSeeRequests && canDecideRequests);

  const tasksQuery = useDashboardTasksQuery(canSeeTasks);
  const employeesQuery = useDashboardEmployeesQuery(canSeeDirectory);
  const activeEmployeesQuery = useDashboardActiveEmployeesQuery(canSeeDirectory);
  const reportsTotalQuery = useDashboardReportsTotalQuery(canSeeReports);
  const draftReportsQuery = useDashboardDraftReportsQuery(
    canSeeReports && !canReviewReports,
  );
  const submittedReportsQuery = useDashboardSubmittedReportsQuery(canSeeReports);
  const pendingRequestsQuery = useDashboardPendingRequestsQuery(
    showApprovals && canSeeRequests,
  );
  const notificationsQuery = useDashboardNotificationsQuery(canSeeNotifications);

  const activeTasks = tasksQuery.data?.items ?? [];
  const activeTaskTotal = tasksQuery.data?.pagination.total ?? 0;
  const employeeTotal = employeesQuery.data?.pagination.total ?? 0;
  const activeEmployeeTotal = activeEmployeesQuery.data?.pagination.total ?? 0;
  const reportTotal = reportsTotalQuery.data?.pagination.total ?? 0;
  const draftReportTotal = draftReportsQuery.data?.pagination.total ?? 0;
  const submittedReports = useMemo(
    () =>
      (submittedReportsQuery.data?.items ?? []).filter(
        (report) => report.status === "submitted",
      ),
    [submittedReportsQuery.data],
  );
  const submittedReportTotal =
    submittedReportsQuery.data?.pagination.total ?? 0;
  const pendingRequests = useMemo(
    () =>
      (pendingRequestsQuery.data?.items ?? []).filter(
        (request) =>
          request.status === "pending" &&
          canReassignTask(holder, {
            createdBy: request.assignment.task.createdBy,
          }),
      ),
    [pendingRequestsQuery.data, holder],
  );
  const notifications = notificationsQuery.data?.notifications ?? [];
  const unreadCount = notificationsQuery.data?.unreadCount ?? 0;
  const notificationTotal =
    notificationsQuery.data?.pagination.total ?? notifications.length;

  const approvals = useMemo<ApprovalRow[]>(() => {
    const rows: ApprovalRow[] = [];
    if (canReviewReports) {
      for (const report of submittedReports) {
        const submittedAt =
          report.latestVersion?.submittedAt ?? report.updatedAt;
        const employeeName = fullName(report.employee);
        rows.push({
          key: `report-${report.id}`,
          timestamp: toDate(submittedAt)?.getTime() ?? 0,
          kind: "daily_report",
          title: `Daily Report · ${formatDate(report.reportDate, "MMM d, yyyy")}`,
          subtitle: `${employeeName} · Activity Report · Submitted ${formatDate(
            submittedAt,
            "MMM d, HH:mm",
          )}`,
          avatarInitials: initials(
            report.employee.firstName,
            report.employee.lastName,
          ),
          target: { kind: "daily_report", report },
          reviewTo: `/reports/${report.id}`,
          approveLabel: `Approve daily report for ${employeeName}`,
          reviewLabel: `Review daily report for ${employeeName}`,
        });
      }
    }
    if (canSeeRequests && canDecideRequests) {
      for (const request of pendingRequests) {
        const taskTitle = request.assignment.task.title;
        rows.push({
          key: `request-${request.id}`,
          timestamp: toDate(request.createdAt)?.getTime() ?? 0,
          kind: "reassignment_request",
          title: `Reassignment Request · ${taskTitle}`,
          subtitle: `Submitted ${formatRelative(request.createdAt)} · ${truncate(request.reason, 80)}`,
          avatarInitials: null,
          target: { kind: "reassignment_request", request },
          reviewTo: "/requests?status=pending",
          approveLabel: `Approve reassignment request for ${taskTitle}`,
          reviewLabel: `Review reassignment request for ${taskTitle}`,
        });
      }
    }
    return rows.sort((a, b) => b.timestamp - a.timestamp);
  }, [
    canReviewReports,
    submittedReports,
    canSeeRequests,
    canDecideRequests,
    pendingRequests,
  ]);

  const deadlines = useMemo(() => {
    const now = Date.now();
    const horizon = now + 72 * 60 * 60 * 1000;
    return activeTasks
      .filter((task) => {
        if (task.status !== "active") return false;
        const deadline = toDate(task.currentDeadline);
        if (!deadline) return false;
        const time = deadline.getTime();
        return time < now || time <= horizon;
      })
      .sort(
        (a, b) =>
          (toDate(a.currentDeadline)?.getTime() ?? 0) -
          (toDate(b.currentDeadline)?.getTime() ?? 0),
      )
      .slice(0, 5);
  }, [activeTasks]);

  const recentActivities = useMemo<RecentActivityRow[]>(() => {
    const rows: RecentActivityRow[] = [];
    if (canSeeReports) {
      for (const report of submittedReports) {
        const submittedAt =
          report.latestVersion?.submittedAt ?? report.updatedAt;
        rows.push({
          key: `report-${report.id}`,
          to: `/reports/${report.id}`,
          timestamp: toDate(submittedAt)?.getTime() ?? 0,
          timeLabel: formatRelative(submittedAt),
          avatarInitials: initials(
            report.employee.firstName,
            report.employee.lastName,
          ),
          content: (
            <>
              <span className="font-label">
                {fullName(report.employee)}
              </span>{" "}
              submitted a daily report for{" "}
              {formatDate(report.reportDate, "MMM d")}
            </>
          ),
        });
      }
    }
    if (canSeeTasks) {
      for (const task of activeTasks) {
        rows.push({
          key: `task-${task.id}`,
          to: `/tasks/${task.id}`,
          timestamp: toDate(task.updatedAt)?.getTime() ?? 0,
          timeLabel: `Updated ${formatRelative(task.updatedAt)}`,
          avatarInitials: null,
          content: (
            <>
              <span className="font-label">{task.title}</span> updated ·
              deadline {formatDate(task.currentDeadline, "MMM d")}
            </>
          ),
        });
      }
    }
    return rows.sort((a, b) => b.timestamp - a.timestamp).slice(0, 5);
  }, [canSeeReports, submittedReports, canSeeTasks, activeTasks]);

  const roleName = user ? roleLabel(user.role) : "Workspace user";
  const hour = new Date().getHours();
  const greeting =
    hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  const todayLabel = formatDate(new Date(), "EEEE, MMMM d, yyyy");

  const tasksLoading = tasksQuery.isLoading;
  const tasksError = tasksQuery.isError;
  const overdueCount = activeTasks.filter((task) =>
    isOverdue(task.currentDeadline, task.status),
  ).length;
  const inProgressTaskCount = activeTasks.filter((task) =>
    task.assignments.some((assignment) => assignment.status === "in_progress"),
  ).length;
  const tasksIncomplete = activeTaskTotal > activeTasks.length && activeTasks.length > 0;
  const tasksHelper = tasksIncomplete
    ? `${activeTasks.length} most recent loaded · ${overdueCount} overdue`
    : `${inProgressTaskCount} in progress · ${overdueCount} overdue`;

  const employeesLoading =
    employeesQuery.isLoading || activeEmployeesQuery.isLoading;
  const employeesError = employeesQuery.isError || activeEmployeesQuery.isError;

  const reportsLoading =
    reportsTotalQuery.isLoading ||
    submittedReportsQuery.isLoading ||
    (!canReviewReports && draftReportsQuery.isLoading);
  const reportsError =
    reportsTotalQuery.isError ||
    submittedReportsQuery.isError ||
    (!canReviewReports && draftReportsQuery.isError);
  const reportsHelper = canReviewReports
    ? `${submittedReportTotal} awaiting review`
    : `${submittedReportTotal} submitted · ${draftReportTotal} draft`;

  const notificationsLoading = notificationsQuery.isLoading;
  const notificationsError = notificationsQuery.isError;

  const approvalsLoading =
    (canReviewReports && submittedReportsQuery.isLoading) ||
    (showApprovals && canSeeRequests && pendingRequestsQuery.isLoading);
  const approvalsError =
    showApprovals &&
    (!canReviewReports || submittedReportsQuery.isError) &&
    (!(canSeeRequests && canDecideRequests) || pendingRequestsQuery.isError);
  const approvalsErrorText = errorMessage(
    submittedReportsQuery.error ?? pendingRequestsQuery.error,
    "Pending approvals could not be loaded.",
  );

  const summaryLoading =
    tasksQuery.isLoading ||
    (canReviewReports
      ? submittedReportsQuery.isLoading || pendingRequestsQuery.isLoading
      : draftReportsQuery.isLoading);
  let summaryText = "Loading your latest operations summary…";
  if (!summaryLoading) {
    if (showApprovals) {
      const pendingReportCount = canReviewReports ? submittedReportTotal : 0;
      const pendingRequestCount =
        canSeeRequests && canDecideRequests ? pendingRequests.length : 0;
      summaryText = `${isOrganizationScope ? "Organization-wide" : "Department"} operations summary: ${pluralize(pendingReportCount, "activity report")} and ${pluralize(pendingRequestCount, "reassignment request")} await your review today.`;
    } else {
      summaryText = `Your personal workspace: ${pluralize(activeTaskTotal, "active task")} and ${pluralize(draftReportTotal, "draft daily report")} ready to work on.`;
    }
  }

  const reviewQueueLink = canReviewReports
    ? "/reports/pending"
    : "/requests?status=pending";
  const reviewQueueCount =
    (canReviewReports ? submittedReportTotal : 0) +
    (canSeeRequests && canDecideRequests ? pendingRequests.length : 0);

  const activitiesLoading =
    (canSeeTasks && tasksQuery.isLoading) ||
    (canSeeReports && submittedReportsQuery.isLoading);
  const activitiesError =
    (canSeeTasks || canSeeReports) &&
    (!canSeeTasks || tasksQuery.isError) &&
    (!canSeeReports || submittedReportsQuery.isError);
  const activitiesErrorText = errorMessage(
    tasksQuery.error ?? submittedReportsQuery.error,
    "Recent activities could not be loaded.",
  );

  const retryActivities = () => {
    if (canSeeTasks && tasksQuery.isError) void tasksQuery.refetch();
    if (canSeeReports && submittedReportsQuery.isError) {
      void submittedReportsQuery.refetch();
    }
  };

  const retryApprovals = () => {
    if (canReviewReports && submittedReportsQuery.isError) {
      void submittedReportsQuery.refetch();
    }
    if (
      showApprovals &&
      canSeeRequests &&
      pendingRequestsQuery.isError
    ) {
      void pendingRequestsQuery.refetch();
    }
  };

  return {
    user,
    canSeeTasks,
    canSeeReports,
    canReviewReports,
    canSeeNotifications,
    canSeeRequests,
    canDecideRequests,
    canSubmitReport,
    canCreate,
    canManageEmployees,
    canSeeDirectory,
    scopeLabel,
    isOrganizationScope,
    showApprovals,
    roleName,
    greeting,
    todayLabel,
    userName: fullName(user, "there"),
    summaryText,
    reviewQueueLink,
    reviewQueueCount,
    approvalsLoading,
    approvals,
    approvalsError,
    approvalsErrorText,
    retryApprovals,
    tasksLoading,
    tasksError,
    tasksErrorText: errorMessage(
      tasksQuery.error,
      "Task deadlines could not be loaded.",
    ),
    tasksHelper,
    tasksIncomplete,
    activeTasksLength: activeTasks.length,
    activeTaskTotal,
    deadlines,
    retryTasks: () => void tasksQuery.refetch(),
    employeeTotal,
    activeEmployeeTotal,
    employeesLoading,
    employeesError,
    reportTotal,
    reportsHelper,
    reportsLoading,
    reportsError,
    draftReportTotal,
    draftReportsLoading: draftReportsQuery.isLoading,
    draftReportsError: draftReportsQuery.isError,
    notifications,
    notificationTotal,
    notificationsHasData: Boolean(notificationsQuery.data),
    notificationsLoading,
    notificationsError,
    notificationsErrorText: errorMessage(
      notificationsQuery.error,
      "Notifications could not be loaded.",
    ),
    retryNotifications: () => void notificationsQuery.refetch(),
    unreadCount,
    recentActivities,
    activitiesLoading,
    activitiesError,
    activitiesErrorText,
    retryActivities,
  };
}
