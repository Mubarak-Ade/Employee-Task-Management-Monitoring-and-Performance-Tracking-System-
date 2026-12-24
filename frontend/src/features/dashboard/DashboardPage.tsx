import { useMemo, useState } from "react";
import { PageContainer } from "@/components/shared/page";
import { ApprovalConfirmDialog } from "@/features/dashboard/components/ApprovalConfirmDialog";
import { DashboardGreeting } from "@/features/dashboard/components/DashboardGreeting";
import { DashboardKpis } from "@/features/dashboard/components/DashboardKpis";
import { NotificationSummaryCard } from "@/features/dashboard/components/NotificationSummaryCard";
import { PendingApprovalsCard } from "@/features/dashboard/components/PendingApprovalsCard";
import { RecentActivitiesCard } from "@/features/dashboard/components/RecentActivitiesCard";
import { UpcomingDeadlinesCard } from "@/features/dashboard/components/UpcomingDeadlinesCard";
import { useDashboardApprovalMutation } from "@/features/dashboard/queries";
import type { ApprovalTarget } from "@/features/dashboard/types";
import { useDashboardOverview } from "@/features/dashboard/useDashboardOverview";
import { usePageTitle } from "@/hooks";
import type { PermissionHolder } from "@/lib/permissions";
import { useAuthStore } from "@/stores/auth-store";

export function DashboardPage() {
  usePageTitle("Dashboard");
  const user = useAuthStore((state) => state.user);
  const permissions = useAuthStore((state) => state.permissions);
  const holder: PermissionHolder = useMemo(
    () => ({
      id: user?.id ?? "",
      role: user?.role ?? "",
      departmentId: user?.departmentId ?? null,
      permissions,
    }),
    [user, permissions],
  );

  const [approvalTarget, setApprovalTarget] = useState<ApprovalTarget | null>(
    null,
  );

  const overview = useDashboardOverview(holder, user);
  const approvalMutation = useDashboardApprovalMutation({
    onSuccess: () => setApprovalTarget(null),
  });

  return (
    <PageContainer>
      <DashboardGreeting
        todayLabel={overview.todayLabel}
        roleName={overview.roleName}
        scopeLabel={overview.scopeLabel}
        greeting={overview.greeting}
        userName={overview.userName}
        summaryText={overview.summaryText}
        canCreate={overview.canCreate}
        canSubmitReport={overview.canSubmitReport}
        showApprovals={overview.showApprovals}
        reviewQueueLink={overview.reviewQueueLink}
        approvalsLoading={overview.approvalsLoading}
        reviewQueueCount={overview.reviewQueueCount}
        canManageEmployees={overview.canManageEmployees}
      />

      <DashboardKpis
        canSeeDirectory={overview.canSeeDirectory}
        activeEmployeeTotal={overview.activeEmployeeTotal}
        employeeTotal={overview.employeeTotal}
        employeesLoading={overview.employeesLoading}
        employeesError={overview.employeesError}
        canSeeTasks={overview.canSeeTasks}
        scopeLabel={overview.scopeLabel}
        activeTaskTotal={overview.activeTaskTotal}
        tasksHelper={overview.tasksHelper}
        tasksLoading={overview.tasksLoading}
        tasksError={overview.tasksError}
        canSeeReports={overview.canSeeReports}
        reportTotal={overview.reportTotal}
        reportsHelper={overview.reportsHelper}
        reportsLoading={overview.reportsLoading}
        reportsError={overview.reportsError}
        canReviewReports={overview.canReviewReports}
        draftReportTotal={overview.draftReportTotal}
        canSubmitReport={overview.canSubmitReport}
        draftReportsLoading={overview.draftReportsLoading}
        draftReportsError={overview.draftReportsError}
        canSeeNotifications={overview.canSeeNotifications}
        unreadCount={overview.unreadCount}
        notificationTotal={overview.notificationTotal}
        notificationsLoading={overview.notificationsLoading}
        notificationsError={overview.notificationsError}
      />

      <section className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        <div className="flex min-w-0 flex-col gap-6 lg:col-span-7">
          {overview.showApprovals ? (
            <PendingApprovalsCard
              approvals={overview.approvals}
              isLoading={overview.approvalsLoading}
              isError={Boolean(overview.approvalsError)}
              errorText={overview.approvalsErrorText}
              onRetry={overview.retryApprovals}
              canReviewReports={overview.canReviewReports}
              canSeeRequests={overview.canSeeRequests}
              canDecideRequests={overview.canDecideRequests}
              onApprove={setApprovalTarget}
            />
          ) : null}

          {overview.canSeeTasks ? (
            <UpcomingDeadlinesCard
              deadlines={overview.deadlines}
              isLoading={overview.tasksLoading}
              isError={overview.tasksError}
              errorText={overview.tasksErrorText}
              onRetry={overview.retryTasks}
              tasksIncomplete={overview.tasksIncomplete}
              activeTasksLength={overview.activeTasksLength}
            />
          ) : null}
        </div>

        <div className="flex min-w-0 flex-col gap-6 lg:col-span-5">
          {overview.canSeeNotifications ? (
            <NotificationSummaryCard
              notifications={overview.notifications}
              notificationTotal={overview.notificationTotal}
              hasData={overview.notificationsHasData}
              isLoading={overview.notificationsLoading}
              isError={overview.notificationsError}
              errorText={overview.notificationsErrorText}
              onRetry={overview.retryNotifications}
            />
          ) : null}

          {overview.canSeeTasks || overview.canSeeReports ? (
            <RecentActivitiesCard
              recentActivities={overview.recentActivities}
              isLoading={overview.activitiesLoading}
              isError={overview.activitiesError}
              errorText={overview.activitiesErrorText}
              onRetry={overview.retryActivities}
            />
          ) : null}
        </div>
      </section>

      <ApprovalConfirmDialog
        approvalTarget={approvalTarget}
        isPending={approvalMutation.isPending}
        onOpenChange={(open) => {
          if (!approvalMutation.isPending) {
            if (!open) setApprovalTarget(null);
          }
        }}
        onConfirm={() => {
          if (approvalTarget) approvalMutation.mutate(approvalTarget);
        }}
      />
    </PageContainer>
  );
}
