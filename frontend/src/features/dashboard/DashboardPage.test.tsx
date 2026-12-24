import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes } from "react-router";
import { toast } from "sonner";
import { listEmployees } from "@/features/employees/api";
import { listNotifications } from "@/features/notifications/api";
import { listDailyReports, reviewDailyReport } from "@/features/reports/api";
import {
  decideReassignmentRequest,
  listReassignmentRequests,
} from "@/features/requests/api";
import { listTasks } from "@/features/tasks/api";
import { DashboardPage } from "@/features/dashboard/DashboardPage";
import type {
  DailyReportDetail,
  DailyReportListItem,
  NotificationListResult,
  PaginatedResult,
  ReassignmentRequestView,
  TaskRecord,
} from "@/lib/api/types";
import { PERMISSIONS } from "@/lib/permissions";
import { useAuthStore } from "@/stores/auth-store";

vi.mock("@/features/tasks/api", () => ({
  listTasks: vi.fn(),
}));

vi.mock("@/features/employees/api", () => ({
  listEmployees: vi.fn(),
}));

vi.mock("@/features/reports/api", () => ({
  listDailyReports: vi.fn(),
  reviewDailyReport: vi.fn(),
}));

vi.mock("@/features/requests/api", () => ({
  listReassignmentRequests: vi.fn(),
  decideReassignmentRequest: vi.fn(),
}));

vi.mock("@/features/notifications/api", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/features/notifications/api")>();
  return {
    ...actual,
    listNotifications: vi.fn(),
  };
});

vi.mock("sonner", () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

const mockedListTasks = vi.mocked(listTasks);
const mockedListEmployees = vi.mocked(listEmployees);
const mockedListReports = vi.mocked(listDailyReports);
const mockedReviewReport = vi.mocked(reviewDailyReport);
const mockedListRequests = vi.mocked(listReassignmentRequests);
const mockedDecideRequest = vi.mocked(decideReassignmentRequest);
const mockedListNotifications = vi.mocked(listNotifications);

const originalAuthState = useAuthStore.getState();
const NOW = Date.now();

function paginated<T>(
  items: T[],
  total = items.length,
  limit = 20,
): PaginatedResult<T> {
  return {
    items,
    pagination: {
      page: 1,
      limit,
      total,
      totalPages: total === 0 ? 0 : Math.ceil(total / limit),
    },
  };
}

function makeTask(
  id: string,
  title: string,
  deadlineOffsetHours: number,
  updatedOffsetMinutes: number,
  assignmentStatus: TaskRecord["assignments"][number]["status"],
  priority: TaskRecord["priority"] = "high",
): TaskRecord {
  const deadline = new Date(NOW + deadlineOffsetHours * 60 * 60 * 1000).toISOString();
  const updated = new Date(NOW - updatedOffsetMinutes * 60 * 1000).toISOString();
  return {
    id,
    title,
    description: `${title} details`,
    createdBy: "sup-1",
    priority,
    status: "active",
    responsibilityMode: "individual",
    originalDeadline: deadline,
    currentDeadline: deadline,
    startedAt: null,
    completedAt: null,
    cancelledAt: null,
    cancellationReason: null,
    clientReference: null,
    shipmentReference: null,
    containerNumber: null,
    warehouseReference: null,
    createdAt: updated,
    updatedAt: updated,
    assignments: [
      {
        id: `${id}-a1`,
        taskId: id,
        employeeId: "staff-1",
        assignedBy: "sup-1",
        responsibilityTitle: "Execution",
        responsibilityDescription: "Complete the work.",
        assignmentType: "individual",
        status: assignmentStatus,
        progressPercent: 40,
        assignedAt: updated,
        startedAt: null,
        completedAt: null,
        createdAt: updated,
        updatedAt: updated,
        employee: {
          id: "staff-1",
          firstName: "Ada",
          lastName: "Lovelace",
          email: "ada@example.com",
        },
      },
    ],
  };
}

const OVERDUE_TASK = makeTask(
  "task-overdue",
  "Overdue customs filing",
  -1,
  10,
  "in_progress",
  "critical",
);
const SOON_TASK = makeTask(
  "task-soon",
  "Prepare cargo manifest",
  5,
  20,
  "assigned",
  "high",
);
const LATER_TASK = makeTask(
  "task-later",
  "Quarterly warehouse audit",
  120,
  30,
  "in_progress",
  "medium",
);

const SUBMITTED_REPORT: DailyReportListItem = {
  id: "report-submitted",
  employeeId: "staff-1",
  employee: {
    id: "staff-1",
    firstName: "Ada",
    lastName: "Lovelace",
    email: "ada@example.com",
    departmentId: "dept-1",
  },
  reportDate: "2026-12-21",
  status: "submitted",
  createdAt: new Date(NOW - 45 * 60 * 1000).toISOString(),
  updatedAt: new Date(NOW - 15 * 60 * 1000).toISOString(),
  latestVersion: {
    id: "report-version-1",
    version: 1,
    accomplishments: "Completed customs filing checklist.",
    challenges: null,
    outstandingActivities: null,
    remarks: null,
    submittedAt: new Date(NOW - 15 * 60 * 1000).toISOString(),
    createdAt: new Date(NOW - 30 * 60 * 1000).toISOString(),
    updatedAt: new Date(NOW - 15 * 60 * 1000).toISOString(),
  },
  latestReview: null,
};

const DRAFT_REPORT: DailyReportListItem = {
  ...SUBMITTED_REPORT,
  id: "report-draft",
  status: "draft",
  updatedAt: new Date(NOW - 5 * 60 * 1000).toISOString(),
  latestVersion: null,
};

const PENDING_REQUEST: ReassignmentRequestView = {
  id: "request-1",
  assignmentId: "task-soon-a1",
  requestedBy: "staff-1",
  reason: "Deadline conflict with another operational priority.",
  status: "pending",
  reviewedBy: null,
  reviewedAt: null,
  decisionNote: null,
  createdAt: new Date(NOW - 25 * 60 * 1000).toISOString(),
  assignment: {
    id: "task-soon-a1",
    taskId: "task-soon",
    employeeId: "staff-1",
    status: "assigned",
    assignmentType: "individual",
    responsibilityTitle: "Execution",
    responsibilityDescription: "Prepare the manifest.",
    task: {
      id: "task-soon",
      title: SOON_TASK.title,
      status: "active",
      createdBy: "sup-1",
    },
  },
};

const NOTIFICATION_RESULT: NotificationListResult = {
  notifications: [
    {
      id: "notif-1",
      type: "deadline_overdue",
      title: "Task deadline passed",
      message: "Overdue customs filing passed its deadline.",
      resourceType: "task",
      resourceId: "task-overdue",
      readAt: null,
      createdAt: new Date(NOW - 12 * 60 * 1000).toISOString(),
    },
    {
      id: "notif-2",
      type: "task_assigned",
      title: "New task assigned",
      message: "You were assigned to Prepare cargo manifest.",
      resourceType: "task",
      resourceId: "task-soon",
      readAt: null,
      createdAt: new Date(NOW - 35 * 60 * 1000).toISOString(),
    },
    {
      id: "notif-3",
      type: "daily_report_reviewed",
      title: "Older report update",
      message: "A daily report review was recorded.",
      resourceType: "daily_report",
      resourceId: "report-submitted",
      readAt: new Date(NOW - 50 * 60 * 1000).toISOString(),
      createdAt: new Date(NOW - 60 * 60 * 1000).toISOString(),
    },
  ],
  unreadCount: 2,
  pagination: { page: 1, limit: 50, total: 3, totalPages: 1 },
};

function setSession(
  role: "super_admin" | "staff",
  permissions: string[],
  departmentId: string | null,
) {
  useAuthStore.setState({
    status: "authenticated",
    user:
      role === "super_admin"
        ? {
            id: "admin-1",
            firstName: "Elena",
            lastName: "Rostova",
            email: "elena@example.com",
            role,
            departmentId,
          }
        : {
            id: "staff-1",
            firstName: "Ada",
            lastName: "Lovelace",
            email: "ada@example.com",
            role,
            departmentId,
          },
    permissions,
  });
}

function renderDashboard() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={["/"]}>
        <Routes>
          <Route path="/" element={<DashboardPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

function configureAdminApi() {
  mockedListTasks.mockResolvedValue(
    paginated([OVERDUE_TASK, SOON_TASK, LATER_TASK], 3, 100),
  );
  mockedListEmployees.mockImplementation(async (params = {}) =>
    params.isActive
      ? paginated([{ id: "emp-1" } as never], 8, 1)
      : paginated([{ id: "emp-1" } as never], 10, 1),
  );
  mockedListReports.mockImplementation(async (params = {}) => {
    if (params.status === "submitted") {
      return paginated([SUBMITTED_REPORT], 1, params.limit ?? 10);
    }
    if (params.status === "draft") {
      return paginated([DRAFT_REPORT], 1, params.limit ?? 1);
    }
    return paginated([SUBMITTED_REPORT, DRAFT_REPORT], 2, params.limit ?? 1);
  });
  mockedListRequests.mockResolvedValue(
    paginated([PENDING_REQUEST], 1, 100),
  );
  mockedListNotifications.mockResolvedValue(NOTIFICATION_RESULT);
  mockedReviewReport.mockResolvedValue({} as DailyReportDetail);
  mockedDecideRequest.mockResolvedValue({
    ...PENDING_REQUEST,
    status: "approved",
  });
}

const ADMIN_PERMISSIONS = [
  PERMISSIONS.EMPLOYEES_VIEW_ALL,
  PERMISSIONS.EMPLOYEES_MANAGE_ALL,
  PERMISSIONS.TASKS_VIEW_ALL,
  PERMISSIONS.TASKS_REASSIGN_INTERVENE,
  PERMISSIONS.DAILY_REPORTS_VIEW,
  PERMISSIONS.DAILY_REPORTS_OVERSIGHT,
  PERMISSIONS.NOTIFICATIONS_MANAGE_OWN,
];

const STAFF_PERMISSIONS = [
  PERMISSIONS.EMPLOYEES_VIEW_SELF,
  PERMISSIONS.TASKS_VIEW_ASSIGNED,
  PERMISSIONS.TASKS_REQUEST_REASSIGNMENT,
  PERMISSIONS.ASSIGNMENTS_EXECUTE,
  PERMISSIONS.DAILY_REPORTS_VIEW,
  PERMISSIONS.DAILY_REPORTS_SUBMIT,
  PERMISSIONS.NOTIFICATIONS_MANAGE_OWN,
];

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(() => {
  cleanup();
  useAuthStore.setState({
    status: originalAuthState.status,
    user: originalAuthState.user,
    permissions: originalAuthState.permissions,
  });
});

describe("DashboardPage", () => {
  it("renders organization KPIs, approvals, deadlines, notifications and activities from real APIs", async () => {
    configureAdminApi();
    setSession("super_admin", ADMIN_PERMISSIONS, null);
    renderDashboard();

    expect(
      await screen.findByRole("heading", {
        name: /Good (morning|afternoon|evening), Elena Rostova/,
      }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Role View: System Admin · Organization/)).toBeInTheDocument();
    expect(
      await screen.findByText(
        "Organization-wide operations summary: 1 activity report and 1 reassignment request await your review today.",
      ),
    ).toBeInTheDocument();

    const employeesCard = screen
      .getByRole("heading", { name: "Active Employees" })
      .closest("article");
    expect(employeesCard).not.toBeNull();
    expect(within(employeesCard!).getByText("8")).toBeInTheDocument();
    expect(
      within(employeesCard!).getByText("10 total in scope"),
    ).toBeInTheDocument();
    expect(screen.getByText("2 in progress · 1 overdue")).toBeInTheDocument();
    expect(screen.getByText("1 awaiting review")).toBeInTheDocument();
    expect(screen.getByText("3 in notification centre")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Review Pending \(2\)/ })).toHaveAttribute(
      "href",
      "/reports/pending",
    );

    const approvalsCard = screen
      .getByRole("heading", { name: "Pending Requests & Approvals" })
      .closest("article");
    expect(approvalsCard).not.toBeNull();
    expect(within(approvalsCard!).getByText("2 pending")).toBeInTheDocument();
    expect(
      within(approvalsCard!).getByText(
        /Ada Lovelace · Activity Report · Submitted/,
      ),
    ).toBeInTheDocument();
    expect(
      within(approvalsCard!).getByText(
        /Reassignment Request · Prepare cargo manifest/,
      ),
    ).toBeInTheDocument();
    expect(
      within(approvalsCard!).getByRole("link", {
        name: "Review daily report for Ada Lovelace",
      }),
    ).toHaveAttribute("href", "/reports/report-submitted");
    expect(
      within(approvalsCard!).getByRole("link", {
        name: "Review reassignment request for Prepare cargo manifest",
      }),
    ).toHaveAttribute("href", "/requests?status=pending");

    const deadlinesCard = screen
      .getByRole("heading", { name: "Upcoming Deadlines" })
      .closest("article");
    expect(deadlinesCard).not.toBeNull();
    const deadlineLinks = within(deadlinesCard!).getAllByRole("link");
    expect(deadlineLinks).toHaveLength(2);
    expect(deadlineLinks[0]).toHaveTextContent("Overdue customs filing");
    expect(deadlineLinks[1]).toHaveTextContent("Prepare cargo manifest");
    expect(within(deadlinesCard!).getByText(/^Overdue ·/)).toBeInTheDocument();
    expect(
      within(deadlinesCard!).queryByText("Quarterly warehouse audit"),
    ).not.toBeInTheDocument();

    const notificationCard = screen
      .getByRole("heading", { name: "Notification Summary" })
      .closest("article");
    expect(notificationCard).not.toBeNull();
    expect(
      within(notificationCard!).getByRole("link", { name: "View all (3)" }),
    ).toHaveAttribute("href", "/notifications");
    expect(within(notificationCard!).getByText("Task deadline passed")).toBeInTheDocument();
    expect(within(notificationCard!).getByText("New task assigned")).toBeInTheDocument();
    expect(
      within(notificationCard!).queryByText("Older report update"),
    ).not.toBeInTheDocument();
    expect(
      within(notificationCard!).getByText(/Deadline overdue/),
    ).toBeInTheDocument();

    const activitiesCard = screen
      .getByRole("heading", { name: "Recent Activities" })
      .closest("article");
    expect(activitiesCard).not.toBeNull();
    expect(
      within(activitiesCard!).getByRole("link", {
        name: /Ada Lovelace submitted a daily report/,
      }),
    ).toHaveAttribute("href", "/reports/report-submitted");
    expect(
      within(activitiesCard!).getByRole("link", {
        name: /Overdue customs filing updated/,
      }),
    ).toHaveAttribute("href", "/tasks/task-overdue");
  });

  it("confirms report and reassignment approvals against real mutation endpoints", async () => {
    configureAdminApi();
    setSession("super_admin", ADMIN_PERMISSIONS, null);
    const user = userEvent.setup();
    renderDashboard();

    const reportApprove = await screen.findByRole("button", {
      name: "Approve daily report for Ada Lovelace",
    });
    await user.click(reportApprove);
    let dialog = await screen.findByRole("dialog");
    expect(
      within(dialog).getByRole("heading", { name: "Approve Daily Report" }),
    ).toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
    expect(mockedReviewReport).not.toHaveBeenCalled();

    await user.click(reportApprove);
    dialog = await screen.findByRole("dialog");
    await user.click(
      within(dialog).getByRole("button", { name: "Approve Report" }),
    );
    await waitFor(() => {
      expect(mockedReviewReport).toHaveBeenCalledWith(
        "report-submitted",
        { decision: "approved" },
      );
    });
    await waitFor(() => {
      expect(toast.success).toHaveBeenCalledWith("Daily report approved");
    });

    const requestApprove = await screen.findByRole("button", {
      name: "Approve reassignment request for Prepare cargo manifest",
    });
    await user.click(requestApprove);
    dialog = await screen.findByRole("dialog");
    expect(
      within(dialog).getByRole("heading", {
        name: "Approve Reassignment Request",
      }),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText(/does not reassign the employee automatically/),
    ).toBeInTheDocument();
    await user.click(
      within(dialog).getByRole("button", { name: "Approve Request" }),
    );
    await waitFor(() => {
      expect(mockedDecideRequest).toHaveBeenCalledWith("request-1", {
        status: "approved",
      });
    });
  });

  it("scopes staff users to self-service KPIs and hides admin approval widgets", async () => {
    mockedListTasks.mockResolvedValue(
      paginated([makeTask("task-staff", "File shipping paperwork", 200, 5, "in_progress")], 1, 100),
    );
    mockedListReports.mockImplementation(async (params = {}) => {
      if (params.status === "submitted") {
        return paginated([SUBMITTED_REPORT], 1, params.limit ?? 10);
      }
      if (params.status === "draft") {
        return paginated([DRAFT_REPORT], 1, params.limit ?? 1);
      }
      return paginated([SUBMITTED_REPORT, DRAFT_REPORT], 2, params.limit ?? 1);
    });
    mockedListNotifications.mockResolvedValue({
      ...NOTIFICATION_RESULT,
      notifications: NOTIFICATION_RESULT.notifications.slice(0, 2),
      unreadCount: 1,
      pagination: { page: 1, limit: 50, total: 2, totalPages: 1 },
    });
    setSession("staff", STAFF_PERMISSIONS, "dept-1");
    renderDashboard();

    expect(
      await screen.findByRole("heading", {
        name: /Good (morning|afternoon|evening), Ada Lovelace/,
      }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Role View: Staff · Self-service/)).toBeInTheDocument();
    expect(
      await screen.findByText(
        "Your personal workspace: 1 active task and 1 draft daily report ready to work on.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "My Active Tasks" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Activity Reporting" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Draft Reports" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Unread Alerts" })).toBeInTheDocument();
    expect(screen.getByText("1 submitted · 1 draft")).toBeInTheDocument();
    expect(screen.getByText("Ready to submit")).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: "Pending Requests & Approvals" }),
    ).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Add Employee/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Review Pending/ })).not.toBeInTheDocument();
    expect(screen.getByText("No deadlines in the next 72 hours")).toBeInTheDocument();
    expect(mockedListEmployees).not.toHaveBeenCalled();
    expect(mockedListRequests).not.toHaveBeenCalled();
    expect(mockedListReports).not.toHaveBeenCalledWith(
      expect.objectContaining({ employeeId: expect.anything() }),
    );

    const activitiesCard = screen
      .getByRole("heading", { name: "Recent Activities" })
      .closest("article");
    expect(activitiesCard).not.toBeNull();
    expect(
      within(activitiesCard!).getByRole("link", {
        name: /File shipping paperwork updated/,
      }),
    ).toHaveAttribute("href", "/tasks/task-staff");
  });

  it("limits reassignment approvals to requests the reviewer can decide", async () => {
    mockedListTasks.mockResolvedValue(paginated([], 0, 100));
    mockedListEmployees.mockResolvedValue(paginated([], 0, 1));
    mockedListReports.mockResolvedValue(paginated([], 0, 10));
    mockedListRequests.mockResolvedValue(
      paginated(
        [
          PENDING_REQUEST,
          {
            ...PENDING_REQUEST,
            id: "request-other",
            reason: "Another supervisor's task request.",
            assignment: {
              ...PENDING_REQUEST.assignment,
              taskId: "task-other",
              task: {
                ...PENDING_REQUEST.assignment.task,
                id: "task-other",
                title: "Other supervisor task",
                createdBy: "sup-other",
              },
            },
          },
        ],
        2,
        100,
      ),
    );
    mockedListNotifications.mockResolvedValue({
      notifications: [],
      unreadCount: 0,
      pagination: { page: 1, limit: 50, total: 0, totalPages: 0 },
    });
    useAuthStore.setState({
      status: "authenticated",
      user: {
        id: "sup-1",
        firstName: "Grace",
        lastName: "Hopper",
        email: "grace@example.com",
        role: "supervisor",
        departmentId: "dept-1",
      },
      permissions: [
        PERMISSIONS.EMPLOYEES_VIEW_DEPARTMENT,
        PERMISSIONS.TASKS_CREATE,
        PERMISSIONS.TASKS_ASSIGN,
        PERMISSIONS.TASKS_VIEW_MANAGED,
        PERMISSIONS.TASKS_REASSIGN,
        PERMISSIONS.DAILY_REPORTS_VIEW,
        PERMISSIONS.DAILY_REPORTS_REVIEW_DEPARTMENT,
        PERMISSIONS.NOTIFICATIONS_MANAGE_OWN,
      ],
    });
    renderDashboard();

    expect(
      await screen.findByRole("heading", {
        name: /Good (morning|afternoon|evening), Grace Hopper/,
      }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Role View: Supervisor · Department/)).toBeInTheDocument();
    expect(
      await screen.findByText(
        "Department operations summary: 0 activity reports and 1 reassignment request await your review today.",
      ),
    ).toBeInTheDocument();
    const approvalsCard = screen
      .getByRole("heading", { name: "Pending Requests & Approvals" })
      .closest("article");
    expect(approvalsCard).not.toBeNull();
    expect(within(approvalsCard!).getByText("1 pending")).toBeInTheDocument();
    expect(
      within(approvalsCard!).getByText(
        /Reassignment Request · Prepare cargo manifest/,
      ),
    ).toBeInTheDocument();
    expect(
      within(approvalsCard!).queryByText(/Other supervisor task/),
    ).not.toBeInTheDocument();
  });

  it("shows an error state for failed task loads and retries on demand", async () => {
    mockedListTasks
      .mockRejectedValueOnce(new Error("Tasks unavailable"))
      .mockResolvedValue(paginated([SOON_TASK], 1, 100));
    mockedListReports.mockResolvedValue(
      paginated([SUBMITTED_REPORT], 1, 1),
    );
    mockedListNotifications.mockResolvedValue(NOTIFICATION_RESULT);
    setSession("staff", STAFF_PERMISSIONS, "dept-1");
    const user = userEvent.setup();
    renderDashboard();

    expect(
      await screen.findByRole("heading", { name: "Unable to load deadlines" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Tasks unavailable")).toBeInTheDocument();
    const deadlinesCard = screen
      .getByRole("heading", { name: "Upcoming Deadlines" })
      .closest("article");
    expect(deadlinesCard).not.toBeNull();
    await user.click(
      within(deadlinesCard!).getByRole("button", { name: /Try again/ }),
    );
    expect(
      await within(deadlinesCard!).findByRole("link", {
        name: /Prepare cargo manifest/,
      }),
    ).toHaveAttribute("href", "/tasks/task-soon");
    expect(mockedListTasks).toHaveBeenCalledTimes(2);
  });
});
