import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import {
  listDailyReports,
  type ListDailyReportsParams,
} from "@/features/reports/api";
import { MyReportsPage } from "@/features/reports/MyReportsPage";
import type {
  DailyReportListItem,
  DailyReportReview,
  DailyReportVersionSummary,
  DailyReportStatus,
  PaginatedResult,
} from "@/lib/api/types";
import { PERMISSIONS } from "@/lib/permissions";
import { formatDate, toDateInputValue } from "@/lib/utils";
import { useAuthStore } from "@/stores/auth-store";

vi.mock("@/features/reports/api", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/features/reports/api")>();
  return {
    ...actual,
    listDailyReports: vi.fn(),
  };
});

const mockedListDailyReports = vi.mocked(listDailyReports);
const originalAuthState = useAuthStore.getState();

const STATUS_COUNTS: Record<DailyReportStatus, number> = {
  draft: 1,
  submitted: 2,
  approved: 2,
  changes_requested: 1,
  rejected: 0,
};
const TOTAL_COUNT = 6;

function paginated<T>(
  items: T[],
  total = items.length,
  limit = 20,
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

function makeVersion(
  overrides: Partial<DailyReportVersionSummary> = {},
): DailyReportVersionSummary {
  return {
    id: "version-1",
    version: 1,
    accomplishments:
      "API Gateway rate-limit Redis cluster benchmarks & failover test",
    challenges: null,
    outstandingActivities: null,
    remarks: null,
    submittedAt: null,
    createdAt: "2026-12-19T09:00:00.000Z",
    updatedAt: "2026-12-19T09:00:00.000Z",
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
    reviewer: {
      id: "sup-1",
      firstName: "Grace",
      lastName: "Hopper",
      email: "grace@example.com",
    },
    decision: "changes_requested",
    feedback: "Attach benchmark latency p99 chart before approval.",
    reviewedAt: "2026-12-19T12:00:00.000Z",
    ...overrides,
  };
}

function makeReport(
  overrides: Partial<DailyReportListItem> = {},
): DailyReportListItem {
  const id = overrides.id ?? "report-1";
  return {
    id,
    employeeId: "staff-1",
    employee: {
      id: "staff-1",
      firstName: "Ada",
      lastName: "Lovelace",
      email: "ada@example.com",
      departmentId: "dept-1",
    },
    reportDate: "2026-12-19",
    status: "draft",
    createdAt: "2026-12-19T09:00:00.000Z",
    updatedAt: "2026-12-19T09:00:00.000Z",
    latestVersion: makeVersion({ id: `${id}-v1` }),
    latestReview: null,
    ...overrides,
  };
}

type ListHandler = (
  params: ListDailyReportsParams,
) => Promise<PaginatedResult<DailyReportListItem>>;

/** Serves the six live tab/KPI count queries (limit=1) with fixed totals. */
function mockReportLists(mainHandler: ListHandler) {
  mockedListDailyReports.mockImplementation(
    (params: ListDailyReportsParams = {}) => {
      if (params.limit === 1) {
        const total = params.status
          ? (STATUS_COUNTS[params.status] ?? 0)
          : TOTAL_COUNT;
        return Promise.resolve(paginated([], total, 1, 1));
      }
      return mainHandler(params);
    },
  );
}

function setStaffSession(permissions: string[]) {
  useAuthStore.setState({
    status: "authenticated",
    user: {
      id: "staff-1",
      firstName: "Ada",
      lastName: "Lovelace",
      email: "ada@example.com",
      role: "staff",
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

function renderMyReports(initialEntry = "/reports/my") {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <LocationProbe />
        <Routes>
          <Route path="/reports/my" element={<MyReportsPage />} />
          <Route path="/reports/new" element={<div>New report route</div>} />
          <Route
            path="/reports/:id/edit"
            element={<div>Edit report route</div>}
          />
          <Route
            path="/reports/:id"
            element={<div>Report detail route</div>}
          />
          <Route path="/403" element={<div>Access denied route</div>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

function rowFor(summary: string): HTMLElement {
  const row = screen.getByText(summary).closest("tr");
  if (!row) throw new Error(`No report row found for ${summary}`);
  return row as HTMLElement;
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

describe("MyReportsPage", () => {
  it("renders the Stitch header, live totals, status tabs, real report rows and actions", async () => {
    const draft = makeReport({
      id: "report-draft",
      reportDate: "2026-12-19",
      status: "draft",
      latestVersion: makeVersion({
        id: "draft-v1",
        version: 1,
        accomplishments:
          "API Gateway rate-limit Redis cluster benchmarks & failover test",
      }),
    });
    const returned = makeReport({
      id: "report-returned",
      reportDate: "2026-12-18",
      status: "changes_requested",
      latestVersion: makeVersion({
        id: "returned-v2",
        version: 2,
        accomplishments:
          "Telemetry collector heap profiling and memory patch PR #442",
      }),
      latestReview: makeReview({
        id: "review-1",
        dailyReportVersionId: "returned-v2",
        version: 2,
      }),
    });
    const pending = makeReport({
      id: "report-pending",
      reportDate: "2026-12-17",
      status: "submitted",
      latestVersion: makeVersion({
        id: "pending-v1",
        accomplishments: "Auth token rotation audit",
      }),
    });
    const approvedWithFeedback = makeReport({
      id: "report-approved-feedback",
      reportDate: "2026-12-16",
      status: "approved",
      latestVersion: makeVersion({
        id: "approved-feedback-v1",
        accomplishments: "Production healthcheck endpoint hardening",
      }),
      latestReview: makeReview({
        id: "review-2",
        dailyReportVersionId: "approved-feedback-v1",
        decision: "approved",
        feedback: "Verified and approved.",
      }),
    });
    const approvedQuiet = makeReport({
      id: "report-approved-quiet",
      reportDate: "2026-12-15",
      status: "approved",
      latestVersion: makeVersion({
        id: "approved-quiet-v1",
        accomplishments: "Database connection pool tuning",
      }),
      latestReview: makeReview({
        id: "review-3",
        dailyReportVersionId: "approved-quiet-v1",
        decision: "approved",
        feedback: null,
      }),
    });
    const rejected = makeReport({
      id: "report-rejected",
      reportDate: "2026-12-14",
      status: "rejected",
      latestVersion: makeVersion({
        id: "rejected-v1",
        accomplishments: "Incident postmortem follow-up actions",
      }),
      latestReview: makeReview({
        id: "review-4",
        dailyReportVersionId: "rejected-v1",
        decision: "rejected",
        feedback: "Missing supporting documents.",
      }),
    });
    mockReportLists(async () =>
      paginated(
        [
          draft,
          returned,
          pending,
          approvedWithFeedback,
          approvedQuiet,
          rejected,
        ],
        TOTAL_COUNT,
        20,
      ),
    );
    setStaffSession([
      PERMISSIONS.DAILY_REPORTS_SUBMIT,
      PERMISSIONS.DAILY_REPORTS_VIEW,
    ]);
    renderMyReports();

    expect(
      await screen.findByRole("heading", { name: "My Reports", level: 1 }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "Track your submitted daily activity reports, resume drafts, and address returned reports with reviewer feedback.",
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Create New Report" }),
    ).toHaveAttribute("href", "/reports/new");

    const metrics = screen.getByRole("region", {
      name: "Personal report metrics",
    });
    expect(await within(metrics).findByText("6")).toBeInTheDocument();
    for (const label of [
      "Total Reports",
      "Drafts",
      "Changes Requested",
      "Pending Review",
    ]) {
      expect(within(metrics).getByText(label)).toBeInTheDocument();
    }
    expect(within(metrics).getByText("2")).toBeInTheDocument();
    expect(within(metrics).getByText("Ready to complete")).toBeInTheDocument();
    expect(
      within(metrics).getByText("Needs your attention"),
    ).toBeInTheDocument();
    expect(
      within(metrics).getByText("Awaiting supervisor review"),
    ).toBeInTheDocument();
    expect(within(metrics).queryByText("Approval Rate")).not.toBeInTheDocument();
    expect(within(metrics).queryByText("This month")).not.toBeInTheDocument();

    expect(
      await screen.findByRole("tab", { name: "All (6)" }),
    ).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tab", { name: "Drafts (1)" })).toBeInTheDocument();
    expect(
      screen.getByRole("tab", { name: "Pending Review (2)" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("tab", { name: "Approved (2)" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("tab", { name: "Changes Requested (1)" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("tab", { name: "Rejected (0)" }),
    ).toBeInTheDocument();
    expect(screen.queryByLabelText(/search report/i)).not.toBeInTheDocument();

    expect(
      await screen.findByText(
        "API Gateway rate-limit Redis cluster benchmarks & failover test",
      ),
    ).toBeInTheDocument();
    expect(screen.getByText("6 daily reports found.")).toBeInTheDocument();
    expect(screen.queryByText(/RPT-\d+/)).not.toBeInTheDocument();

    const draftRow = rowFor(
      "API Gateway rate-limit Redis cluster benchmarks & failover test",
    );
    expect(within(draftRow).getByText("Version 1")).toBeInTheDocument();
    expect(within(draftRow).getByText("Draft")).toBeInTheDocument();
    expect(
      within(draftRow).getByText(formatDate("2026-12-19")),
    ).toBeInTheDocument();
    expect(within(draftRow).getByText("Not yet submitted")).toBeInTheDocument();
    expect(
      within(draftRow).getByRole("link", {
        name: `Edit draft report for ${formatDate("2026-12-19")}`,
      }),
    ).toHaveAttribute("href", "/reports/report-draft/edit");
    expect(
      within(draftRow).getByRole("link", {
        name: `View details for report on ${formatDate("2026-12-19")}`,
      }),
    ).toHaveAttribute("href", "/reports/report-draft");

    const returnedRow = rowFor(
      "Telemetry collector heap profiling and memory patch PR #442",
    );
    expect(
      within(returnedRow).getByText("Changes Requested"),
    ).toBeInTheDocument();
    expect(
      within(returnedRow).getByText(
        "Grace Hopper: Attach benchmark latency p99 chart before approval.",
      ),
    ).toBeInTheDocument();
    expect(
      within(returnedRow).getByTitle(
        "Grace Hopper: Attach benchmark latency p99 chart before approval.",
      ),
    ).toBeInTheDocument();
    expect(
      within(returnedRow).queryByRole("link", { name: /^Edit / }),
    ).not.toBeInTheDocument();
    expect(
      within(returnedRow).getByRole("link", {
        name: `View details for report on ${formatDate("2026-12-18")}`,
      }),
    ).toHaveAttribute("href", "/reports/report-returned");

    const pendingRow = rowFor("Auth token rotation audit");
    expect(within(pendingRow).getByText("Pending Review")).toBeInTheDocument();
    expect(within(pendingRow).getByText("Awaiting review")).toBeInTheDocument();

    const approvedFeedbackRow = rowFor(
      "Production healthcheck endpoint hardening",
    );
    expect(
      within(approvedFeedbackRow).getByText(
        "Grace Hopper: Verified and approved.",
      ),
    ).toBeInTheDocument();
    expect(
      within(approvedFeedbackRow).queryByRole("link", { name: /^Edit / }),
    ).not.toBeInTheDocument();

    const approvedQuietRow = rowFor("Database connection pool tuning");
    expect(
      within(approvedQuietRow).getByText("Grace Hopper: Approved"),
    ).toBeInTheDocument();

    const rejectedRow = rowFor("Incident postmortem follow-up actions");
    expect(within(rejectedRow).getByText("Rejected")).toBeInTheDocument();
    expect(
      within(rejectedRow).getByText("Grace Hopper: Missing supporting documents."),
    ).toBeInTheDocument();

    expect(mockedListDailyReports).toHaveBeenCalledWith({
      page: 1,
      limit: 20,
    });
  });

  it("redirects users without daily report submission permission", async () => {
    setStaffSession([PERMISSIONS.DAILY_REPORTS_VIEW]);
    renderMyReports();

    expect(
      await screen.findByText("Access denied route"),
    ).toBeInTheDocument();
    expect(mockedListDailyReports).not.toHaveBeenCalled();
  });

  it("restores URL filters, resets the page on changes and clears all filters", async () => {
    mockReportLists(async (params) =>
      paginated([], 0, params.limit ?? 20, params.page ?? 1),
    );
    setStaffSession([PERMISSIONS.DAILY_REPORTS_SUBMIT]);
    const user = userEvent.setup();
    renderMyReports(
      "/reports/my?page=2&status=submitted&reportDate=2026-12-17",
    );

    await waitFor(() =>
      expect(mockedListDailyReports).toHaveBeenCalledWith({
        page: 2,
        limit: 20,
        status: "submitted",
        reportDateFrom: "2026-12-17",
        reportDateTo: "2026-12-17",
      }),
    );
    const dateInput = screen.getByLabelText("Filter by reporting date");
    expect(dateInput).toHaveValue("2026-12-17");
    expect(dateInput).toHaveAttribute("max", toDateInputValue());
    expect(
      await screen.findByRole("tab", { name: "Pending Review (2)" }),
    ).toHaveAttribute("aria-selected", "true");
    expect(
      screen.getByRole("button", { name: "Reset Filters" }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("tab", { name: "Drafts (1)" }));

    await waitFor(() =>
      expect(mockedListDailyReports).toHaveBeenLastCalledWith({
        page: 1,
        limit: 20,
        status: "draft",
        reportDateFrom: "2026-12-17",
        reportDateTo: "2026-12-17",
      }),
    );
    expect(probeSearch().get("status")).toBe("draft");
    expect(probeSearch().get("reportDate")).toBe("2026-12-17");
    expect(probeSearch().get("page")).toBe("1");

    fireEvent.change(dateInput, { target: { value: "2026-12-18" } });

    await waitFor(() =>
      expect(mockedListDailyReports).toHaveBeenLastCalledWith({
        page: 1,
        limit: 20,
        status: "draft",
        reportDateFrom: "2026-12-18",
        reportDateTo: "2026-12-18",
      }),
    );
    expect(probeSearch().get("reportDate")).toBe("2026-12-18");

    await user.click(screen.getByRole("button", { name: "Reset Filters" }));

    await waitFor(() =>
      expect(mockedListDailyReports).toHaveBeenLastCalledWith({
        page: 1,
        limit: 20,
      }),
    );
    expect(probeSearch().toString()).toBe("");
    expect(screen.getByLabelText("Filter by reporting date")).toHaveValue("");
    expect(
      await screen.findByRole("tab", { name: "All (6)" }),
    ).toHaveAttribute("aria-selected", "true");
    expect(
      screen.queryByRole("button", { name: "Reset Filters" }),
    ).not.toBeInTheDocument();
    expect(screen.getByText("0 daily reports found.")).toBeInTheDocument();
  });

  it("advances pagination and keeps the current filters", async () => {
    const firstPageReport = makeReport({
      id: "report-1",
      latestVersion: makeVersion({
        accomplishments: "First page report summary",
      }),
    });
    const secondPageReport = makeReport({
      id: "report-2",
      latestVersion: makeVersion({
        accomplishments: "Second page report summary",
      }),
    });
    mockReportLists(async (params) =>
      params.page === 2
        ? paginated([secondPageReport], 22, 20, 2)
        : paginated([firstPageReport], 22, 20, 1),
    );
    setStaffSession([PERMISSIONS.DAILY_REPORTS_SUBMIT]);
    const user = userEvent.setup();
    renderMyReports();

    expect(
      await screen.findByText("First page report summary"),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("navigation", { name: "Pagination" }),
    ).toHaveTextContent("Showing 1–20 of 22 daily reports");

    await user.click(screen.getByRole("button", { name: "Next page" }));

    await waitFor(() =>
      expect(mockedListDailyReports).toHaveBeenLastCalledWith({
        page: 2,
        limit: 20,
      }),
    );
    expect(
      await screen.findByText("Second page report summary"),
    ).toBeInTheDocument();
    expect(
      await screen.findByRole("navigation", { name: "Pagination" }),
    ).toHaveTextContent("Showing 21–22 of 22 daily reports");
  });

  it("shows a retryable load error and truthful unfiltered and filtered empty states", async () => {
    let shouldFail = true;
    mockReportLists(async () => {
      if (shouldFail) {
        shouldFail = false;
        throw new Error("Reports unavailable");
      }
      return paginated([], 0, 20);
    });
    setStaffSession([PERMISSIONS.DAILY_REPORTS_SUBMIT]);
    const user = userEvent.setup();
    renderMyReports();

    expect(
      await screen.findByRole("heading", {
        name: "Unable to load your reports",
      }),
    ).toBeInTheDocument();
    expect(screen.getByText("Reports unavailable")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Try again" }));

    expect(
      await screen.findByText("You have not created any daily reports yet"),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "Create a daily report to record accomplishments, challenges and assignment activity.",
      ),
    ).toBeInTheDocument();
    expect(
      screen.getAllByRole("link", { name: "Create New Report" }),
    ).toHaveLength(2);

    await user.click(screen.getByRole("tab", { name: "Drafts (1)" }));

    expect(
      await screen.findByText("No reports match these filters"),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "Adjust the status tab or reporting date, or reset the filters.",
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Reset Filters" }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Clear filters" }));

    await waitFor(() =>
      expect(mockedListDailyReports).toHaveBeenLastCalledWith({
        page: 1,
        limit: 20,
      }),
    );
    expect(
      await screen.findByText("You have not created any daily reports yet"),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Reset Filters" }),
    ).not.toBeInTheDocument();
  });

  it("falls back truthfully when a report has no version yet", async () => {
    mockReportLists(async () =>
      paginated(
        [
          makeReport({
            id: "report-empty",
            status: "draft",
            latestVersion: null,
            latestReview: null,
          }),
        ],
        1,
        20,
      ),
    );
    setStaffSession([PERMISSIONS.DAILY_REPORTS_SUBMIT]);
    renderMyReports();

    expect(
      await screen.findByText("Daily report"),
    ).toBeInTheDocument();
    expect(
      screen.getByText("No accomplishments recorded yet."),
    ).toBeInTheDocument();
    expect(screen.getByText("Not yet submitted")).toBeInTheDocument();
  });
});
