import { Bell, CheckSquare, FilePlus2, FileText, Users } from "lucide-react";
import { KpiCard } from "@/features/dashboard/components/KpiCard";

export function DashboardKpis({
  canSeeDirectory,
  activeEmployeeTotal,
  employeeTotal,
  employeesLoading,
  employeesError,
  canSeeTasks,
  scopeLabel,
  activeTaskTotal,
  tasksHelper,
  tasksLoading,
  tasksError,
  canSeeReports,
  reportTotal,
  reportsHelper,
  reportsLoading,
  reportsError,
  canReviewReports,
  draftReportTotal,
  canSubmitReport,
  draftReportsLoading,
  draftReportsError,
  canSeeNotifications,
  unreadCount,
  notificationTotal,
  notificationsLoading,
  notificationsError,
}: {
  canSeeDirectory: boolean;
  activeEmployeeTotal: number;
  employeeTotal: number;
  employeesLoading: boolean;
  employeesError: boolean;
  canSeeTasks: boolean;
  scopeLabel: string;
  activeTaskTotal: number;
  tasksHelper: string;
  tasksLoading: boolean;
  tasksError: boolean;
  canSeeReports: boolean;
  reportTotal: number;
  reportsHelper: string;
  reportsLoading: boolean;
  reportsError: boolean;
  canReviewReports: boolean;
  draftReportTotal: number;
  canSubmitReport: boolean;
  draftReportsLoading: boolean;
  draftReportsError: boolean;
  canSeeNotifications: boolean;
  unreadCount: number;
  notificationTotal: number;
  notificationsLoading: boolean;
  notificationsError: boolean;
}) {
  return (
    <section
      aria-label="Operational statistics"
      className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"
    >
      {canSeeDirectory ? (
        <KpiCard
          label="Active Employees"
          value={activeEmployeeTotal}
          helper={`${employeeTotal} total in scope`}
          icon={<Users className="size-4" aria-hidden="true" />}
          iconClassName="text-primary"
          loading={employeesLoading}
          error={employeesError}
        />
      ) : null}
      {canSeeTasks ? (
        <KpiCard
          label={scopeLabel === "Self-service" ? "My Active Tasks" : "Active Tasks"}
          value={activeTaskTotal}
          helper={tasksHelper}
          icon={<CheckSquare className="size-4" aria-hidden="true" />}
          iconClassName="text-primary"
          loading={tasksLoading}
          error={tasksError}
        />
      ) : null}
      {canSeeReports ? (
        <KpiCard
          label="Activity Reporting"
          value={reportTotal}
          helper={reportsHelper}
          icon={<FileText className="size-4" aria-hidden="true" />}
          iconClassName="text-success"
          loading={reportsLoading}
          error={reportsError}
        />
      ) : null}
      {canSeeReports && !canReviewReports ? (
        <KpiCard
          label="Draft Reports"
          value={draftReportTotal}
          helper={canSubmitReport ? "Ready to submit" : "Draft reports"}
          icon={<FilePlus2 className="size-4" aria-hidden="true" />}
          iconClassName="text-info"
          loading={draftReportsLoading}
          error={draftReportsError}
        />
      ) : null}
      {canSeeNotifications ? (
        <KpiCard
          label="Unread Alerts"
          value={unreadCount}
          helper={`${notificationTotal} in notification centre`}
          icon={<Bell className="size-4" aria-hidden="true" />}
          iconClassName="text-warning"
          loading={notificationsLoading}
          error={notificationsError}
        />
      ) : null}
    </section>
  );
}
