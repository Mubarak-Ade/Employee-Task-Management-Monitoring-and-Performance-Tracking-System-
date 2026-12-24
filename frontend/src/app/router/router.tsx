import { lazy, Suspense, type ReactNode } from "react";
import { createBrowserRouter } from "react-router";
import { AppShell } from "@/app/layouts/AppShell";
import { GuestOnly, RequireAuth, RequirePermission } from "@/app/router/guards";
import { PERMISSIONS } from "@/lib/permissions";

const LoginPage = lazy(() =>
  import("@/features/auth/LoginPage").then((module) => ({ default: module.LoginPage })),
);
const ForgotPasswordPage = lazy(() =>
  import("@/features/auth/ForgotPasswordPage").then((module) => ({
    default: module.ForgotPasswordPage,
  })),
);
const ResetPasswordPage = lazy(() =>
  import("@/features/auth/ResetPasswordPage").then((module) => ({
    default: module.ResetPasswordPage,
  })),
);
const ActivationPage = lazy(() =>
  import("@/features/auth/ActivationPage").then((module) => ({
    default: module.ActivationPage,
  })),
);
const SessionExpiredPage = lazy(() =>
  import("@/features/auth/AuthInfoPages").then((module) => ({
    default: module.SessionExpiredPage,
  })),
);
const ForbiddenPage = lazy(() =>
  import("@/features/errors/ErrorPages").then((module) => ({
    default: module.ForbiddenPage,
  })),
);
const NotFoundPage = lazy(() =>
  import("@/features/errors/ErrorPages").then((module) => ({
    default: module.NotFoundPage,
  })),
);
const ServerErrorPage = lazy(() =>
  import("@/features/errors/ErrorPages").then((module) => ({
    default: module.ServerErrorPage,
  })),
);
const MaintenancePage = lazy(() =>
  import("@/features/errors/ErrorPages").then((module) => ({
    default: module.MaintenancePage,
  })),
);

const DashboardPage = lazy(() =>
  import("@/features/dashboard/DashboardPage").then((module) => ({
    default: module.DashboardPage,
  })),
);
const SearchPage = lazy(() =>
  import("@/features/search/SearchPage").then((module) => ({
    default: module.SearchPage,
  })),
);
const AccountSettingsPage = lazy(() =>
  import("@/features/settings/AccountSettingsPage").then((module) => ({
    default: module.AccountSettingsPage,
  })),
);
const TasksPage = lazy(() =>
  import("@/features/tasks/TasksPage").then((module) => ({ default: module.TasksPage })),
);
const TaskOverviewPage = lazy(() =>
  import("@/features/tasks/TasksPage").then((module) => ({
    default: module.TaskOverviewPage,
  })),
);
const MyTasksPage = lazy(() =>
  import("@/features/tasks/MyTasksPage").then((module) => ({ default: module.MyTasksPage })),
);
const CreateTaskPage = lazy(() =>
  import("@/features/tasks/CreateTaskPage").then((module) => ({
    default: module.CreateTaskPage,
  })),
);
const TaskDetailPage = lazy(() =>
  import("@/features/tasks/TaskDetailPage").then((module) => ({
    default: module.TaskDetailPage,
  })),
);
const ReportsOverviewPage = lazy(() =>
  import("@/features/reports/ReportsOverviewPage").then((module) => ({
    default: module.ReportsOverviewPage,
  })),
);
const AllActivityReportsPage = lazy(() =>
  import("@/features/reports/AllActivityReportsPage").then((module) => ({
    default: module.AllActivityReportsPage,
  })),
);
const MyReportsPage = lazy(() =>
  import("@/features/reports/MyReportsPage").then((module) => ({
    default: module.MyReportsPage,
  })),
);
const PendingReportReviewsPage = lazy(() =>
  import("@/features/reports/PendingReportReviewsPage").then((module) => ({
    default: module.PendingReportReviewsPage,
  })),
);
const DailyReportFormPage = lazy(() =>
  import("@/features/reports/DailyReportFormPage").then((module) => ({
    default: module.DailyReportFormPage,
  })),
);
const DailyReportDetailPage = lazy(() =>
  import("@/features/reports/DailyReportDetailPage").then((module) => ({
    default: module.DailyReportDetailPage,
  })),
);
const EmployeesPage = lazy(() =>
  import("@/features/employees/EmployeesPage").then((module) => ({
    default: module.EmployeesPage,
  })),
);
const EmployeeDetailPage = lazy(() =>
  import("@/features/employees/EmployeeDetailPage").then((module) => ({
    default: module.EmployeeDetailPage,
  })),
);
const EmployeeFormPage = lazy(() =>
  import("@/features/employees/EmployeeFormPage").then((module) => ({
    default: module.EmployeeFormPage,
  })),
);
const MyProfilePage = lazy(() =>
  import("@/features/employees/MyProfilePage").then((module) => ({
    default: module.MyProfilePage,
  })),
);
const DepartmentsPage = lazy(() =>
  import("@/features/departments/DepartmentsPage").then((module) => ({
    default: module.DepartmentsPage,
  })),
);
const DepartmentDetailPage = lazy(() =>
  import("@/features/departments/DepartmentDetailPage").then((module) => ({
    default: module.DepartmentDetailPage,
  })),
);
const DepartmentFormPage = lazy(() =>
  import("@/features/departments/DepartmentFormPage").then((module) => ({
    default: module.DepartmentFormPage,
  })),
);
const RequestsPage = lazy(() =>
  import("@/features/requests/RequestsPage").then((module) => ({
    default: module.RequestsPage,
  })),
);
const NotificationsPage = lazy(() =>
  import("@/features/notifications/NotificationsPage").then((module) => ({
    default: module.NotificationsPage,
  })),
);
const NotificationDetailPage = lazy(() =>
  import("@/features/notifications/NotificationDetailPage").then((module) => ({
    default: module.NotificationDetailPage,
  })),
);
const AnalyticsOverviewPage = lazy(() =>
  import("@/features/analytics/AnalyticsOverviewPage").then((module) => ({
    default: module.AnalyticsOverviewPage,
  })),
);
const TaskAnalyticsPage = lazy(() =>
  import("@/features/analytics/TaskAnalyticsPage").then((module) => ({
    default: module.TaskAnalyticsPage,
  })),
);
const AnalyticsEmployeesIndexPage = lazy(() =>
  import("@/features/analytics/AnalyticsEmployeesIndexPage").then((module) => ({
    default: module.AnalyticsEmployeesIndexPage,
  })),
);
const AnalyticsDepartmentsIndexPage = lazy(() =>
  import("@/features/analytics/AnalyticsDepartmentsIndexPage").then((module) => ({
    default: module.AnalyticsDepartmentsIndexPage,
  })),
);
const EmployeeAnalyticsPage = lazy(() =>
  import("@/features/analytics/EmployeeAnalyticsPage").then((module) => ({
    default: module.EmployeeAnalyticsPage,
  })),
);
const DepartmentAnalyticsPage = lazy(() =>
  import("@/features/analytics/DepartmentAnalyticsPage").then((module) => ({
    default: module.DepartmentAnalyticsPage,
  })),
);

function RouteFallback({ label = "Loading page…" }: { label?: string }) {
  return (
    <div
      className="flex min-h-[40vh] flex-1 flex-col items-center justify-center gap-3 p-8"
      role="status"
      aria-live="polite"
    >
      <span className="size-8 animate-spin rounded-full border-2 border-border border-t-primary" aria-hidden="true" />
      <span className="font-body text-body-sm text-muted-foreground">{label}</span>
    </div>
  );
}

function PublicSuspense({ children }: { children: ReactNode }) {
  return <Suspense fallback={<RouteFallback />}>{children}</Suspense>;
}

const canViewEmployeeDirectory = [
  PERMISSIONS.EMPLOYEES_VIEW_ALL,
  PERMISSIONS.EMPLOYEES_VIEW_DEPARTMENT,
];
const canManageEmployees = [
  PERMISSIONS.EMPLOYEES_MANAGE_ALL,
  PERMISSIONS.EMPLOYEES_MANAGE_DEPARTMENT,
];
const canViewDepartments = [
  PERMISSIONS.DEPARTMENTS_VIEW_ALL,
  PERMISSIONS.DEPARTMENTS_VIEW_DEPARTMENT,
];
const canListDailyReports = [
  PERMISSIONS.DAILY_REPORTS_VIEW,
  PERMISSIONS.DAILY_REPORTS_SUBMIT,
  PERMISSIONS.DAILY_REPORTS_REVIEW_DEPARTMENT,
  PERMISSIONS.DAILY_REPORTS_OVERSIGHT,
];
const canReviewDailyReports = [
  PERMISSIONS.DAILY_REPORTS_REVIEW_DEPARTMENT,
  PERMISSIONS.DAILY_REPORTS_OVERSIGHT,
];
const canViewRequests = [
  PERMISSIONS.TASKS_REASSIGN,
  PERMISSIONS.TASKS_REASSIGN_INTERVENE,
  PERMISSIONS.TASKS_REQUEST_REASSIGNMENT,
];
const canViewAnalytics = [
  PERMISSIONS.PERFORMANCE_VIEW_ALL,
  PERMISSIONS.PERFORMANCE_VIEW_TEAM,
  PERMISSIONS.PERFORMANCE_VIEW_SELF,
];

export const router = createBrowserRouter([
  {
    path: "/login",
    element: (
      <PublicSuspense>
        <GuestOnly>
          <LoginPage />
        </GuestOnly>
      </PublicSuspense>
    ),
  },
  {
    path: "/forgot-password",
    element: (
      <PublicSuspense>
        <ForgotPasswordPage />
      </PublicSuspense>
    ),
  },
  {
    path: "/reset-password",
    element: (
      <PublicSuspense>
        <ResetPasswordPage />
      </PublicSuspense>
    ),
  },
  {
    path: "/activation",
    element: (
      <PublicSuspense>
        <ActivationPage />
      </PublicSuspense>
    ),
  },
  {
    path: "/session-expired",
    element: (
      <PublicSuspense>
        <SessionExpiredPage />
      </PublicSuspense>
    ),
  },
  {
    path: "/403",
    element: (
      <PublicSuspense>
        <ForbiddenPage />
      </PublicSuspense>
    ),
  },
  {
    path: "/500",
    element: (
      <PublicSuspense>
        <ServerErrorPage />
      </PublicSuspense>
    ),
  },
  {
    path: "/maintenance",
    element: (
      <PublicSuspense>
        <MaintenancePage />
      </PublicSuspense>
    ),
  },
  {
    element: <RequireAuth />,
    children: [
      {
        element: <AppShell />,
        children: [
          { index: true, element: <DashboardPage /> },
          { path: "tasks", element: <TasksPage /> },
          { path: "tasks/overview", element: <TaskOverviewPage /> },
          {
            path: "tasks/my",
            element: (
              <RequirePermission
                anyOf={[
                  PERMISSIONS.TASKS_VIEW_ASSIGNED,
                  PERMISSIONS.ASSIGNMENTS_EXECUTE,
                ]}
              >
                <MyTasksPage />
              </RequirePermission>
            ),
          },
          {
            path: "tasks/new",
            element: (
              <RequirePermission
                allOf={[PERMISSIONS.TASKS_CREATE, PERMISSIONS.TASKS_ASSIGN]}
              >
                <CreateTaskPage />
              </RequirePermission>
            ),
          },
          { path: "tasks/:id", element: <TaskDetailPage /> },

          { path: "reports", element: <ReportsOverviewPage /> },
          {
            path: "reports/all",
            element: (
              <RequirePermission anyOf={canListDailyReports}>
                <AllActivityReportsPage />
              </RequirePermission>
            ),
          },
          {
            path: "reports/pending",
            element: (
              <RequirePermission anyOf={canReviewDailyReports}>
                <PendingReportReviewsPage />
              </RequirePermission>
            ),
          },
          {
            path: "reports/my",
            element: (
              <RequirePermission anyOf={[PERMISSIONS.DAILY_REPORTS_SUBMIT]}>
                <MyReportsPage />
              </RequirePermission>
            ),
          },
          {
            path: "reports/new",
            element: (
              <RequirePermission anyOf={[PERMISSIONS.DAILY_REPORTS_SUBMIT]}>
                <DailyReportFormPage mode="create" />
              </RequirePermission>
            ),
          },
          { path: "reports/:id", element: <DailyReportDetailPage /> },
          {
            path: "reports/:id/edit",
            element: (
              <RequirePermission anyOf={[PERMISSIONS.DAILY_REPORTS_SUBMIT]}>
                <DailyReportFormPage mode="edit" />
              </RequirePermission>
            ),
          },

          {
            path: "analytics",
            element: (
              <RequirePermission anyOf={canViewAnalytics}>
                <AnalyticsOverviewPage />
              </RequirePermission>
            ),
          },
          {
            path: "analytics/tasks",
            element: (
              <RequirePermission anyOf={canViewAnalytics}>
                <TaskAnalyticsPage />
              </RequirePermission>
            ),
          },
          {
            path: "analytics/employees",
            element: (
              <RequirePermission anyOf={canViewAnalytics}>
                <AnalyticsEmployeesIndexPage />
              </RequirePermission>
            ),
          },
          {
            path: "analytics/departments",
            element: (
              <RequirePermission anyOf={canViewAnalytics}>
                <AnalyticsDepartmentsIndexPage />
              </RequirePermission>
            ),
          },
          {
            path: "analytics/employees/:id",
            element: (
              <RequirePermission anyOf={canViewAnalytics}>
                <EmployeeAnalyticsPage />
              </RequirePermission>
            ),
          },
          {
            path: "analytics/departments/:id",
            element: (
              <RequirePermission anyOf={canViewAnalytics}>
                <DepartmentAnalyticsPage />
              </RequirePermission>
            ),
          },

          {
            path: "employees",
            element: (
              <RequirePermission anyOf={canViewEmployeeDirectory}>
                <EmployeesPage />
              </RequirePermission>
            ),
          },
          {
            path: "employees/new",
            element: (
              <RequirePermission anyOf={canManageEmployees}>
                <EmployeeFormPage mode="create" />
              </RequirePermission>
            ),
          },
          {
            path: "employees/:id",
            element: (
              <RequirePermission
                anyOf={[
                  ...canViewEmployeeDirectory,
                  PERMISSIONS.EMPLOYEES_VIEW_SELF,
                ]}
              >
                <EmployeeDetailPage />
              </RequirePermission>
            ),
          },
          {
            path: "employees/:id/edit",
            element: (
              <RequirePermission anyOf={canManageEmployees}>
                <EmployeeFormPage mode="edit" />
              </RequirePermission>
            ),
          },
          { path: "profile", element: <MyProfilePage /> },

          {
            path: "departments",
            element: (
              <RequirePermission anyOf={canViewDepartments}>
                <DepartmentsPage />
              </RequirePermission>
            ),
          },
          {
            path: "departments/new",
            element: (
              <RequirePermission anyOf={[PERMISSIONS.DEPARTMENTS_MANAGE]}>
                <DepartmentFormPage mode="create" />
              </RequirePermission>
            ),
          },
          {
            path: "departments/:id",
            element: (
              <RequirePermission anyOf={canViewDepartments}>
                <DepartmentDetailPage />
              </RequirePermission>
            ),
          },
          {
            path: "departments/:id/edit",
            element: (
              <RequirePermission anyOf={[PERMISSIONS.DEPARTMENTS_MANAGE]}>
                <DepartmentFormPage mode="edit" />
              </RequirePermission>
            ),
          },

          {
            path: "requests",
            element: (
              <RequirePermission anyOf={canViewRequests}>
                <RequestsPage />
              </RequirePermission>
            ),
          },

          {
            path: "notifications",
            element: (
              <RequirePermission anyOf={[PERMISSIONS.NOTIFICATIONS_MANAGE_OWN]}>
                <NotificationsPage />
              </RequirePermission>
            ),
          },
          {
            path: "notifications/:id",
            element: (
              <RequirePermission anyOf={[PERMISSIONS.NOTIFICATIONS_MANAGE_OWN]}>
                <NotificationDetailPage />
              </RequirePermission>
            ),
          },

          { path: "search", element: <SearchPage /> },
          { path: "settings/account", element: <AccountSettingsPage /> },
        ],
      },
    ],
  },
  {
    path: "*",
    element: (
      <PublicSuspense>
        <NotFoundPage />
      </PublicSuspense>
    ),
  },
]);
