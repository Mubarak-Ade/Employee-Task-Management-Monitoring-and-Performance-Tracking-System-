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
import { listEmployees } from "@/features/employees/api";
import { AllActivityReportsPage } from "@/features/reports/AllActivityReportsPage";
import type {
  DailyReportListItem,
  DailyReportReview,
  DailyReportVersionSummary,
  PaginatedResult,
  UserRecord,
} from "@/lib/api/types";
import { PERMISSIONS } from "@/lib/permissions";
import {
  formatDate,
  formatDateTime,
  toDateInputValue,
} from "@/lib/utils";
import { useAuthStore } from "@/stores/auth-store";

vi.mock("@/features/reports/api", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/features/reports/api")>();
  return {
    ...actual,
    listDailyReports: vi.fn(),
  };
});

vi.mock("@/features/employees/api", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/features/employees/api")>();
  return {
    ...actual,
    listEmployees: vi.fn(),
  };
});

const mockedListDailyReports = vi.mocked(listDailyReports);
const mockedListEmployees = vi.mocked(listEmployees);
const originalAuthState = useAuthStore.getState();
const originalMatchMedia = window.matchMedia;
const SUPERVISOR_PERMISSIONS = [
  PERMISSIONS.DAILY_REPORTS_VIEW,
  PERMISSIONS.DAILY_REPORTS_REVIEW_DEPARTMENT,
  PERMISSIONS.EMPLOYEES_VIEW_DEPARTMENT,
];

function makeEmployee(overrides: Partial<UserRecord> & Pick<UserRecord, "id" | "firstName" | "lastName" | "email" | "role">): UserRecord {
  return {
    departmentId: "dept-1",
    isActive: true,
    hasPassword: true,
    invitationPending: false,
    invitationExpiresAt: null,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

const SUPERVISOR: UserRecord = makeEmployee({
  id: "sup-1",
  firstName: "Grace",
  lastName: "Hopper",
  email: "grace@example.com",
  role: "supervisor",
});

const EMPLOYEES: UserRecord[] = [
  makeEmployee({
    id: "staff-2",
    firstName: "David",
    lastName: "Kim",
    email: "david@example.com",
    role: "staff",
  }),
  makeEmployee({
    id: "staff-3",
    firstName: "Nadia",
    lastName: "Patel",
    email: "nadia@example.com",
    role: "staff",
  }),
];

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
      "Completed Q1 production access audit scripts across service accounts",
    challenges: null,
    outstandingActivities: null,
    remarks: null,
    submittedAt: "2026-12-19T09:15:00.000Z",
    createdAt: "2026-12-19T08:00:00.000Z",
    updatedAt: "2026-12-19T09:15:00.000Z",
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
    decision: "approved",
    feedback: "Verified and approved.",
    reviewedAt: "2026-12-20T11:30:00.000Z",
    ...overrides,
  };
}

function makeReport(
  overrides: Partial<DailyReportListItem> = {},
): DailyReportListItem {
  const id = overrides.id ?? "report-1";
  const employee = {
    id: "staff-2",
    firstName: "David",
    lastName: "Kim",
    email: "david@example.com",
    departmentId: "dept-1",
  };
  const resolvedEmployee = overrides.employee ?? employee;
  return {
    id,
    employeeId: overrides.employeeId ?? resolvedEmployee.id,
    employee: resolvedEmployee,
    reportDate: "2026-12-19",
    status: "approved",
    createdAt: "2026-12-19T08:00:00.000Z",
    updatedAt: "2026-12-20T11:30:00.000Z",
    latestVersion: makeVersion({ id: `${id}-v1` }),
    latestReview: makeReview({ dailyReportVersionId: `${id}-v1` }),
    ...overrides,
  };
}

function setSupervisorSession(permissions: string[] = SUPERVISOR_PERMISSIONS) {
  useAuthStore.setState({
    status: "authenticated",
    user: SUPERVISOR,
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

function renderAllReports(initialEntry = "/reports/all") {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <LocationProbe />
        <Routes>
          <Route path="/reports/all" element={<AllActivityReportsPage />} />
          <Route path="/reports/:id" element={<div>Report detail route</div>} />
          <Route path="/reports" element={<div>Reports overview route</div>} />
          <Route
            path="/employees/:id"
            element={<div>Employee detail route</div>}
          />
          <Route path="/403" element={<div>Access denied route</div>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

function containsText(text: string) {
  return (content: string) => content.includes(text);
}

function rowFor(summary: string): HTMLElement {
  const row = screen.getByText(containsText(summary)).closest("tr");
  if (!row) throw new Error(`No report row found for ${summary}`);
  return row as HTMLElement;
}

function findTextFragment(text: string) {
  return screen.findByText(containsText(text));
}

beforeEach(() => {
  vi.clearAllMocks();
  mockedListEmployees.mockResolvedValue(paginated(EMPLOYEES, 2, 100, 1));
});

afterEach(() => {
  cleanup();
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    configurable: true,
    value: originalMatchMedia,
  });
  useAuthStore.setState({
    status: originalAuthState.status,
    user: originalAuthState.user,
    permissions: originalAuthState.permissions,
  });
});

describe("AllActivityReportsPage", () => {
  it("renders the Stitch header, filters, report table, reviewer states and actions", async () => {
    const approved = makeReport({
      id: "report-approved",
      reportDate: "2026-12-19",
      status: "approved",
      latestVersion: makeVersion({
        id: "approved-v2",
        version: 2,
        accomplishments:
          "Completed Q1 production access audit scripts across 14 service accounts",
      }),
      latestReview: makeReview({
        id: "review-approved",
        dailyReportVersionId: "approved-v2",
        version: 2,
        reviewedAt: "2026-12-20T11:30:00.000Z",
      }),
    });
    const pending = makeReport({
      id: "report-pending",
      employeeId: "staff-3",
      employee: {
        id: "staff-3",
        firstName: "Nadia",
        lastName: "Patel",
        email: "nadia@example.com",
        departmentId: "dept-1",
      },
      reportDate: "2026-12-18",
      status: "submitted",
      latestVersion: makeVersion({
        id: "pending-v1",
        accomplishments: "Finished security compliance review",
        submittedAt: "2026-12-18T10:05:00.000Z",
      }),
      latestReview: null,
    });
    const draft = makeReport({
      id: "report-draft",
      reportDate: "2026-12-17",
      status: "draft",
      latestVersion: makeVersion({
        id: "draft-v1",
        accomplishments: "Cluster capacity planning notes",
        submittedAt: null,
      }),
      latestReview: null,
    });
    mockedListDailyReports.mockResolvedValue(
      paginated([approved, pending, draft], 3, 20, 1),
    );
    setSupervisorSession();
    renderAllReports();

    expect(
      await screen.findByRole("heading", {
        name: "All Activity Reports",
        level: 1,
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "Filter and inspect employee activity submissions and reviewer sign-offs across reporting dates.",
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Activity Reports Overview" }),
    ).toHaveAttribute("href", "/reports");
    const pendingButton = screen.getByRole("button", {
      name: "Filter Pending",
    });
    expect(pendingButton).toHaveAttribute("aria-pressed", "false");
    expect(
      screen.getByRole("region", { name: "Activity report filters" }),
    ).toBeInTheDocument();
    expect(screen.queryByLabelText(/search/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Reporting Period/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/RPT-\d+/)).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Reset Filters" }),
    ).toBeDisabled();

    expect(
      await screen.findByRole("columnheader", { name: "Employee & Report" }),
    ).toBeInTheDocument();
    for (const header of [
      "Reporting Date",
      "Submitted",
      "Status",
      "Reviewer",
      "Actions",
    ]) {
      expect(
        screen.getByRole("columnheader", { name: header }),
      ).toBeInTheDocument();
    }
    expect(
      screen.getByText("3 activity reports found."),
    ).toBeInTheDocument();

    const approvedRow = rowFor(
      "Completed Q1 production access audit scripts across 14 service accounts",
    );
    expect(
      within(approvedRow).getByText(
        "Version 2 · Completed Q1 production access audit scripts across 14 service accounts",
      ),
    ).toBeInTheDocument();
    expect(
      within(approvedRow).getByRole("link", { name: "David Kim" }),
    ).toHaveAttribute("href", "/employees/staff-2");
    expect(
      within(approvedRow).getByText(formatDate("2026-12-19")),
    ).toBeInTheDocument();
    expect(
      within(approvedRow).getByText(
        formatDateTime("2026-12-19T09:15:00.000Z"),
      ),
    ).toBeInTheDocument();
    expect(within(approvedRow).getByText("Approved")).toBeInTheDocument();
    expect(within(approvedRow).getByText("Grace Hopper")).toBeInTheDocument();
    expect(
      within(approvedRow).getByText(formatDate("2026-12-20T11:30:00.000Z")),
    ).toBeInTheDocument();
    const detailsLink = within(approvedRow).getByRole("link", {
      name: `Open details for David Kim report on ${formatDate("2026-12-19")}`,
    });
    expect(detailsLink).toHaveAttribute("href", "/reports/report-approved");
    expect(detailsLink).toHaveTextContent("Open Details");

    const pendingRow = rowFor("Finished security compliance review");
    expect(within(pendingRow).getByText("Pending Review")).toBeInTheDocument();
    expect(within(pendingRow).getByText("Awaiting review")).toBeInTheDocument();
    expect(
      within(pendingRow).getByRole("link", { name: "Nadia Patel" }),
    ).toHaveAttribute("href", "/employees/staff-3");

    const draftRow = rowFor("Cluster capacity planning notes");
    expect(within(draftRow).getByText("Draft")).toBeInTheDocument();
    expect(within(draftRow).getByText("Not submitted")).toBeInTheDocument();
    expect(within(draftRow).getByText("Not yet submitted")).toBeInTheDocument();
  });

  it("applies the Filter Pending quick filter, resets page and clears filters", async () => {
    mockedListDailyReports.mockImplementation(async (params = {}) =>
      paginated(
        params.status === "submitted"
          ? [
              makeReport({
                id: "report-pending",
                status: "submitted",
                latestReview: null,
              }),
            ]
          : [makeReport()],
        1,
        20,
        params.page ?? 1,
      ),
    );
    setSupervisorSession();
    const user = userEvent.setup();
    renderAllReports("/reports/all?page=2&employeeId=staff-2");

    await findTextFragment(
      "Completed Q1 production access audit scripts across service accounts",
    );
    expect(mockedListDailyReports).toHaveBeenLastCalledWith({
      page: 2,
      limit: 20,
      employeeId: "staff-2",
    });

    await user.click(
      screen.getByRole("button", { name: "Filter Pending" }),
    );
    await waitFor(() => {
      expect(probeSearch().get("status")).toBe("submitted");
    });
    expect(probeSearch().get("page")).toBe("1");
    expect(probeSearch().get("employeeId")).toBe("staff-2");
    expect(
      screen.getByRole("button", { name: "Filter Pending" }),
    ).toHaveAttribute("aria-pressed", "true");
    await waitFor(() => {
      expect(mockedListDailyReports).toHaveBeenLastCalledWith({
        page: 1,
        limit: 20,
        employeeId: "staff-2",
        status: "submitted",
      });
    });
    expect(
      await screen.findByText("1 activity report found with current filters."),
    ).toBeInTheDocument();

    const resetButtons = screen.getAllByRole("button", {
      name: "Reset Filters",
    });
    await user.click(resetButtons[0]!);
    await waitFor(() => {
      expect(probeSearch().toString()).toBe("");
    });
    expect(
      screen.getByRole("button", { name: "Reset Filters" }),
    ).toBeDisabled();
    await waitFor(() => {
      expect(mockedListDailyReports).toHaveBeenLastCalledWith({
        page: 1,
        limit: 20,
      });
    });
  });

  it("syncs employee, date and status filters to the URL and resets page to 1", async () => {
    mockedListDailyReports.mockResolvedValue(paginated([makeReport()], 1));
    setSupervisorSession();
    const user = userEvent.setup();
    renderAllReports("/reports/all?page=2");

    await findTextFragment(
      "Completed Q1 production access audit scripts across service accounts",
    );
    const employeeSelect = screen.getByLabelText("Employee");
    await waitFor(() =>
      expect(
        within(employeeSelect).getByRole("option", {
          name: "David Kim · david@example.com",
        }),
      ).toBeInTheDocument(),
    );
    expect(
      within(employeeSelect).getByRole("option", { name: "All Employees" }),
    ).toBeInTheDocument();
    await user.selectOptions(employeeSelect, "staff-2");
    await waitFor(() =>
      expect(probeSearch().get("employeeId")).toBe("staff-2"),
    );
    expect(probeSearch().get("page")).toBe("1");

    const fromInput = screen.getByLabelText("From Date") as HTMLInputElement;
    const toInput = screen.getByLabelText("To Date") as HTMLInputElement;
    const today = toDateInputValue();
    expect(toInput).toHaveAttribute("max", today);
    fireEvent.change(fromInput, { target: { value: "2026-12-01" } });
    await waitFor(() =>
      expect(probeSearch().get("reportDateFrom")).toBe("2026-12-01"),
    );
    expect(fromInput).toHaveAttribute("max", today);
    fireEvent.change(toInput, { target: { value: "2026-12-18" } });
    await waitFor(() =>
      expect(probeSearch().get("reportDateTo")).toBe("2026-12-18"),
    );
    expect(fromInput).toHaveAttribute("max", "2026-12-18");
    expect(toInput).toHaveAttribute("min", "2026-12-01");

    await user.selectOptions(
      screen.getByLabelText("Status"),
      "changes_requested",
    );
    await waitFor(() =>
      expect(probeSearch().get("status")).toBe("changes_requested"),
    );
    await waitFor(() => {
      expect(mockedListDailyReports).toHaveBeenLastCalledWith({
        page: 1,
        limit: 20,
        employeeId: "staff-2",
        reportDateFrom: "2026-12-01",
        reportDateTo: "2026-12-18",
        status: "changes_requested",
      });
    });
  });

  it("shows a fallback option for an unknown selected employee", async () => {
    mockedListDailyReports.mockResolvedValue(paginated([], 0));
    setSupervisorSession();
    renderAllReports("/reports/all?employeeId=missing-employee");

    await waitFor(() => expect(mockedListEmployees).toHaveBeenCalledTimes(1));
    const employeeSelect = screen.getByLabelText("Employee");
    expect(
      within(employeeSelect).getByRole("option", {
        name: "Selected employee",
      }),
    ).toHaveAttribute("value", "missing-employee");
    expect(employeeSelect).toHaveValue("missing-employee");
  });

  it("restores pagination from the URL and updates it without clearing filters", async () => {
    mockedListDailyReports.mockImplementation(async (params = {}) => {
      const page = params.page ?? 1;
      const report = makeReport({
        id: `report-page-${page}`,
        reportDate: "2026-12-19",
        latestVersion: makeVersion({
          id: `page-${page}-v1`,
          accomplishments: `Report summary page ${page}`,
        }),
      });
      return paginated(page === 2 ? [report] : [report], 21, 20, page);
    });
    setSupervisorSession();
    const user = userEvent.setup();
    renderAllReports("/reports/all?page=2&status=approved");

    expect(await findTextFragment("Report summary page 2")).toBeInTheDocument();
    expect(mockedListDailyReports).toHaveBeenLastCalledWith({
      page: 2,
      limit: 20,
      status: "approved",
    });
    expect(
      screen.getByRole("navigation", { name: "Pagination" }),
    ).toHaveTextContent(/Showing 21–21 of 21 activity reports/);

    await user.click(screen.getByRole("button", { name: "Previous page" }));
    await waitFor(() => expect(probeSearch().has("page")).toBe(false));
    expect(probeSearch().get("status")).toBe("approved");
    expect(await findTextFragment("Report summary page 1")).toBeInTheDocument();
    expect(mockedListDailyReports).toHaveBeenLastCalledWith({
      page: 1,
      limit: 20,
      status: "approved",
    });

    await user.click(screen.getByRole("button", { name: "Page 2" }));
    await waitFor(() => expect(probeSearch().get("page")).toBe("2"));
    expect(await findTextFragment("Report summary page 2")).toBeInTheDocument();
  });

  it("handles loading, retryable errors and truthful empty states", async () => {
    const deferred: {
      resolve?: (value: PaginatedResult<DailyReportListItem>) => void;
    } = {};
    mockedListDailyReports
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            deferred.resolve = resolve;
          }),
      )
      .mockRejectedValueOnce(new Error("Service unavailable"))
      .mockResolvedValueOnce(
        paginated(
          [
            makeReport({
              id: "report-retry",
              latestVersion: makeVersion({
                id: "retry-v1",
                accomplishments: "Recovered activity report",
              }),
            }),
          ],
          1,
        ),
      );
    setSupervisorSession();
    const user = userEvent.setup();
    renderAllReports();

    expect(
      await screen.findByRole("heading", {
        name: "All Activity Reports",
        level: 1,
      }),
    ).toBeInTheDocument();
    expect(screen.getByText("Loading activity reports...")).toBeInTheDocument();
    deferred.resolve?.(paginated([], 0));
    await waitFor(() =>
      expect(
        screen.getByText(/No activity reports found/i),
      ).toBeInTheDocument(),
    );
    expect(
      screen.getByText(
        "Reports appear here once employees create and submit them.",
      ),
    ).toBeInTheDocument();
    expect(mockedListDailyReports).toHaveBeenCalledTimes(1);

    cleanup();
    useAuthStore.setState({
      status: originalAuthState.status,
      user: originalAuthState.user,
      permissions: originalAuthState.permissions,
    });
    mockedListEmployees.mockResolvedValue(paginated(EMPLOYEES, 2, 100, 1));
    setSupervisorSession();
    renderAllReports();

    expect(
      await screen.findByText("Unable to load activity reports"),
    ).toBeInTheDocument();
    expect(screen.getByText("Service unavailable")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Try again/i }));
    expect(await findTextFragment("Recovered activity report")).toBeInTheDocument();
    expect(mockedListDailyReports).toHaveBeenLastCalledWith({
      page: 1,
      limit: 20,
    });
  });

  it("offers a filtered empty state with a working reset action", async () => {
    mockedListDailyReports.mockImplementation(async (params = {}) =>
      params.status === "approved"
        ? paginated([], 0, 20, 1)
        : paginated(
            [
              makeReport({
                id: "report-all",
                latestVersion: makeVersion({
                  id: "all-v1",
                  accomplishments: "Unfiltered activity report",
                }),
              }),
            ],
            1,
          ),
    );
    setSupervisorSession();
    const user = userEvent.setup();
    renderAllReports("/reports/all?status=approved");

    expect(
      await screen.findByText("No activity reports match these filters"),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "Adjust the employee, date range or status filters, or reset them.",
      ),
    ).toBeInTheDocument();
    const resetButtons = screen.getAllByRole("button", {
      name: "Reset Filters",
    });
    expect(resetButtons).toHaveLength(2);
    expect(resetButtons[0]).toBeEnabled();
    expect(resetButtons[1]).toBeEnabled();
    await user.click(resetButtons[1]!);
    await waitFor(() => expect(probeSearch().toString()).toBe(""));
    expect(await findTextFragment("Unfiltered activity report")).toBeInTheDocument();
  });

  it("redirects users without daily report view permission", async () => {
    setSupervisorSession([PERMISSIONS.TASKS_VIEW_ASSIGNED]);
    renderAllReports();

    expect(
      await screen.findByText("Access denied route"),
    ).toBeInTheDocument();
    expect(mockedListDailyReports).not.toHaveBeenCalled();
    expect(mockedListEmployees).not.toHaveBeenCalled();
  });

  it("renders mobile report cards with the same truthful data and actions", async () => {
    Object.defineProperty(window, "matchMedia", {
      writable: true,
      configurable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: query.includes("max-width: 1023px"),
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    });
    mockedListDailyReports.mockResolvedValue(
      paginated(
        [
          makeReport({
            id: "report-mobile",
            status: "submitted",
            latestVersion: makeVersion({
              id: "mobile-v1",
              accomplishments: "Mobile activity report summary",
              submittedAt: "2026-12-19T09:15:00.000Z",
            }),
            latestReview: null,
          }),
        ],
        1,
      ),
    );
    setSupervisorSession();
    renderAllReports();

    const region = await screen.findByRole("region", {
      name: "Activity reports",
    });
    expect(within(region).queryByRole("table")).not.toBeInTheDocument();
    expect(within(region).getByText("Mobile activity report summary")).toBeInTheDocument();
    expect(within(region).getByText("Reporting Date")).toBeInTheDocument();
    expect(within(region).getByText("Submitted")).toBeInTheDocument();
    expect(within(region).getByText("Reviewer")).toBeInTheDocument();
    expect(within(region).getByText("Awaiting review")).toBeInTheDocument();
    expect(
      within(region).getByRole("link", {
        name: `Open details for David Kim report on ${formatDate("2026-12-19")}`,
      }),
    ).toHaveAttribute("href", "/reports/report-mobile");
  });
});
