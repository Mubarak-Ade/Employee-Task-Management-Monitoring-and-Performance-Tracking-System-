import { expect, test, type Page, type Route } from "@playwright/test";

const STAFF_USER = {
  id: "staff-1",
  firstName: "Ada",
  lastName: "Lovelace",
  email: "ada@example.com",
  role: "staff",
  departmentId: "dept-1",
};

const STAFF_PERMISSIONS = [
  "employees:view_self",
  "tasks:view_assigned",
  "assignments:execute",
  "tasks:request_reassignment",
  "task_reports:submit",
  "daily_reports:view",
  "daily_reports:submit",
  "notifications:manage_own",
  "performance:view_self",
];

const SUPERVISOR_USER = {
  id: "sup-1",
  firstName: "Grace",
  lastName: "Hopper",
  email: "grace@example.com",
  role: "supervisor",
  departmentId: "dept-1",
};

const SUPERVISOR_PERMISSIONS = [
  "employees:view_department",
  "departments:view_department",
  "performance:view_team",
  "performance:evaluate_team",
  "notifications:manage_own",
];

const AUTH_DATA = {
  user: STAFF_USER,
  permissions: STAFF_PERMISSIONS,
  accessToken: "e2e-access-token",
  tokenType: "Bearer",
  expiresIn: 900,
};

const TASK = {
  id: "task-1",
  title: "Prepare inbound shipment documentation",
  description: "Verify packing lists and customs paperwork for the inbound shipment.",
  createdBy: "sup-1",
  priority: "high",
  status: "active",
  responsibilityMode: "individual",
  originalDeadline: "2026-12-30T10:00:00.000Z",
  currentDeadline: "2026-12-30T10:00:00.000Z",
  startedAt: "2026-12-20T09:00:00.000Z",
  completedAt: null,
  cancelledAt: null,
  cancellationReason: null,
  clientReference: "CLIENT-7",
  shipmentReference: "SHIP-8842",
  containerNumber: null,
  warehouseReference: null,
  createdAt: "2026-12-18T09:00:00.000Z",
  updatedAt: "2026-12-20T09:00:00.000Z",
  assignments: [
    {
      id: "assignment-1",
      taskId: "task-1",
      employeeId: "staff-1",
      assignedBy: "sup-1",
      responsibilityTitle: "Documentation",
      responsibilityDescription: "Prepare shipping documents.",
      assignmentType: "individual",
      status: "in_progress",
      progressPercent: 40,
      assignedAt: "2026-12-18T09:00:00.000Z",
      startedAt: "2026-12-20T09:00:00.000Z",
      completedAt: null,
      createdAt: "2026-12-18T09:00:00.000Z",
      updatedAt: "2026-12-20T09:00:00.000Z",
      employee: {
        id: "staff-1",
        firstName: "Ada",
        lastName: "Lovelace",
        email: "ada@example.com",
      },
    },
  ],
};

const DAILY_REPORT_EMPLOYEE = {
  id: "staff-1",
  firstName: "Ada",
  lastName: "Lovelace",
  email: "ada@example.com",
  departmentId: "dept-1",
};

const DAILY_REPORT_REVIEWER = {
  id: "sup-1",
  firstName: "Grace",
  lastName: "Hopper",
  email: "grace@example.com",
};

function dailyReportVersion(
  id: string,
  version: number,
  accomplishments: string,
  submittedAt: string | null = null,
) {
  return {
    id,
    version,
    accomplishments,
    challenges: null,
    outstandingActivities: null,
    remarks: null,
    submittedAt,
    createdAt: "2026-12-20T08:00:00.000Z",
    updatedAt: "2026-12-20T09:00:00.000Z",
  };
}

function dailyReportReview(
  id: string,
  dailyReportVersionId: string,
  version: number,
  decision: "approved" | "rejected" | "changes_requested",
  feedback: string | null,
) {
  return {
    id,
    dailyReportVersionId,
    version,
    reviewerId: "sup-1",
    reviewer: DAILY_REPORT_REVIEWER,
    decision,
    feedback,
    reviewedAt: "2026-12-21T10:00:00.000Z",
  };
}

const DAILY_REPORTS = [
  {
    id: "report-draft",
    employeeId: "staff-1",
    employee: DAILY_REPORT_EMPLOYEE,
    reportDate: "2026-12-20",
    status: "draft",
    createdAt: "2026-12-20T08:00:00.000Z",
    updatedAt: "2026-12-20T09:00:00.000Z",
    latestVersion: dailyReportVersion(
      "report-draft-v1",
      1,
      "API Gateway rate-limit Redis cluster benchmarks & failover test",
    ),
    latestReview: null,
  },
  {
    id: "report-returned",
    employeeId: "staff-1",
    employee: DAILY_REPORT_EMPLOYEE,
    reportDate: "2026-12-18",
    status: "changes_requested",
    createdAt: "2026-12-18T08:00:00.000Z",
    updatedAt: "2026-12-21T10:00:00.000Z",
    latestVersion: dailyReportVersion(
      "report-returned-v2",
      2,
      "Telemetry collector heap profiling and memory patch PR #442",
      "2026-12-18T09:00:00.000Z",
    ),
    latestReview: dailyReportReview(
      "review-returned",
      "report-returned-v2",
      2,
      "changes_requested",
      "Attach benchmark latency p99 chart before approval.",
    ),
  },
  {
    id: "report-pending",
    employeeId: "staff-1",
    employee: DAILY_REPORT_EMPLOYEE,
    reportDate: "2026-12-17",
    status: "submitted",
    createdAt: "2026-12-17T08:00:00.000Z",
    updatedAt: "2026-12-17T09:00:00.000Z",
    latestVersion: dailyReportVersion(
      "report-pending-v1",
      1,
      "Auth token rotation audit and SOC2 key-rotation verification",
      "2026-12-17T09:00:00.000Z",
    ),
    latestReview: null,
  },
  {
    id: "report-approved",
    employeeId: "staff-1",
    employee: DAILY_REPORT_EMPLOYEE,
    reportDate: "2026-12-16",
    status: "approved",
    createdAt: "2026-12-16T08:00:00.000Z",
    updatedAt: "2026-12-21T10:00:00.000Z",
    latestVersion: dailyReportVersion(
      "report-approved-v1",
      1,
      "Production healthcheck endpoint hardening for Postgres replica",
      "2026-12-16T09:30:00.000Z",
    ),
    latestReview: dailyReportReview(
      "review-approved",
      "report-approved-v1",
      1,
      "approved",
      "Verified and approved.",
    ),
  },
];

const NOTIFICATION = {
  id: "notif-1",
  type: "task_assigned",
  title: "New task assigned",
  message: "You were assigned to Prepare inbound shipment documentation.",
  resourceType: "task",
  resourceId: "task-1",
  readAt: null,
  createdAt: "2026-12-20T09:05:00.000Z",
};

const MONTH_ABBREVIATIONS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

function toLocalIsoDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/** Inclusive local calendar range ending today, matching the frontend presets. */
function currentPeriodRange(days: number): { from: string; to: string } {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const start = new Date(today);
  start.setDate(start.getDate() - (days - 1));
  return { from: toLocalIsoDate(start), to: toLocalIsoDate(today) };
}

/** Mirrors frontend `formatPeriodRange` for resolved default and preset ranges. */
function formatPeriodRangeForTest(from: string, to: string): string {
  const [fromYear, fromMonth, fromDay] = from.split("-").map(Number);
  const [toYear, toMonth, toDay] = to.split("-").map(Number);
  const startLabel = `${MONTH_ABBREVIATIONS[fromMonth - 1]} ${fromDay}`;
  const endLabel = `${MONTH_ABBREVIATIONS[toMonth - 1]} ${toDay}`;
  if (from === to) return `${startLabel}, ${fromYear}`;
  if (fromYear === toYear && fromMonth === toMonth) {
    return `${startLabel} – ${toDay}, ${toYear}`;
  }
  if (fromYear === toYear) return `${startLabel} – ${endLabel}, ${toYear}`;
  return `${startLabel}, ${fromYear} – ${endLabel}, ${toYear}`;
}

const DEFAULT_RANGE = currentPeriodRange(30);
const SEVEN_DAY_RANGE = currentPeriodRange(7);

const DEFAULT_PERIOD = {
  ...DEFAULT_RANGE,
  timezone: "UTC",
};

const PERFORMANCE_METRICS = {
  tasksAssigned: 5,
  tasksCompleted: 3,
  tasksInProgress: 2,
  completionRate: 0.6,
  tasksOverdue: 1,
  taskReportsSubmitted: 4,
  reviews: {
    approved: 2,
    rejected: 1,
    changesRequested: 1,
    total: 4,
  },
  approvalRate: 0.5,
  timeLoggedSeconds: 7200,
  averageCompletedDurationSeconds: 1800,
};

const ANALYTICS_EMPLOYEE = {
  id: "staff-1",
  firstName: "Ada",
  lastName: "Lovelace",
  email: "ada@example.com",
  role: "staff",
  departmentId: "dept-1",
  isActive: true,
};

const ANALYTICS_DEPARTMENT = {
  id: "dept-1",
  name: "Operations",
  code: "OPS",
  description: "Daily operational coordination.",
  isActive: true,
};

const ANALYTICS_SCOPE = {
  type: "department",
  departmentId: "dept-1",
  employeeId: null,
};

const PRIORITY_BREAKDOWN = [
  {
    priority: "low",
    tasksAssigned: 1,
    tasksCompleted: 1,
    tasksInProgress: 0,
    tasksOverdue: 0,
    completionRate: 1,
  },
  {
    priority: "medium",
    tasksAssigned: 1,
    tasksCompleted: 1,
    tasksInProgress: 0,
    tasksOverdue: 0,
    completionRate: 1,
  },
  {
    priority: "high",
    tasksAssigned: 2,
    tasksCompleted: 1,
    tasksInProgress: 1,
    tasksOverdue: 1,
    completionRate: 0.5,
  },
  {
    priority: "critical",
    tasksAssigned: 1,
    tasksCompleted: 0,
    tasksInProgress: 1,
    tasksOverdue: 0,
    completionRate: 0,
  },
];

const ASSIGNMENT_STATUS_BREAKDOWN = [
  { status: "assigned", count: 0 },
  { status: "in_progress", count: 1 },
  { status: "paused", count: 0 },
  { status: "submitted", count: 1 },
  { status: "completed", count: 3 },
];

interface MockUser {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  role: string;
  departmentId: string | null;
}

interface MockEvaluation {
  id: string;
  employeeId: string;
  evaluatorId: string;
  evaluator: {
    id: string;
    firstName: string;
    lastName: string;
    email: string;
    role: string;
  };
  periodStart: string;
  periodEnd: string;
  workQuality: number;
  reliability: number;
  communication: number;
  initiative: number;
  comments: string | null;
  ownerIntervention: boolean;
  createdAt: string;
  updatedAt: string;
}

interface EvaluationRequestBody {
  employeeId?: string;
  periodStart?: string;
  periodEnd?: string;
  workQuality?: number;
  reliability?: number;
  communication?: number;
  initiative?: number;
  comments?: string | null;
}

function envelope(data: unknown, meta?: unknown) {
  return JSON.stringify({ success: true, data, ...(meta !== undefined ? { meta } : {}) });
}

function errorEnvelope(status: number, code: string, message: string) {
  return {
    status,
    contentType: "application/json",
    body: JSON.stringify({ success: false, error: { code, message } }),
  };
}

function pagination(total: number, limit = 20, page = 1) {
  return {
    pagination: {
      page,
      limit,
      total,
      totalPages: total === 0 ? 0 : Math.ceil(total / limit),
    },
  };
}

function periodFromUrl(url: URL) {
  return {
    from: url.searchParams.get("from") ?? DEFAULT_PERIOD.from,
    to: url.searchParams.get("to") ?? DEFAULT_PERIOD.to,
    timezone: DEFAULT_PERIOD.timezone,
  };
}

async function mockApi(
  page: Page,
  options: {
    authenticated?: boolean;
    user?: MockUser;
    permissions?: string[];
  } = {},
): Promise<void> {
  const currentUser = options.user ?? STAFF_USER;
  const authData = {
    ...AUTH_DATA,
    user: currentUser,
    permissions: options.permissions ?? STAFF_PERMISSIONS,
  };
  const evaluations: MockEvaluation[] = [];
  const tasks: Array<typeof TASK> = [
    JSON.parse(JSON.stringify(TASK)) as typeof TASK,
  ];
  const dailyReports = JSON.parse(
    JSON.stringify(DAILY_REPORTS),
  ) as typeof DAILY_REPORTS;

  await page.route("**/api/v1/**", async (route: Route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname.replace(/^\/api\/v1/, "");
    const method = request.method();

    if (path === "/auth/refresh" && method === "POST") {
      if (options.authenticated === false) {
        return route.fulfill(errorEnvelope(401, "UNAUTHORIZED", "No session"));
      }
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: envelope(authData),
      });
    }

    if (path === "/auth/login" && method === "POST") {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: envelope(authData),
      });
    }

    if (path === `/tasks/${TASK.id}` && method === "GET") {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: envelope(TASK),
      });
    }

    if (path === `/tasks/${TASK.id}/history` && method === "GET") {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: envelope([]),
      });
    }

    if (path === "/assignments/assignment-1/reports" && method === "GET") {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: envelope([]),
      });
    }

    if (path === "/tasks" && method === "GET") {
      const search = (url.searchParams.get("search") ?? "").trim().toLowerCase();
      const status = url.searchParams.get("status");
      const priority = url.searchParams.get("priority");
      const page = Math.max(1, Number(url.searchParams.get("page") ?? "1"));
      const limit = Math.max(1, Number(url.searchParams.get("limit") ?? "20"));
      const filtered = tasks.filter((task) => {
        const matchesSearch =
          !search ||
          task.title.toLowerCase().includes(search) ||
          task.description.toLowerCase().includes(search);
        const matchesStatus = !status || task.status === status;
        const matchesPriority = !priority || task.priority === priority;
        return matchesSearch && matchesStatus && matchesPriority;
      });
      const start = (page - 1) * limit;
      const items = filtered.slice(start, start + limit);
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: envelope(items, pagination(filtered.length, limit, page)),
      });
    }

    const assignmentProgressMatch =
      /^\/assignments\/([^/]+)\/progress$/.exec(path);
    if (assignmentProgressMatch && method === "PATCH") {
      const body = request.postDataJSON() as {
        progressPercent?: number;
        note?: string;
      };
      const assignment = tasks
        .flatMap((task) => task.assignments)
        .find((item) => item.id === assignmentProgressMatch[1]);
      if (!assignment) {
        return route.fulfill(
          errorEnvelope(404, "ASSIGNMENT_NOT_FOUND", "Assignment not found"),
        );
      }
      if (typeof body.progressPercent === "number") {
        assignment.progressPercent = body.progressPercent;
      }
      assignment.updatedAt = "2026-12-22T10:00:00.000Z";
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: envelope(assignment),
      });
    }

    if (path === "/daily-reports" && method === "GET") {
      const status = url.searchParams.get("status");
      const employeeId = url.searchParams.get("employeeId");
      const reportDateFrom = url.searchParams.get("reportDateFrom");
      const reportDateTo = url.searchParams.get("reportDateTo");
      const page = Math.max(1, Number(url.searchParams.get("page") ?? "1"));
      const limit = Math.max(1, Number(url.searchParams.get("limit") ?? "20"));
      const filtered = dailyReports.filter(
        (report) =>
          (!status || report.status === status) &&
          (!employeeId || report.employeeId === employeeId) &&
          (!reportDateFrom || report.reportDate >= reportDateFrom) &&
          (!reportDateTo || report.reportDate <= reportDateTo),
      );
      const start = (page - 1) * limit;
      const items = filtered.slice(start, start + limit);
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: envelope(
          items,
          pagination(filtered.length, limit, page),
        ),
      });
    }

    const dailyReportDetailMatch = /^\/daily-reports\/([^/]+)$/.exec(path);
    if (dailyReportDetailMatch && method === "GET") {
      const report = dailyReports.find(
        (item) => item.id === dailyReportDetailMatch[1],
      );
      if (!report) {
        return route.fulfill(
          errorEnvelope(404, "DAILY_REPORT_NOT_FOUND", "Daily report not found"),
        );
      }
      const version = report.latestVersion;
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: envelope({
          id: report.id,
          employeeId: report.employeeId,
          employee: report.employee,
          reportDate: report.reportDate,
          status: report.status,
          createdAt: report.createdAt,
          updatedAt: report.updatedAt,
          versions: version
            ? [
                {
                  id: version.id,
                  version: version.version,
                  accomplishments: version.accomplishments,
                  challenges: version.challenges,
                  outstandingActivities: version.outstandingActivities,
                  remarks: version.remarks,
                  submittedAt: version.submittedAt,
                  createdAt: version.createdAt,
                  updatedAt: version.updatedAt,
                  reviewState: report.latestReview
                    ? report.latestReview.decision
                    : report.status === "submitted"
                      ? "pending"
                      : "draft",
                  entries: [],
                  reviews: report.latestReview ? [report.latestReview] : [],
                  attachments: [],
                },
              ]
            : [],
        }),
      });
    }

    const dailyReportReviewMatch =
      /^\/daily-reports\/([^/]+)\/reviews$/.exec(path);
    if (dailyReportReviewMatch && method === "POST") {
      const report = dailyReports.find(
        (item) => item.id === dailyReportReviewMatch[1],
      );
      if (!report) {
        return route.fulfill(
          errorEnvelope(404, "DAILY_REPORT_NOT_FOUND", "Daily report not found"),
        );
      }
      const body = request.postDataJSON() as {
        decision?: "approved" | "rejected" | "changes_requested";
        feedback?: string;
      };
      if (!body.decision) {
        return route.fulfill(
          errorEnvelope(400, "VALIDATION_ERROR", "Decision is required"),
        );
      }
      if (
        body.decision !== "approved" &&
        !(body.feedback ?? "").trim()
      ) {
        return route.fulfill(
          errorEnvelope(
            400,
            "VALIDATION_ERROR",
            "Feedback is required when rejecting or requesting changes",
          ),
        );
      }
      const version = report.latestVersion;
      if (!version) {
        return route.fulfill(
          errorEnvelope(400, "INVALID_STATE", "Report has no submitted version"),
        );
      }
      const review = dailyReportReview(
        `review-${report.id}-v${version.version}`,
        version.id,
        version.version,
        body.decision,
        body.feedback?.trim() || null,
      );
      report.status = body.decision;
      report.latestReview = review;
      report.updatedAt = review.reviewedAt;
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: envelope({
          id: report.id,
          employeeId: report.employeeId,
          employee: report.employee,
          reportDate: report.reportDate,
          status: report.status,
          createdAt: report.createdAt,
          updatedAt: report.updatedAt,
          versions: [
            {
              ...version,
              reviewState: review.decision,
              entries: [],
              reviews: [review],
              attachments: [],
            },
          ],
        }),
      });
    }

    const userDetailMatch = /^\/users\/([^/]+)$/.exec(path);
    if (userDetailMatch && method === "GET") {
      if (userDetailMatch[1] !== currentUser.id) {
        return route.fulfill(
          errorEnvelope(404, "USER_NOT_FOUND", "User not found"),
        );
      }
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: envelope({
          ...currentUser,
          isActive: true,
          hasPassword: true,
          invitationPending: false,
          invitationExpiresAt: null,
          createdAt: "2022-03-14T09:00:00.000Z",
          updatedAt: "2026-12-20T09:30:00.000Z",
        }),
      });
    }

    if (path === "/users" && method === "GET") {
      const search = (url.searchParams.get("search") ?? "").toLowerCase();
      const employee = {
        ...ANALYTICS_EMPLOYEE,
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-01T00:00:00.000Z",
      };
      const items = search
        ? `${employee.firstName} ${employee.lastName}`.toLowerCase().includes(search) ||
          employee.email.toLowerCase().includes(search)
          ? [employee]
          : []
        : [employee];
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: envelope(items, pagination(items.length, Number(url.searchParams.get("limit") ?? 20))),
      });
    }

    if (path === "/departments" && method === "GET") {
      const search = (url.searchParams.get("search") ?? "").toLowerCase();
      const department = {
        ...ANALYTICS_DEPARTMENT,
        managerId: null,
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-01T00:00:00.000Z",
      };
      const items =
        !search ||
        department.name.toLowerCase().includes(search) ||
        department.code.toLowerCase().includes(search)
          ? [department]
          : [];
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: envelope(items, pagination(items.length, Number(url.searchParams.get("limit") ?? 20))),
      });
    }

    if (path === "/notifications" && method === "GET") {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: envelope(
          { notifications: [NOTIFICATION], unreadCount: 1 },
          pagination(1),
        ),
      });
    }

    if (path === "/analytics/overview" && method === "GET") {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: envelope({
          scope: ANALYTICS_SCOPE,
          period: periodFromUrl(url),
          metrics: PERFORMANCE_METRICS,
        }),
      });
    }

    if (path === "/analytics/tasks" && method === "GET") {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: envelope({
          scope: ANALYTICS_SCOPE,
          period: periodFromUrl(url),
          metrics: PERFORMANCE_METRICS,
          byPriority: PRIORITY_BREAKDOWN,
          byAssignmentStatus: ASSIGNMENT_STATUS_BREAKDOWN,
        }),
      });
    }

    const departmentAnalyticsMatch =
      /^\/analytics\/departments\/([^/]+)$/.exec(path);
    if (departmentAnalyticsMatch && method === "GET") {
      if (departmentAnalyticsMatch[1] !== ANALYTICS_DEPARTMENT.id) {
        return route.fulfill(
          errorEnvelope(404, "DEPARTMENT_NOT_FOUND", "Department not found"),
        );
      }
      const page = Math.max(1, Number(url.searchParams.get("page") ?? "1"));
      const limit = Math.max(1, Number(url.searchParams.get("limit") ?? "10"));
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: envelope(
          {
            department: ANALYTICS_DEPARTMENT,
            period: periodFromUrl(url),
            metrics: PERFORMANCE_METRICS,
            employees: [
              {
                employee: ANALYTICS_EMPLOYEE,
                metrics: PERFORMANCE_METRICS,
              },
            ],
          },
          pagination(1, limit, page),
        ),
      });
    }

    const employeeAnalyticsMatch = /^\/analytics\/employees\/([^/]+)$/.exec(
      path,
    );
    if (employeeAnalyticsMatch && method === "GET") {
      if (employeeAnalyticsMatch[1] !== ANALYTICS_EMPLOYEE.id) {
        return route.fulfill(
          errorEnvelope(404, "USER_NOT_FOUND", "Employee not found"),
        );
      }
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: envelope({
          employee: ANALYTICS_EMPLOYEE,
          department: {
            id: ANALYTICS_DEPARTMENT.id,
            name: ANALYTICS_DEPARTMENT.name,
            code: ANALYTICS_DEPARTMENT.code,
          },
          period: periodFromUrl(url),
          metrics: PERFORMANCE_METRICS,
        }),
      });
    }

    if (path === "/performance-evaluations" && method === "GET") {
      const employeeId = url.searchParams.get("employeeId");
      const page = Math.max(1, Number(url.searchParams.get("page") ?? "1"));
      const limit = Math.max(1, Number(url.searchParams.get("limit") ?? "20"));
      const filtered = evaluations.filter(
        (evaluation) => !employeeId || evaluation.employeeId === employeeId,
      );
      const start = (page - 1) * limit;
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: envelope(
          { evaluations: filtered.slice(start, start + limit) },
          pagination(filtered.length, limit, page),
        ),
      });
    }

    if (path === "/performance-evaluations" && method === "POST") {
      const body = request.postDataJSON() as EvaluationRequestBody;
      const created: MockEvaluation = {
        id: `eval-${evaluations.length + 1}`,
        employeeId: body.employeeId ?? ANALYTICS_EMPLOYEE.id,
        evaluatorId: currentUser.id,
        evaluator: {
          id: currentUser.id,
          firstName: currentUser.firstName,
          lastName: currentUser.lastName,
          email: currentUser.email,
          role: currentUser.role,
        },
        periodStart: body.periodStart ?? DEFAULT_PERIOD.from,
        periodEnd: body.periodEnd ?? DEFAULT_PERIOD.to,
        workQuality: body.workQuality ?? 0,
        reliability: body.reliability ?? 0,
        communication: body.communication ?? 0,
        initiative: body.initiative ?? 0,
        comments: body.comments ?? null,
        ownerIntervention: currentUser.role === "super_admin",
        createdAt: "2026-12-21T12:00:00.000Z",
        updatedAt: "2026-12-21T12:00:00.000Z",
      };
      evaluations.unshift(created);
      return route.fulfill({
        status: 201,
        contentType: "application/json",
        body: envelope(created),
      });
    }

    const evaluationMatch = /^\/performance-evaluations\/([^/]+)$/.exec(path);
    if (evaluationMatch && method === "PATCH") {
      const index = evaluations.findIndex(
        (evaluation) => evaluation.id === evaluationMatch[1],
      );
      if (index === -1) {
        return route.fulfill(
          errorEnvelope(404, "EVALUATION_NOT_FOUND", "Evaluation not found"),
        );
      }
      const existing = evaluations[index];
      const body = request.postDataJSON() as EvaluationRequestBody;
      const updated: MockEvaluation = {
        ...existing,
        periodStart: body.periodStart ?? existing.periodStart,
        periodEnd: body.periodEnd ?? existing.periodEnd,
        workQuality: body.workQuality ?? existing.workQuality,
        reliability: body.reliability ?? existing.reliability,
        communication: body.communication ?? existing.communication,
        initiative: body.initiative ?? existing.initiative,
        comments:
          body.comments === undefined ? existing.comments : body.comments,
        updatedAt: "2026-12-21T12:05:00.000Z",
      };
      evaluations[index] = updated;
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: envelope(updated),
      });
    }

    if (evaluationMatch && method === "DELETE") {
      const index = evaluations.findIndex(
        (evaluation) => evaluation.id === evaluationMatch[1],
      );
      if (index === -1) {
        return route.fulfill(
          errorEnvelope(404, "EVALUATION_NOT_FOUND", "Evaluation not found"),
        );
      }
      evaluations.splice(index, 1);
      return route.fulfill({ status: 204 });
    }

    return route.fulfill(errorEnvelope(404, "NOT_FOUND", `Unmocked endpoint: ${method} ${path}`));
  });
}

test.describe("empts smoke flows", () => {
  test("unauthenticated users sign in and reach a real-data dashboard and account settings", async ({
    page,
  }) => {
    await mockApi(page, { authenticated: false });
    await page.goto("/");

    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByRole("heading", { name: "Sign in to empts" })).toBeVisible();

    await page.getByRole("button", { name: /sign in/i }).click();
    await expect(page.getByText("Email address is required")).toBeVisible();
    await expect(page.getByText("Password is required.")).toBeVisible();

    await page.getByLabel("Email address").fill("ada@example.com");
    await page.getByLabel("Password", { exact: true }).fill("secret-password");
    await page.getByRole("button", { name: /sign in/i }).click();

    await expect(page).toHaveURL(/\/$/);
    await expect(
      page.getByRole("heading", { name: /Good (morning|afternoon|evening), Ada Lovelace/ }),
    ).toBeVisible();
    await expect(page.getByText("My Active Tasks")).toBeVisible();
    await expect(page.getByText("Draft Reports")).toBeVisible();
    await expect(
      page.getByRole("link", { name: /Prepare inbound shipment documentation/ }).first(),
    ).toBeVisible();
    await expect(page.getByText("New task assigned")).toBeVisible();

    await page.getByRole("link", { name: "Account Settings" }).first().click();
    await expect(page).toHaveURL(/\/settings\/account$/);
    await expect(page.getByRole("heading", { name: "Account Settings" })).toBeVisible();

    await page.getByText("Dark", { exact: true }).click();
    await expect
      .poll(async () =>
        page.evaluate(() => document.documentElement.classList.contains("dark")),
      )
      .toBe(true);
    const stored = await page.evaluate(() => localStorage.getItem("empts-ui"));
    expect(stored).toContain('"theme":"dark"');
  });

  test("employees view their read-only profile with real record details", async ({
    page,
  }) => {
    await mockApi(page, {
      authenticated: true,
      user: SUPERVISOR_USER,
      permissions: [
        "employees:view_department",
        "departments:view_department",
        "performance:view_team",
        "notifications:manage_own",
      ],
    });
    await page.goto("/profile");

    const main = page.locator("main");
    await expect(
      main.getByRole("heading", { name: "My Profile", level: 1 }),
    ).toBeVisible();
    await expect(
      main.getByText(
        "View your personal employee record, role assignments, and employment details.",
      ),
    ).toBeVisible();
    await expect(
      main.getByRole("link", { name: "Performance Analytics" }),
    ).toHaveAttribute("href", "/analytics/employees/sup-1");
    await expect(
      main.getByRole("link", { name: "Account Settings" }),
    ).toHaveAttribute("href", "/settings/account");
    await expect(
      main.getByRole("link", { name: "Edit Profile" }),
    ).toHaveCount(0);

    const identity = main.getByRole("region", { name: "Profile identity" });
    await expect(identity).toBeVisible();
    await expect(
      identity.getByRole("heading", { name: "Grace Hopper", level: 2 }),
    ).toBeVisible();
    await expect(identity.getByText("Supervisor · Operations")).toBeVisible();
    await expect(identity.getByText("Active", { exact: true })).toBeVisible();
    await expect(identity.getByText(/Member since /)).toBeVisible();
    await expect(identity.getByText("Permission Policy")).toBeVisible();
    await expect(
      identity.getByText("Read-only: admin-managed record"),
    ).toBeVisible();

    const personal = main.getByRole("region", {
      name: "Personal & Contact Information",
    });
    await expect(personal.getByText("Contactable")).toBeVisible();
    await expect(personal.getByText("Grace Hopper")).toBeVisible();
    await expect(personal.getByText("grace@example.com")).toBeVisible();
    await expect(personal.getByText("Last Updated")).toBeVisible();

    const organization = main.getByRole("region", {
      name: "Organization & Employment",
    });
    await expect(organization.getByText("HR / Admin Managed")).toBeVisible();
    await expect(organization.getByText("Operations")).toBeVisible();
    await expect(organization.getByText("Supervisor")).toBeVisible();
    await expect(organization.getByText("Member Since")).toBeVisible();

    await expect(main.getByText("Employee ID")).toHaveCount(0);
    await expect(main.getByText("Phone Number")).toHaveCount(0);
    await expect(main.getByText("Job Title")).toHaveCount(0);
    await expect(main.getByText("Admin Override")).toHaveCount(0);
    await expect(main.getByText("Save Changes")).toHaveCount(0);

    await main.getByRole("link", { name: "Account Settings" }).click();
    await expect(page).toHaveURL(/\/settings\/account$/);
    await expect(
      page.getByRole("heading", { name: "Account Settings" }),
    ).toBeVisible();
  });

  test("authenticated global search returns scoped employees and tasks", async ({
    page,
  }) => {
    await mockApi(page, { authenticated: true });
    await page.goto("/search?q=a");

    await expect(page.getByRole("heading", { name: "Global Search" })).toBeVisible();
    await expect(page.getByText("Searched modules:")).toBeVisible();
    await expect(page.getByRole("link", { name: /Prepare inbound shipment documentation/ }).first()).toBeVisible();
    await expect(page.getByText("2 results found for")).toBeVisible();
    await expect(page.getByRole("link", { name: "Ada Lovelace" })).toBeVisible();
  });

  test("supervisors filter the task list and reset server-backed filters", async ({
    page,
  }) => {
    await mockApi(page, {
      authenticated: true,
      user: SUPERVISOR_USER,
      permissions: [
        ...SUPERVISOR_PERMISSIONS,
        "tasks:view_managed",
        "tasks:create",
        "tasks:assign",
      ],
    });

    await page.goto("/tasks");
    await expect(
      page.getByRole("heading", { name: "All Tasks" }),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Task Overview" }),
    ).toHaveAttribute("href", "/tasks/overview");
    await expect(page.getByRole("link", { name: "Create Task" })).toHaveAttribute(
      "href",
      "/tasks/new",
    );
    await expect(page.getByText(TASK.title, { exact: true })).toBeVisible();
    await expect(page.getByText("0/1 completed")).toBeVisible();

    await page.getByLabel("Status").selectOption("active");
    await expect
      .poll(() => new URL(page.url()).searchParams.get("status"))
      .toBe("active");
    await expect
      .poll(() => new URL(page.url()).searchParams.get("page"))
      .toBe("1");

    await page.getByLabel("Priority").selectOption("high");
    await expect
      .poll(() => new URL(page.url()).searchParams.get("priority"))
      .toBe("high");

    await page.getByRole("button", { name: "Reset Filters" }).click();
    await expect
      .poll(() => new URL(page.url()).search)
      .toBe("");
    await expect(page.getByLabel("Status")).toHaveValue("");
    await expect(page.getByLabel("Priority")).toHaveValue("");
  });

  test("staff manage My Tasks, update progress and filter server-backed results", async ({
    page,
  }) => {
    await mockApi(page, { authenticated: true });
    await page.goto("/tasks/my");

    await expect(
      page.getByRole("heading", { name: "My Tasks", level: 1 }),
    ).toBeVisible();
    await expect(
      page.getByText("Work submission is handled inside Task Details"),
    ).toBeVisible();
    await expect(
      page.getByRole("region", { name: "My task metrics" }).getByText("Assigned to Me"),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: TASK.title }),
    ).toBeVisible();

    const card = page.locator("article", {
      has: page.getByRole("heading", { name: TASK.title }),
    });
    await expect(card.getByText("Documentation", { exact: true })).toBeVisible();
    await expect(card.getByText("High", { exact: true })).toBeVisible();
    await expect(card.getByText("In Progress", { exact: true })).toBeVisible();
    await expect(card.getByText("40%", { exact: true })).toBeVisible();
    await expect(
      card.getByRole("progressbar", { name: `${TASK.title} progress` }),
    ).toHaveAttribute("aria-valuenow", "40");
    await expect(
      card.getByRole("link", { name: `Task details for ${TASK.title}` }),
    ).toHaveAttribute("href", "/tasks/task-1");
    await expect(
      card.getByRole("link", { name: `Submit work for ${TASK.title}` }),
    ).toHaveAttribute("href", "/tasks/task-1");

    await card
      .getByRole("button", { name: `Update progress for ${TASK.title}` })
      .click();
    const dialog = page.getByRole("dialog");
    await expect(
      dialog.getByRole("heading", { name: "Update Progress" }),
    ).toBeVisible();
    await expect(dialog.getByLabel(/Progress percentage/)).toHaveValue("40");
    await dialog.getByLabel(/Progress percentage/).fill("75");
    await dialog.getByLabel("Progress note").fill("Shipment paperwork verified");
    await dialog.getByRole("button", { name: "Save Progress" }).click();

    await expect(page.getByText("Progress updated to 75%")).toBeVisible();
    await expect(page.getByRole("dialog")).toBeHidden();
    await expect(
      card.getByRole("progressbar", { name: `${TASK.title} progress` }),
    ).toHaveAttribute("aria-valuenow", "75");
    await expect(card.getByText("75%", { exact: true })).toBeVisible();

    await page.getByLabel("Filter by task status").selectOption("active");
    await expect
      .poll(() => new URL(page.url()).searchParams.get("status"))
      .toBe("active");
    await expect(page.getByRole("heading", { name: TASK.title })).toBeVisible();

    await page.getByLabel("Filter by priority").selectOption("critical");
    await expect
      .poll(() => new URL(page.url()).searchParams.get("priority"))
      .toBe("critical");
    await expect(page.getByText("No tasks match these filters")).toBeVisible();

    await page.getByRole("button", { name: "Reset Filters" }).click();
    await expect.poll(() => new URL(page.url()).search).toBe("");
    await expect(page.getByLabel("Filter by task status")).toHaveValue("");
    await expect(page.getByLabel("Filter by priority")).toHaveValue("");
    await expect(page.getByRole("heading", { name: TASK.title })).toBeVisible();

    await page.getByLabel("Search my tasks").fill("missing");
    await expect
      .poll(() => new URL(page.url()).searchParams.get("search"))
      .toBe("missing");
    await expect(page.getByText("No tasks match these filters")).toBeVisible();
    await page.getByRole("button", { name: "Reset Filters" }).click();
    await expect.poll(() => new URL(page.url()).search).toBe("");
    await expect(page.getByRole("heading", { name: TASK.title })).toBeVisible();
    await expect(page.getByRole("button", { name: "Reset Filters" })).toHaveCount(0);
  });

  test("staff review My Reports with live counts, status tabs, date filter and reset", async ({
    page,
  }) => {
    await mockApi(page, { authenticated: true });
    await page.goto("/reports/my");

    await expect(
      page.getByRole("heading", { name: "My Reports", level: 1 }),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Create New Report" }),
    ).toHaveAttribute("href", "/reports/new");

    const metrics = page.getByRole("region", {
      name: "Personal report metrics",
    });
    await expect(metrics.getByText("Total Reports")).toBeVisible();
    await expect(metrics.getByText("Drafts", { exact: true })).toBeVisible();
    await expect(metrics.getByText("Changes Requested")).toBeVisible();
    await expect(metrics.getByText("Pending Review")).toBeVisible();
    await expect(metrics.getByText("4", { exact: true })).toBeVisible();
    await expect(metrics.getByText("Ready to complete")).toBeVisible();

    await expect(page.getByRole("tab", { name: "All (4)" })).toBeVisible();
    await expect(page.getByRole("tab", { name: "Drafts (1)" })).toBeVisible();
    await expect(
      page.getByRole("tab", { name: "Pending Review (1)" }),
    ).toBeVisible();
    await expect(
      page.getByRole("tab", { name: "Changes Requested (1)" }),
    ).toBeVisible();
    await expect(page.getByRole("tab", { name: "Rejected (0)" })).toBeVisible();

    const draftSummary =
      "API Gateway rate-limit Redis cluster benchmarks & failover test";
    const returnedSummary =
      "Telemetry collector heap profiling and memory patch PR #442";
    await expect(page.getByText(draftSummary)).toBeVisible();
    await expect(page.getByText(returnedSummary)).toBeVisible();

    const draftRow = page.locator("tr", { hasText: draftSummary });
    await expect(
      draftRow.getByRole("link", { name: /Edit draft report/ }),
    ).toHaveAttribute("href", "/reports/report-draft/edit");
    await expect(
      draftRow.getByRole("link", { name: /View details for report/ }),
    ).toHaveAttribute("href", "/reports/report-draft");

    const returnedRow = page.locator("tr", { hasText: returnedSummary });
    await expect(
      returnedRow.getByText("Changes Requested", { exact: true }),
    ).toBeVisible();
    await expect(
      returnedRow.getByText(
        "Grace Hopper: Attach benchmark latency p99 chart before approval.",
      ),
    ).toBeVisible();
    await expect(
      returnedRow.getByRole("link", { name: /Edit draft report/ }),
    ).toHaveCount(0);

    await page.getByRole("tab", { name: "Drafts (1)" }).click();
    await expect
      .poll(() => new URL(page.url()).searchParams.get("status"))
      .toBe("draft");
    await expect
      .poll(() => new URL(page.url()).searchParams.get("page"))
      .toBe("1");
    await expect(page.getByText(returnedSummary)).toHaveCount(0);
    await expect(page.getByText(draftSummary)).toBeVisible();

    await page.getByLabel("Filter by reporting date").fill("2026-12-20");
    await expect
      .poll(() => new URL(page.url()).searchParams.get("reportDate"))
      .toBe("2026-12-20");
    await expect(page.getByText(draftSummary)).toBeVisible();

    await page.getByLabel("Filter by reporting date").fill("2026-12-19");
    await expect(
      page.getByText("No reports match these filters"),
    ).toBeVisible();

    await page.getByRole("button", { name: "Reset Filters" }).click();
    await expect.poll(() => new URL(page.url()).search).toBe("");
    await expect(page.getByLabel("Filter by reporting date")).toHaveValue("");
    await expect(page.getByRole("tab", { name: "All (4)" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await expect(page.getByText(draftSummary)).toBeVisible();
    await expect(page.getByText(returnedSummary)).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Reset Filters" }),
    ).toHaveCount(0);
  });

  test("supervisors review pending activity reports and record a decision", async ({
    page,
  }) => {
    await mockApi(page, {
      authenticated: true,
      user: SUPERVISOR_USER,
      permissions: [
        ...SUPERVISOR_PERMISSIONS,
        "daily_reports:view",
        "daily_reports:review_department",
      ],
    });
    await page.goto("/reports/pending");

    await expect(
      page.getByRole("heading", { name: "Pending Report Reviews", level: 1 }),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Activity Reports Overview" }),
    ).toHaveAttribute("href", "/reports");
    await expect(page.getByText("1 Awaiting Review")).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Review Queue" }),
    ).toBeVisible();

    const queueItem = page.getByRole("button", { name: /Ada Lovelace/ });
    await expect(queueItem).toHaveAttribute("aria-pressed", "true");
    await expect(queueItem).toContainText(
      "Auth token rotation audit and SOC2 key-rotation verification",
    );

    await expect(
      page.getByRole("heading", { name: "Ada Lovelace", level: 2 }),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Full Report" }),
    ).toHaveAttribute("href", "/reports/report-pending");
    await expect(page.getByText("Reporting Date")).toBeVisible();
    await expect(page.getByText("Hours Logged")).toHaveCount(0);
    await expect(page.getByText(/RPT-\d+/)).toHaveCount(0);
    await expect(
      page.getByRole("region", { name: "Report preview" }),
    ).toContainText(
      "Auth token rotation audit and SOC2 key-rotation verification",
    );

    await page.getByRole("button", { name: "Reject" }).click();
    await expect(page.getByRole("alert")).toHaveText(
      "Feedback is required when rejecting a report.",
    );
    await expect(page.getByText("1 Awaiting Review")).toBeVisible();

    await page
      .getByLabel("Reviewer Comments")
      .fill("Please attach the rotation audit evidence.");
    await page.getByRole("button", { name: "Request Revisions" }).click();

    await expect(
      page.getByText("Changes requested on daily report"),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "No reports awaiting review" }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "No report selected" }),
    ).toBeVisible();
    await expect(page.getByText("0 Awaiting Review")).toBeVisible();

    const history = page.locator("article", {
      has: page.getByRole("heading", { name: "Review History" }),
    });
    await expect(
      history.getByRole("link", { name: /Ada Lovelace · Dec 17, 2026/ }),
    ).toContainText("Changes Requested by Grace Hopper");
  });

  test("supervisors filter all activity reports by employee, date range, status and pending", async ({
    page,
  }) => {
    await mockApi(page, {
      authenticated: true,
      user: SUPERVISOR_USER,
      permissions: [
        ...SUPERVISOR_PERMISSIONS,
        "daily_reports:view",
        "daily_reports:review_department",
      ],
    });
    await page.goto("/reports/all");

    await expect(
      page.getByRole("heading", { name: "All Activity Reports", level: 1 }),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Activity Reports Overview" }),
    ).toHaveAttribute("href", "/reports");
    await expect(page.getByText("4 activity reports found.")).toBeVisible();
    await expect(page.getByText(/RPT-\d+/)).toHaveCount(0);
    await expect(page.getByText("Reporting Period")).toHaveCount(0);
    await expect(
      page.getByRole("main").getByPlaceholder(/search/i),
    ).toHaveCount(0);

    for (const header of [
      "Employee & Report",
      "Reporting Date",
      "Submitted",
      "Status",
      "Reviewer",
      "Actions",
    ]) {
      await expect(
        page.getByRole("columnheader", { name: header }),
      ).toBeVisible();
    }

    const returnedRow = page.getByRole("row", {
      name: /Telemetry collector heap profiling and memory patch PR #442/,
    });
    await expect(returnedRow).toContainText("Version 2");
    await expect(returnedRow).toContainText("Changes Requested");
    await expect(returnedRow).toContainText("Grace Hopper");
    await expect(
      returnedRow.getByRole("link", {
        name: "Open details for Ada Lovelace report on Dec 18, 2026",
      }),
    ).toHaveAttribute("href", "/reports/report-returned");

    const pendingRow = page.getByRole("row", {
      name: /Auth token rotation audit and SOC2 key-rotation verification/,
    });
    await expect(pendingRow).toContainText("Pending Review");
    await expect(pendingRow).toContainText("Awaiting review");

    const draftRow = page.getByRole("row", {
      name: /API Gateway rate-limit Redis cluster benchmarks & failover test/,
    });
    await expect(draftRow).toContainText("Draft");
    await expect(draftRow).toContainText("Not submitted");
    await expect(draftRow).toContainText("Not yet submitted");

    await page.getByRole("button", { name: "Filter Pending" }).click();
    await expect
      .poll(() => new URL(page.url()).searchParams.get("status"))
      .toBe("submitted");
    await expect(
      page.getByRole("button", { name: "Filter Pending" }),
    ).toHaveAttribute("aria-pressed", "true");
    await expect(
      page.getByText("1 activity report found with current filters."),
    ).toBeVisible();
    await expect(
      page.getByRole("row", {
        name: /Auth token rotation audit and SOC2 key-rotation verification/,
      }),
    ).toBeVisible();
    await expect(
      page.getByRole("row", {
        name: /Telemetry collector heap profiling and memory patch PR #442/,
      }),
    ).toHaveCount(0);

    await page.getByRole("button", { name: "Reset Filters" }).first().click();
    await expect.poll(() => new URL(page.url()).search).toBe("");
    await expect(page.getByText("4 activity reports found.")).toBeVisible();

    await page.getByLabel("Employee").selectOption("staff-1");
    await expect
      .poll(() => new URL(page.url()).searchParams.get("employeeId"))
      .toBe("staff-1");
    await expect(
      page.getByText("4 activity reports found with current filters."),
    ).toBeVisible();

    await page.getByLabel("From Date").fill("2026-12-17");
    await expect
      .poll(() => new URL(page.url()).searchParams.get("reportDateFrom"))
      .toBe("2026-12-17");
    await expect(page.getByLabel("From Date")).toHaveValue("2026-12-17");
    await page.getByLabel("To Date").fill("2026-12-19");
    await expect
      .poll(() => new URL(page.url()).searchParams.get("reportDateTo"))
      .toBe("2026-12-19");
    await expect(page.getByLabel("To Date")).toHaveValue("2026-12-19");
    await expect(
      page.getByText("2 activity reports found with current filters."),
    ).toBeVisible();

    await page.getByLabel("Status").selectOption("approved");
    await expect
      .poll(() => new URL(page.url()).searchParams.get("status"))
      .toBe("approved");
    await expect(
      page.getByText("No activity reports match these filters"),
    ).toBeVisible();

    await page.getByRole("button", { name: "Reset Filters" }).last().click();
    await expect.poll(() => new URL(page.url()).search).toBe("");
    await expect(page.getByLabel("Employee")).toHaveValue("");
    await expect(page.getByLabel("From Date")).toHaveValue("");
    await expect(page.getByLabel("To Date")).toHaveValue("");
    await expect(page.getByLabel("Status")).toHaveValue("");
    await expect(page.getByText("4 activity reports found.")).toBeVisible();
  });

  test("task report dialog scrolls its body while keeping the submit action reachable on short viewports", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 560 });
    await mockApi(page, { authenticated: true });
    await page.goto("/tasks/task-1");

    await page.getByRole("button", { name: "Submit Report" }).click();
    const dialog = page.getByRole("dialog");
    await expect(
      dialog.getByRole("heading", { name: "Submit Task Report" }),
    ).toBeVisible();

    const submit = dialog.getByRole("button", { name: "Submit Report" });
    await expect(submit).toBeInViewport();

    const chooseFiles = dialog.getByRole("button", { name: "Choose files" });
    await chooseFiles.scrollIntoViewIfNeeded();
    await expect(chooseFiles).toBeInViewport();
    await expect(
      dialog.getByRole("heading", { name: "Submit Task Report" }),
    ).toBeInViewport();
    await expect(submit).toBeInViewport();
  });

  test("unknown legacy routes render the 404 page", async ({ page }) => {
    await mockApi(page, { authenticated: false });
    await page.goto("/legacy-route");

    await expect(
      page.getByRole("heading", { name: "We couldn't find that page" }),
    ).toBeVisible();
    await expect(page.getByText("404 · Not Found")).toBeVisible();
  });

  test("supervisor reviews analytics and manages qualitative evaluations", async ({
    page,
  }) => {
    await mockApi(page, {
      authenticated: true,
      user: SUPERVISOR_USER,
      permissions: SUPERVISOR_PERMISSIONS,
    });

    await page.goto("/analytics");

    await expect(
      page.getByRole("heading", { name: "Analytics Overview" }),
    ).toBeVisible();
    for (const tab of [
      "Overview",
      "Employee Analytics",
      "Task Analytics",
      "Department Analytics",
    ]) {
      await expect(
        page.getByRole("link", { name: tab, exact: true }),
      ).toBeVisible();
    }
    await expect(page.getByRole("heading", { name: "Department Comparisons" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Activity Reporting Summary" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Performance Trends" })).toBeVisible();
    await expect(page.getByText("Department analytics", { exact: true })).toBeVisible();
    await expect(
      page.getByText(
        `Resolved period: ${formatPeriodRangeForTest(DEFAULT_PERIOD.from, DEFAULT_PERIOD.to)} · UTC`,
      ),
    ).toBeVisible();
    const metrics = page.getByRole("region", { name: "Performance metrics" });
    await expect(metrics.getByText("Tasks Assigned")).toBeVisible();
    await expect(metrics.getByText("60%").first()).toBeVisible();

    await page.getByRole("button", { name: "7 days" }).click();
    await expect
      .poll(() => new URL(page.url()).searchParams.get("from"))
      .toBe(SEVEN_DAY_RANGE.from);
    await expect
      .poll(() => new URL(page.url()).searchParams.get("to"))
      .toBe(SEVEN_DAY_RANGE.to);
    const periodSearch = new URL(page.url()).search;
    await expect(
      page.getByText(
        `Resolved period: ${formatPeriodRangeForTest(SEVEN_DAY_RANGE.from, SEVEN_DAY_RANGE.to)} · UTC`,
      ),
    ).toBeVisible();

    const sevenDayQuery = `from=${SEVEN_DAY_RANGE.from}&to=${SEVEN_DAY_RANGE.to}`;
    await page.getByRole("link", { name: /Open Task Analytics/ }).click();
    await expect(page).toHaveURL(
      new RegExp(`/analytics/tasks\\?${sevenDayQuery}$`),
    );
    expect(new URL(page.url()).search).toBe(periodSearch);
    await expect(
      page.getByRole("heading", { name: "Task Analytics", exact: true }),
    ).toBeVisible();
    await expect(page.getByRole("heading", { name: "Priority Distribution" })).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Assignment Status" }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Task Report Decisions" }),
    ).toBeVisible();

    await page.getByRole("link", { name: "Overview", exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`/analytics\\?${sevenDayQuery}$`));
    await page.getByRole("link", { name: /Open Department Analytics/ }).click();
    await expect(page).toHaveURL(
      new RegExp(`/analytics/departments/dept-1\\?${sevenDayQuery}$`),
    );
    await expect(
      page.getByRole("heading", { name: "Operations", level: 1 }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Department Breakdown" }),
    ).toBeVisible();

    await page.getByRole("link", { name: "Ada Lovelace" }).click();
    await expect(page).toHaveURL(
      new RegExp(`/analytics/employees/staff-1\\?${sevenDayQuery}$`),
    );
    await expect(
      page.getByRole("heading", { name: "Ada Lovelace", level: 1 }),
    ).toBeVisible();
    await expect(page.getByText("No evaluations yet")).toBeVisible();

    await page.getByRole("button", { name: "New Evaluation" }).click();
    await expect(
      page.getByRole("heading", { name: "New Evaluation" }),
    ).toBeVisible();
    await expect(page.getByLabel(/^Period start/)).toHaveValue(
      SEVEN_DAY_RANGE.from,
    );
    await expect(page.getByLabel(/^Period end/)).toHaveValue(
      SEVEN_DAY_RANGE.to,
    );
    await page.getByLabel(/^Period start/).fill("2026-12-01");
    await page.getByLabel(/^Period end/).fill("2026-12-15");
    await page.getByLabel(/^Work quality/).selectOption("3");
    await page.getByLabel(/^Reliability/).selectOption("4");
    await page.getByLabel(/^Communication/).selectOption("3");
    await page.getByLabel(/^Initiative/).selectOption("2");
    await page.getByLabel("Comments").fill("Initial delivery note.");
    await page.getByRole("button", { name: "Create Evaluation" }).click();

    await expect(page.getByText("Evaluation created")).toBeVisible();
    const evaluationCard = page.locator("li", {
      has: page.getByRole("heading", { name: "Dec 1 – 15, 2026" }),
    });
    await expect(evaluationCard).toBeVisible();
    await expect(evaluationCard).toContainText("Meets expectations");
    await expect(evaluationCard).toContainText("Initial delivery note.");
    await expect(evaluationCard).toContainText("Evaluated by Grace Hopper");

    await page
      .getByRole("button", { name: "Edit evaluation for Dec 1 – 15, 2026" })
      .click();
    await expect(
      page.getByRole("heading", { name: "Edit Evaluation" }),
    ).toBeVisible();
    await expect(page.getByLabel("Comments")).toHaveValue(
      "Initial delivery note.",
    );
    await page.getByLabel(/^Work quality/).selectOption("5");
    await page.getByLabel("Comments").fill("Updated delivery note.");
    await page.getByRole("button", { name: "Save Changes" }).click();

    await expect(page.getByText("Evaluation updated")).toBeVisible();
    await expect(evaluationCard).toContainText("Outstanding");
    await expect(evaluationCard).toContainText("Updated delivery note.");
    await expect(evaluationCard).not.toContainText("Initial delivery note.");

    await page
      .getByRole("button", { name: "Delete evaluation for Dec 1 – 15, 2026" })
      .click();
    await expect(
      page.getByRole("heading", { name: "Delete Evaluation" }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Delete", exact: true }).click();

    await expect(page.getByText("Evaluation deleted")).toBeVisible();
    await expect(page.getByText("No evaluations yet")).toBeVisible();

    await page.goto(`/analytics/employees?${sevenDayQuery}`);
    await expect(
      page.getByRole("heading", { name: "Employee Analytics", exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Ada Lovelace", exact: true }),
    ).toHaveAttribute(
      "href",
      `/analytics/employees/staff-1?${sevenDayQuery}`,
    );

    await page.getByRole("link", { name: "Department Analytics", exact: true }).click();
    await expect(page).toHaveURL(
      new RegExp(`/analytics/departments\\?${sevenDayQuery}$`),
    );
    await expect(
      page.getByRole("heading", { name: "Department Analytics", exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Open Department Analytics" }),
    ).toHaveAttribute(
      "href",
      `/analytics/departments/dept-1?${sevenDayQuery}`,
    );
  });
});
