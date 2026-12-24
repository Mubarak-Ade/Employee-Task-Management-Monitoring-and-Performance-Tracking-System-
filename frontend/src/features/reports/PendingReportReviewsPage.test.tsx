import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import { toast } from "sonner";
import {
  getDailyReport,
  listDailyReports,
  reviewDailyReport,
  type ListDailyReportsParams,
} from "@/features/reports/api";
import { PendingReportReviewsPage } from "@/features/reports/PendingReportReviewsPage";
import type {
  DailyReportDetail,
  DailyReportListItem,
  DailyReportReview,
  DailyReportStatus,
  DailyReportVersionSummary,
  PaginatedResult,
} from "@/lib/api/types";
import { PERMISSIONS } from "@/lib/permissions";
import { useAuthStore } from "@/stores/auth-store";

vi.mock("@/features/reports/api", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/features/reports/api")>();
  return {
    ...actual,
    listDailyReports: vi.fn(),
    getDailyReport: vi.fn(),
    reviewDailyReport: vi.fn(),
  };
});

vi.mock("sonner", () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

const mockedListDailyReports = vi.mocked(listDailyReports);
const mockedGetDailyReport = vi.mocked(getDailyReport);
const mockedReviewDailyReport = vi.mocked(reviewDailyReport);
const mockedToast = vi.mocked(toast);
const originalAuthState = useAuthStore.getState();

function paginated<T>(
  items: T[],
  total = items.length,
  limit = 10,
  page = 1,
): PaginatedResult<T> {
  return {
    items,
    pagination: {
      page,
      limit,
      total,
      totalPages: total === 0 ? 0 : Math.ceil(total / limit),
    },
  };
}

const ADA = {
  id: "staff-1",
  firstName: "Ada",
  lastName: "Lovelace",
  email: "ada@example.com",
  departmentId: "dept-1",
};

const DAVID = {
  id: "staff-2",
  firstName: "David",
  lastName: "Kim",
  email: "david@example.com",
  departmentId: "dept-1",
};

const REVIEWER = {
  id: "sup-1",
  firstName: "Grace",
  lastName: "Hopper",
  email: "grace@example.com",
};

function makeVersion(
  overrides: Partial<DailyReportVersionSummary> = {},
): DailyReportVersionSummary {
  return {
    id: "version-1",
    version: 1,
    accomplishments: "Auth token rotation audit",
    challenges: null,
    outstandingActivities: null,
    remarks: null,
    submittedAt: "2026-12-18T08:40:00.000Z",
    createdAt: "2026-12-17T08:00:00.000Z",
    updatedAt: "2026-12-18T08:40:00.000Z",
    ...overrides,
  };
}

function makeReview(
  overrides: Partial<DailyReportReview> = {},
): DailyReportReview {
  return {
    id: "review-1",
    dailyReportVersionId: "version-1",
    version: 1,
    reviewerId: "sup-1",
    reviewer: REVIEWER,
    decision: "approved",
    feedback: "Verified and approved.",
    reviewedAt: "2026-12-18T17:45:00.000Z",
    ...overrides,
  };
}

function makeItem(
  overrides: Partial<DailyReportListItem> = {},
): DailyReportListItem {
  return {
    id: "report-pending",
    employeeId: "staff-1",
    employee: ADA,
    reportDate: "2026-12-17",
    status: "submitted",
    createdAt: "2026-12-17T08:00:00.000Z",
    updatedAt: "2026-12-18T08:40:00.000Z",
    latestVersion: makeVersion(),
    latestReview: null,
    ...overrides,
  };
}

function makeDetail(item: DailyReportListItem): DailyReportDetail {
  const version = item.latestVersion;
  const review = item.latestReview;
  return {
    id: item.id,
    employeeId: item.employeeId,
    employee: item.employee,
    reportDate: item.reportDate,
    status: item.status,
    createdAt: item.createdAt,
    updatedAt: item.updatedAt,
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
            reviewState: review
              ? review.decision
              : item.status === "submitted"
                ? "pending"
                : "draft",
            entries: [
              {
                id: `${version.id}-entry`,
                assignmentId: "assignment-1",
                activitySummary: "Completed assigned activity.",
                createdAt: version.createdAt,
              },
            ],
            reviews: review ? [review] : [],
            attachments: [],
          },
        ]
      : [],
  };
}

type ListHandler = (
  params: ListDailyReportsParams,
) => Promise<PaginatedResult<DailyReportListItem>>;

function mockListByStatus(
  queues: Partial<
    Record<
      DailyReportStatus,
      Array<DailyReportListItem>
    >
  >,
) {
  mockedListDailyReports.mockImplementation((params: ListDailyReportsParams = {}) => {
    const status = params.status;
    const page = params.page ?? 1;
    const limit = params.limit ?? 20;
    if (!status) return Promise.resolve(paginated([], 0, limit, page));
    const items = queues[status] ?? [];
    return Promise.resolve(paginated(items, items.length, limit, page));
  });
}

const SUPERVISOR_PERMISSIONS = [
  PERMISSIONS.DAILY_REPORTS_VIEW,
  PERMISSIONS.DAILY_REPORTS_REVIEW_DEPARTMENT,
];

function setSupervisorSession(permissions: string[] = SUPERVISOR_PERMISSIONS) {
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
    permissions,
  });
}

function LocationProbe() {
  const location = useLocation();
  return (
    <output data-testid="location">
      {location.pathname}
      {location.search}
    </output>
  );
}

function probeSearch(): URLSearchParams {
  const text = screen.getByTestId("location").textContent ?? "";
  return new URLSearchParams(text.split("?")[1] ?? "");
}

function renderPending(initialEntry = "/reports/pending") {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <LocationProbe />
        <Routes>
          <Route
            path="/reports/pending"
            element={<PendingReportReviewsPage />}
          />
          <Route path="/reports" element={<div>Reports overview route</div>} />
          <Route path="/reports/:id" element={<div>Report detail route</div>} />
          <Route path="/403" element={<div>Access denied route</div>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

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

describe("PendingReportReviewsPage", () => {
  it("renders the Stitch workspace with live queue count, preview and review history", async () => {
    const pending = makeItem({
      id: "report-pending",
      latestVersion: makeVersion({
        id: "pending-v2",
        version: 2,
        accomplishments:
          "Auth token rotation audit and SOC2 key-verification verification",
        challenges: "Waiting on Platform Security sign-off for legacy CI tokens.",
        outstandingActivities: "Complete the rollback runbook review.",
        remarks: "Ready for quarter close.",
        submittedAt: "2026-12-18T08:40:00.000Z",
      }),
    });
    const approved = makeItem({
      id: "report-approved",
      reportDate: "2026-12-16",
      status: "approved",
      latestVersion: makeVersion({
        id: "approved-v1",
        accomplishments: "Production healthcheck hardening",
        submittedAt: "2026-12-16T09:00:00.000Z",
      }),
      latestReview: makeReview({
        id: "review-approved",
        dailyReportVersionId: "approved-v1",
        decision: "approved",
        feedback: "Verified and approved.",
        reviewedAt: "2026-12-18T17:45:00.000Z",
      }),
    });
    const returned = makeItem({
      id: "report-returned",
      reportDate: "2026-12-15",
      status: "changes_requested",
      latestVersion: makeVersion({
        id: "returned-v1",
        accomplishments: "Telemetry collector heap profiling",
        submittedAt: "2026-12-15T09:00:00.000Z",
      }),
      latestReview: makeReview({
        id: "review-returned",
        dailyReportVersionId: "returned-v1",
        decision: "changes_requested",
        feedback: "Attach the p99 latency chart.",
        reviewedAt: "2026-12-18T14:55:00.000Z",
      }),
    });
    mockListByStatus({
      submitted: [pending],
      approved: [approved],
      changes_requested: [returned],
      rejected: [],
    });
    mockedGetDailyReport.mockResolvedValue(makeDetail(pending));
    setSupervisorSession();
    renderPending();

    expect(
      await screen.findByRole("heading", {
        name: "Pending Report Reviews",
        level: 1,
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "Inspect submitted activity reports, review progress updates, and approve, reject, or request revisions.",
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Activity Reports Overview" }),
    ).toHaveAttribute("href", "/reports");

    expect(await screen.findByText("1 Awaiting Review")).toBeInTheDocument();
    expect(
      await screen.findByRole("heading", { name: "Review Queue" }),
    ).toBeInTheDocument();
    const queueButton = screen.getByRole("button", { name: /Ada Lovelace/ });
    expect(queueButton).toHaveAttribute("aria-pressed", "true");
    expect(
      within(queueButton).getByText(
        "Auth token rotation audit and SOC2 key-verification verification",
      ),
    ).toBeInTheDocument();
    expect(within(queueButton).getByText("Pending Review")).toBeInTheDocument();
    expect(
      within(queueButton).getByText(
        "Version 2 · Submitted Dec 18, 2026 · 08:40",
      ),
    ).toBeInTheDocument();
    expect(
      screen.queryByLabelText(/Filter queue by department/i),
    ).not.toBeInTheDocument();

    expect(
      await screen.findByRole("heading", { name: "Ada Lovelace", level: 2 }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Daily report · Dec 17, 2026 · Version 2"),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Full Report" }),
    ).toHaveAttribute("href", "/reports/report-pending");

    const preview = screen.getByRole("region", { name: "Report preview" });
    expect(
      within(preview).getByText(
        "Auth token rotation audit and SOC2 key-verification verification",
      ),
    ).toBeInTheDocument();
    expect(
      within(preview).getByText(
        "Waiting on Platform Security sign-off for legacy CI tokens.",
      ),
    ).toBeInTheDocument();
    expect(
      within(preview).getByText("Complete the rollback runbook review."),
    ).toBeInTheDocument();
    expect(
      within(preview).getByText("Ready for quarter close."),
    ).toBeInTheDocument();
    expect(screen.getByText("Reporting Date")).toBeInTheDocument();
    expect(screen.getByText("Submitted")).toBeInTheDocument();
    expect(screen.getByText("Status")).toBeInTheDocument();
    expect(screen.queryByText(/Hours Logged/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/RPT-\d+/)).not.toBeInTheDocument();

    expect(screen.getByLabelText("Reviewer Comments")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Reject" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Request Revisions" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Approve Report" }),
    ).toBeInTheDocument();

    expect(
      screen.getByRole("heading", { name: "Review History" }),
    ).toBeInTheDocument();
    const historyList = await screen.findByRole("list");
    const historyItems = within(historyList).getAllByRole("listitem");
    expect(historyItems).toHaveLength(2);
    expect(historyItems[0]).toHaveTextContent("Dec 16, 2026");
    expect(historyItems[0]).toHaveTextContent(
      "Approved by Grace Hopper · Dec 18, 2026 · 17:45",
    );
    expect(
      within(historyItems[0]).getByRole("link"),
    ).toHaveAttribute("href", "/reports/report-approved");
    expect(historyItems[1]).toHaveTextContent("Dec 15, 2026");
    expect(historyItems[1]).toHaveTextContent(
      "Changes Requested by Grace Hopper · Dec 18, 2026 · 14:55",
    );

    expect(mockedListDailyReports).toHaveBeenCalledWith({
      page: 1,
      limit: 10,
      status: "submitted",
    });
    expect(mockedListDailyReports).toHaveBeenCalledWith({
      page: 1,
      limit: 5,
      status: "approved",
    });
    expect(mockedGetDailyReport).toHaveBeenCalledWith("report-pending");
  });

  it("selects a queue report, validates feedback and submits a revision request", async () => {
    const first = makeItem({
      id: "report-1",
      latestVersion: makeVersion({
        id: "first-v1",
        accomplishments: "First report accomplishments",
      }),
    });
    const second = makeItem({
      id: "report-2",
      employeeId: "staff-2",
      employee: DAVID,
      reportDate: "2026-12-16",
      latestVersion: makeVersion({
        id: "second-v1",
        accomplishments: "Second report accomplishments",
      }),
    });
    mockListByStatus({
      submitted: [first, second],
      approved: [],
      changes_requested: [],
      rejected: [],
    });
    mockedGetDailyReport.mockImplementation(async (id) =>
      makeDetail(id === second.id ? second : first),
    );
    mockedReviewDailyReport.mockResolvedValue(makeDetail(second));
    setSupervisorSession();
    const user = userEvent.setup();
    renderPending();

    expect(
      await screen.findByRole("heading", { name: "Ada Lovelace", level: 2 }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /David Kim/ }));

    await waitFor(() =>
      expect(probeSearch().get("report")).toBe("report-2"),
    );
    expect(
      await screen.findByRole("heading", { name: "David Kim", level: 2 }),
    ).toBeInTheDocument();
    expect(
      within(screen.getByRole("region", { name: "Report preview" })).getByText(
        "Second report accomplishments",
      ),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Reject" }));
    expect(
      screen.getByRole("alert"),
    ).toHaveTextContent("Feedback is required when rejecting a report.");
    expect(mockedReviewDailyReport).not.toHaveBeenCalled();

    await user.click(
      screen.getByRole("button", { name: "Request Revisions" }),
    );
    expect(
      screen.getByRole("alert"),
    ).toHaveTextContent("Feedback is required when requesting revisions.");
    expect(mockedReviewDailyReport).not.toHaveBeenCalled();

    await user.type(
      screen.getByLabelText("Reviewer Comments"),
      "Please include the p99 latency chart.",
    );
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    await user.click(
      screen.getByRole("button", { name: "Request Revisions" }),
    );

    await waitFor(() =>
      expect(mockedReviewDailyReport).toHaveBeenCalledWith("report-2", {
        decision: "changes_requested",
        feedback: "Please include the p99 latency chart.",
      }),
    );
    expect(mockedToast.success).toHaveBeenCalledWith(
      "Changes requested on daily report",
    );
    await waitFor(() =>
      expect(probeSearch().get("report")).toBe("report-1"),
    );
  });

  it("records approval without requiring feedback and handles server errors", async () => {
    const pending = makeItem();
    mockListByStatus({
      submitted: [pending],
      approved: [],
      changes_requested: [],
      rejected: [],
    });
    mockedGetDailyReport.mockResolvedValue(makeDetail(pending));
    mockedReviewDailyReport.mockResolvedValue(makeDetail(pending));
    setSupervisorSession();
    const user = userEvent.setup();
    renderPending();

    expect(
      await screen.findByRole("heading", { name: "Ada Lovelace", level: 2 }),
    ).toBeInTheDocument();
    await user.type(
      screen.getByLabelText("Reviewer Comments"),
      "Excellent work.",
    );
    await user.click(
      screen.getByRole("button", { name: "Approve Report" }),
    );

    await waitFor(() =>
      expect(mockedReviewDailyReport).toHaveBeenCalledWith(
        "report-pending",
        {
          decision: "approved",
          feedback: "Excellent work.",
        },
      ),
    );
    expect(mockedToast.success).toHaveBeenCalledWith(
      "Daily report approved",
    );
  });

  it("surfaces server errors without clearing the reviewer feedback", async () => {
    const pending = makeItem();
    mockListByStatus({
      submitted: [pending],
      approved: [],
      changes_requested: [],
      rejected: [],
    });
    mockedGetDailyReport.mockResolvedValue(makeDetail(pending));
    mockedReviewDailyReport.mockRejectedValue(
      new Error("This report was already reviewed."),
    );
    setSupervisorSession();
    const user = userEvent.setup();
    renderPending();

    expect(
      await screen.findByRole("heading", { name: "Ada Lovelace", level: 2 }),
    ).toBeInTheDocument();
    await user.type(
      screen.getByLabelText("Reviewer Comments"),
      "Missing supporting documents.",
    );
    await user.click(screen.getByRole("button", { name: "Reject" }));

    await waitFor(() =>
      expect(mockedToast.error).toHaveBeenCalledWith(
        "This report was already reviewed.",
      ),
    );
    expect(screen.getByLabelText("Reviewer Comments")).toHaveValue(
      "Missing supporting documents.",
    );
    expect(mockedToast.success).not.toHaveBeenCalled();
    expect(probeSearch().get("report")).toBeNull();
  });

  it("restores queue pagination from the URL and resets the selection when paging", async () => {
    const first = makeItem({
      id: "report-1",
      latestVersion: makeVersion({
        id: "first-v1",
        accomplishments: "First page report",
      }),
    });
    const second = makeItem({
      id: "report-2",
      reportDate: "2026-12-16",
      latestVersion: makeVersion({
        id: "second-v1",
        accomplishments: "Second page report",
      }),
    });
    mockedListDailyReports.mockImplementation((params: ListDailyReportsParams = {}) => {
      if (params.status !== "submitted") {
        return Promise.resolve(paginated([], 0, params.limit ?? 20, params.page ?? 1));
      }
      const page = params.page ?? 1;
      const items = page === 2 ? [second] : [first];
      return Promise.resolve(paginated(items, 12, 10, page));
    });
    mockedGetDailyReport.mockImplementation(async (id) =>
      makeDetail(id === second.id ? second : first),
    );
    setSupervisorSession();
    const user = userEvent.setup();
    renderPending("/reports/pending?page=2&report=report-2");

    await waitFor(() =>
      expect(mockedListDailyReports).toHaveBeenCalledWith({
        page: 2,
        limit: 10,
        status: "submitted",
      }),
    );
    await waitFor(() =>
      expect(
        within(
          screen.getByRole("region", { name: "Report preview" }),
        ).getByText("Second page report"),
      ).toBeInTheDocument(),
    );
    expect(screen.getByText("Page 2 of 2")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Next" }),
    ).toBeDisabled();

    await user.click(screen.getByRole("button", { name: "Previous" }));

    await waitFor(() =>
      expect(mockedListDailyReports).toHaveBeenLastCalledWith({
        page: 1,
        limit: 10,
        status: "submitted",
      }),
    );
    expect(probeSearch().get("page")).toBeNull();
    expect(probeSearch().get("report")).toBeNull();
    await waitFor(() =>
      expect(
        within(
          screen.getByRole("region", { name: "Report preview" }),
        ).getByText("First page report"),
      ).toBeInTheDocument(),
    );
    expect(screen.getByText("Page 1 of 2")).toBeInTheDocument();
  });

  it("shows a retryable queue error and truthful empty states", async () => {
    let failQueue = true;
    mockedListDailyReports.mockImplementation((params: ListDailyReportsParams = {}) => {
      if (params.status === "submitted") {
        if (failQueue) {
          failQueue = false;
          return Promise.reject(new Error("Queue unavailable"));
        }
        return Promise.resolve(paginated([], 0, 10, 1));
      }
      return Promise.resolve(paginated([], 0, params.limit ?? 20, 1));
    });
    setSupervisorSession();
    const user = userEvent.setup();
    renderPending();

    expect(
      await screen.findByRole("heading", {
        name: "Unable to load review queue",
      }),
    ).toBeInTheDocument();
    expect(screen.getAllByText("Queue unavailable")).toHaveLength(2);

    await user.click(screen.getByRole("button", { name: "Try again" }));

    expect(
      await screen.findByRole("heading", {
        name: "No reports awaiting review",
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "All pending activity reports in your review scope have been reviewed.",
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "No report selected" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "No reviewed reports yet. Decisions you record will appear here.",
      ),
    ).toBeInTheDocument();
    expect(mockedGetDailyReport).not.toHaveBeenCalled();
  });

  it("shows a retryable preview error when the selected report detail fails", async () => {
    const pending = makeItem();
    mockListByStatus({
      submitted: [pending],
      approved: [],
      changes_requested: [],
      rejected: [],
    });
    mockedGetDailyReport
      .mockRejectedValueOnce(new Error("Preview unavailable"))
      .mockResolvedValueOnce(makeDetail(pending));
    setSupervisorSession();
    const user = userEvent.setup();
    renderPending();

    expect(
      await screen.findByRole("heading", {
        name: "Unable to load report preview",
      }),
    ).toBeInTheDocument();
    expect(screen.getByText("Preview unavailable")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Try again" }));

    expect(
      await screen.findByRole("heading", { name: "Ada Lovelace", level: 2 }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Approve Report" }),
    ).toBeInTheDocument();
  });

  it("redirects users without daily report review permission", async () => {
    setSupervisorSession([PERMISSIONS.DAILY_REPORTS_SUBMIT]);
    renderPending();

    expect(
      await screen.findByText("Access denied route"),
    ).toBeInTheDocument();
    expect(mockedListDailyReports).not.toHaveBeenCalled();
    expect(mockedGetDailyReport).not.toHaveBeenCalled();
  });
});
