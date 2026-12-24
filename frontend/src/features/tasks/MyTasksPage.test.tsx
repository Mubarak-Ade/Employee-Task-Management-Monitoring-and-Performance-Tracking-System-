import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes } from "react-router";
import { toast } from "sonner";
import {
  listTasks,
  updateAssignmentProgress,
  type ListTasksParams,
} from "@/features/tasks/api";
import { MyTasksPage } from "@/features/tasks/MyTasksPage";
import type {
  PaginatedResult,
  TaskAssignment,
  TaskRecord,
} from "@/lib/api/types";
import { PERMISSIONS } from "@/lib/permissions";
import { formatDate } from "@/lib/utils";
import { useAuthStore } from "@/stores/auth-store";

vi.mock("@/features/tasks/api", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/features/tasks/api")>();
  return {
    ...actual,
    listTasks: vi.fn(),
    updateAssignmentProgress: vi.fn(),
  };
});

vi.mock("sonner", () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

const mockedListTasks = vi.mocked(listTasks);
const mockedUpdateProgress = vi.mocked(updateAssignmentProgress);
const originalAuthState = useAuthStore.getState();
const DAY_MS = 24 * 60 * 60 * 1000;

const STAFF_PERMISSIONS = [
  PERMISSIONS.TASKS_VIEW_ASSIGNED,
  PERMISSIONS.ASSIGNMENTS_EXECUTE,
  PERMISSIONS.TASK_REPORTS_SUBMIT,
];

const STATUS_COUNTS: Record<string, number> = {
  active: 3,
  completed: 2,
  cancelled: 1,
};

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

function makeAssignment(
  overrides: Partial<TaskAssignment> = {},
): TaskAssignment {
  const now = new Date().toISOString();
  return {
    id: "assignment-1",
    taskId: "task-1",
    employeeId: "staff-1",
    assignedBy: "sup-1",
    responsibilityTitle: "Documentation",
    responsibilityDescription: "Prepare shipping documents.",
    assignmentType: "individual",
    status: "in_progress",
    progressPercent: 40,
    assignedAt: now,
    startedAt: now,
    completedAt: null,
    createdAt: now,
    updatedAt: now,
    employee: {
      id: "staff-1",
      firstName: "Ada",
      lastName: "Lovelace",
      email: "ada@example.com",
    },
    ...overrides,
  };
}

function makeTask(overrides: Partial<TaskRecord> = {}): TaskRecord {
  const now = Date.now();
  const deadline = new Date(now + 5 * DAY_MS).toISOString();
  const createdAt = new Date(now - 5 * DAY_MS).toISOString();
  const id = overrides.id ?? "task-1";
  return {
    id,
    title: "Prepare inbound shipment documentation",
    description: "Verify packing lists and customs paperwork.",
    createdBy: "sup-1",
    priority: "high",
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
    createdAt,
    updatedAt: createdAt,
    assignments: [makeAssignment({ taskId: id })],
    ...overrides,
  };
}

type ListHandler = (
  params: ListTasksParams,
) => Promise<PaginatedResult<TaskRecord>>;

/** Serves the three status-count queries (limit=1) with fixed live totals. */
function mockTaskLists(listHandler: ListHandler) {
  mockedListTasks.mockImplementation((params: ListTasksParams = {}) => {
    if (params.limit === 1) {
      const status = params.status ?? "active";
      return Promise.resolve(
        paginated([], STATUS_COUNTS[status] ?? 0, 1),
      );
    }
    return listHandler(params);
  });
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

function renderMyTasks(initialEntry = "/tasks/my") {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <Routes>
          <Route path="/tasks/my" element={<MyTasksPage />} />
          <Route path="/tasks/:id" element={<div>Task detail route</div>} />
          <Route path="/tasks" element={<div>All tasks route</div>} />
          <Route path="/403" element={<div>Access denied route</div>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

function cardFor(title: string): HTMLElement {
  const heading = screen.getByRole("heading", { name: title });
  const card = heading.closest("article");
  if (!card) throw new Error(`No card found for ${title}`);
  return card as HTMLElement;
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

describe("MyTasksPage", () => {
  it("renders the Stitch header, live KPI counts, task cards and own-task actions", async () => {
    const overdueDeadline = new Date(Date.now() - DAY_MS).toISOString();
    const inProgressTask = makeTask({
      id: "task-1",
      title: "API Gateway Rate-Limit Migration",
      description:
        "Migrate edge rate-limiting rules to Redis Cluster v7 and verify zero packet drops under peak load.",
      priority: "critical",
      currentDeadline: overdueDeadline,
      originalDeadline: overdueDeadline,
      assignments: [
        makeAssignment({
          id: "a-in-progress",
          taskId: "task-1",
          responsibilityTitle: "API Gateway Migration",
          status: "in_progress",
          progressPercent: 75,
        }),
      ],
    });
    const completedTask = makeTask({
      id: "task-2",
      title: "Production Healthcheck Endpoint Hardening",
      description: "Add deep dependency checks for the primary database replica.",
      priority: "high",
      status: "completed",
      assignments: [
        makeAssignment({
          id: "a-completed",
          taskId: "task-2",
          responsibilityTitle: "Healthcheck Hardening",
          status: "completed",
          progressPercent: 100,
          completedAt: new Date().toISOString(),
        }),
      ],
    });
    mockTaskLists(async () =>
      paginated([inProgressTask, completedTask], 6, 20),
    );
    setStaffSession(STAFF_PERMISSIONS);
    renderMyTasks();

    expect(
      await screen.findByRole("heading", { name: "My Tasks", level: 1 }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Work submission is handled inside Task Details"),
    ).toBeInTheDocument();

    const metrics = screen.getByRole("region", { name: "My task metrics" });
    expect(await within(metrics).findByText("6")).toBeInTheDocument();
    expect(within(metrics).getByText("Assigned to Me")).toBeInTheDocument();
    expect(within(metrics).getByText("Active")).toBeInTheDocument();
    expect(within(metrics).getByText("Completed")).toBeInTheDocument();
    expect(within(metrics).getByText("Cancelled")).toBeInTheDocument();
    expect(within(metrics).getByText("3")).toBeInTheDocument();
    expect(within(metrics).getByText("2")).toBeInTheDocument();
    expect(within(metrics).getByText("1")).toBeInTheDocument();
    expect(within(metrics).getByText("All assigned tasks")).toBeInTheDocument();
    expect(
      within(metrics).queryByText("Active sprint"),
    ).not.toBeInTheDocument();

    expect(
      await screen.findByRole("heading", {
        name: "API Gateway Rate-Limit Migration",
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("6 assigned tasks found."),
    ).toBeInTheDocument();

    const activeCard = cardFor("API Gateway Rate-Limit Migration");
    expect(
      within(activeCard).getByText("API Gateway Migration"),
    ).toBeInTheDocument();
    expect(within(activeCard).getByText("Critical")).toBeInTheDocument();
    expect(within(activeCard).getByText("In Progress")).toBeInTheDocument();
    expect(
      within(activeCard).getByText(`Due ${formatDate(overdueDeadline)}`),
    ).toBeInTheDocument();
    expect(within(activeCard).getByText("Overdue")).toBeInTheDocument();
    expect(within(activeCard).getByText("75%")).toBeInTheDocument();
    expect(
      within(activeCard).getByRole("progressbar", {
        name: "API Gateway Rate-Limit Migration progress",
      }),
    ).toHaveAttribute("aria-valuenow", "75");
    expect(
      within(activeCard).getByRole("button", {
        name: "Update progress for API Gateway Rate-Limit Migration",
      }),
    ).toBeInTheDocument();
    expect(
      within(activeCard).getByRole("link", {
        name: "Task details for API Gateway Rate-Limit Migration",
      }),
    ).toHaveAttribute("href", "/tasks/task-1");
    expect(
      within(activeCard).getByRole("link", {
        name: "Submit work for API Gateway Rate-Limit Migration",
      }),
    ).toHaveAttribute("href", "/tasks/task-1");

    const completedCard = cardFor(
      "Production Healthcheck Endpoint Hardening",
    );
    expect(within(completedCard).getByText("Completed")).toBeInTheDocument();
    expect(within(completedCard).getByText("100%")).toBeInTheDocument();
    expect(
      within(completedCard).getByRole("progressbar", {
        name: "Production Healthcheck Endpoint Hardening progress",
      }),
    ).toHaveAttribute("aria-valuenow", "100");
    expect(
      within(completedCard).queryByRole("button", { name: /Update progress/ }),
    ).not.toBeInTheDocument();
    expect(
      within(completedCard).queryByRole("link", { name: /Submit work/ }),
    ).not.toBeInTheDocument();
    expect(
      within(completedCard).getByRole("link", {
        name: "Task details for Production Healthcheck Endpoint Hardening",
      }),
    ).toHaveAttribute("href", "/tasks/task-2");
    expect(mockedListTasks).toHaveBeenCalledWith({
      page: 1,
      limit: 1,
      status: "active",
    });
    expect(mockedListTasks).toHaveBeenCalledWith({
      page: 1,
      limit: 1,
      status: "completed",
    });
    expect(mockedListTasks).toHaveBeenCalledWith({
      page: 1,
      limit: 1,
      status: "cancelled",
    });
  });

  it("restores URL filters, resets the page on filter changes and clears all filters", async () => {
    mockTaskLists(async (params) =>
      paginated([], 0, params.limit ?? 20, params.page ?? 1),
    );
    setStaffSession(STAFF_PERMISSIONS);
    const user = userEvent.setup();
    renderMyTasks(
      "/tasks/my?page=2&search=customs&status=active&priority=high",
    );

    await waitFor(() =>
      expect(mockedListTasks).toHaveBeenCalledWith({
        page: 2,
        limit: 20,
        search: "customs",
        status: "active",
        priority: "high",
      }),
    );
    const searchInput = screen.getByLabelText("Search my tasks");
    const statusSelect = screen.getByLabelText("Filter by task status");
    const prioritySelect = screen.getByLabelText("Filter by priority");
    expect(searchInput).toHaveValue("customs");
    expect(statusSelect).toHaveValue("active");
    expect(prioritySelect).toHaveValue("high");
    expect(
      screen.getByRole("button", { name: "Reset Filters" }),
    ).toBeInTheDocument();

    await user.selectOptions(prioritySelect, "critical");

    await waitFor(() =>
      expect(mockedListTasks).toHaveBeenLastCalledWith({
        page: 1,
        limit: 20,
        search: "customs",
        status: "active",
        priority: "critical",
      }),
    );

    await user.click(screen.getByRole("button", { name: "Reset Filters" }));

    await waitFor(
      () =>
        expect(mockedListTasks).toHaveBeenLastCalledWith({
          page: 1,
          limit: 20,
        }),
      { timeout: 2_000 },
    );
    expect(searchInput).toHaveValue("");
    expect(statusSelect).toHaveValue("");
    expect(prioritySelect).toHaveValue("");
    expect(
      screen.queryByRole("button", { name: "Reset Filters" }),
    ).not.toBeInTheDocument();
    expect(screen.getByText("0 assigned tasks found.")).toBeInTheDocument();
  });

  it("debounces search and sends it to the server", async () => {
    const task = makeTask({ title: "Prepare cargo manifest" });
    mockTaskLists(async () => paginated([task], 1, 20));
    setStaffSession(STAFF_PERMISSIONS);
    const user = userEvent.setup();
    renderMyTasks();

    expect(
      await screen.findByRole("heading", { name: "Prepare cargo manifest" }),
    ).toBeInTheDocument();
    expect(mockedListTasks).toHaveBeenCalledWith({ page: 1, limit: 20 });

    await user.type(screen.getByLabelText("Search my tasks"), "manifest");

    await waitFor(
      () =>
        expect(mockedListTasks).toHaveBeenLastCalledWith({
          page: 1,
          limit: 20,
          search: "manifest",
        }),
      { timeout: 2_000 },
    );
    expect(
      screen.getByRole("button", { name: "Reset Filters" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("1 assigned task found with current filters."),
    ).toBeInTheDocument();
  });

  it("advances pagination to the requested page", async () => {
    const firstPageTask = makeTask({
      id: "task-1",
      title: "First page assigned task",
    });
    const secondPageTask = makeTask({
      id: "task-2",
      title: "Second page assigned task",
    });
    mockTaskLists(async (params) =>
      params.page === 2
        ? paginated([secondPageTask], 22, 20, 2)
        : paginated([firstPageTask], 22, 20, 1),
    );
    setStaffSession(STAFF_PERMISSIONS);
    const user = userEvent.setup();
    renderMyTasks();

    expect(
      await screen.findByRole("heading", {
        name: "First page assigned task",
      }),
    ).toBeInTheDocument();
    const pagination = screen.getByRole("navigation", { name: "Pagination" });
    expect(pagination).toHaveTextContent("Showing 1–20 of 22 assigned tasks");

    await user.click(screen.getByRole("button", { name: "Next page" }));

    await waitFor(() =>
      expect(mockedListTasks).toHaveBeenLastCalledWith({
        page: 2,
        limit: 20,
      }),
    );
    expect(
      await screen.findByRole("heading", {
        name: "Second page assigned task",
      }),
    ).toBeInTheDocument();
    expect(
      await screen.findByRole("navigation", { name: "Pagination" }),
    ).toHaveTextContent("Showing 21–22 of 22 assigned tasks");
  });

  it("shows a retryable load error and filtered empty states", async () => {
    let shouldFail = true;
    mockTaskLists(async () => {
      if (shouldFail) {
        shouldFail = false;
        throw new Error("Tasks unavailable");
      }
      return paginated([], 0, 20);
    });
    setStaffSession(STAFF_PERMISSIONS);
    const user = userEvent.setup();
    renderMyTasks();

    expect(
      await screen.findByRole("heading", {
        name: "Unable to load your tasks",
      }),
    ).toBeInTheDocument();
    expect(screen.getByText("Tasks unavailable")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Try again" }));

    expect(
      await screen.findByText("No tasks assigned to you"),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "When a supervisor assigns you work, it will appear here.",
      ),
    ).toBeInTheDocument();

    await user.selectOptions(
      screen.getByLabelText("Filter by task status"),
      "completed",
    );

    expect(
      await screen.findByText("No tasks match these filters"),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Clear filters" }));

    await waitFor(() =>
      expect(mockedListTasks).toHaveBeenLastCalledWith({
        page: 1,
        limit: 20,
      }),
    );
    expect(
      await screen.findByText("No tasks assigned to you"),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Reset Filters" }),
    ).not.toBeInTheDocument();
  });

  it("opens the real progress dialog and submits a progress update", async () => {
    const assignment = makeAssignment({
      id: "assignment-progress",
      taskId: "task-progress",
      status: "in_progress",
      progressPercent: 40,
    });
    const task = makeTask({
      id: "task-progress",
      title: "Update docs task",
      assignments: [assignment],
    });
    mockTaskLists(async () => paginated([task], 1, 20));
    mockedUpdateProgress.mockResolvedValue({
      ...assignment,
      progressPercent: 75,
      updatedAt: new Date().toISOString(),
    });
    setStaffSession(STAFF_PERMISSIONS);
    const user = userEvent.setup();
    renderMyTasks();

    expect(
      await screen.findByRole("heading", { name: "Update docs task" }),
    ).toBeInTheDocument();
    await user.click(
      screen.getByRole("button", {
        name: "Update progress for Update docs task",
      }),
    );

    const dialog = await screen.findByRole("dialog");
    expect(
      within(dialog).getByRole("heading", { name: "Update Progress" }),
    ).toBeInTheDocument();
    const progressInput = within(dialog).getByLabelText(
      /Progress percentage/,
    );
    expect(progressInput).toHaveValue(40);

    await user.clear(progressInput);
    await user.type(progressInput, "75");
    await user.type(
      within(dialog).getByLabelText("Progress note"),
      "Docs verified",
    );
    await user.click(
      within(dialog).getByRole("button", { name: "Save Progress" }),
    );

    await waitFor(() =>
      expect(mockedUpdateProgress).toHaveBeenCalledWith(
        "assignment-progress",
        { progressPercent: 75, note: "Docs verified" },
      ),
    );
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith(
        "Progress updated to 75%",
      ),
    );
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
  });

  it("redirects users without assigned-task or execution permissions", async () => {
    setStaffSession([]);
    renderMyTasks();

    expect(
      await screen.findByText("Access denied route"),
    ).toBeInTheDocument();
    expect(mockedListTasks).not.toHaveBeenCalled();
  });

  it("hides Submit Work without report permission and gates progress on in-progress assignments", async () => {
    const inProgressTask = makeTask({
      id: "task-1",
      title: "Own in-progress task",
      assignments: [
        makeAssignment({
          id: "a-1",
          taskId: "task-1",
          status: "in_progress",
        }),
      ],
    });
    const pausedTask = makeTask({
      id: "task-2",
      title: "Own paused task",
      assignments: [
        makeAssignment({
          id: "a-2",
          taskId: "task-2",
          status: "paused",
        }),
      ],
    });
    mockTaskLists(async () => paginated([inProgressTask, pausedTask], 2, 20));
    setStaffSession([
      PERMISSIONS.TASKS_VIEW_ASSIGNED,
      PERMISSIONS.ASSIGNMENTS_EXECUTE,
    ]);
    renderMyTasks();

    expect(
      await screen.findByRole("heading", { name: "Own in-progress task" }),
    ).toBeInTheDocument();
    const inProgressCard = cardFor("Own in-progress task");
    expect(
      within(inProgressCard).getByRole("button", {
        name: "Update progress for Own in-progress task",
      }),
    ).toBeInTheDocument();
    expect(
      within(inProgressCard).queryByRole("link", { name: /Submit work/ }),
    ).not.toBeInTheDocument();

    const pausedCard = cardFor("Own paused task");
    expect(
      within(pausedCard).queryByRole("button", { name: /Update progress/ }),
    ).not.toBeInTheDocument();
    expect(
      within(pausedCard).queryByRole("link", { name: /Submit work/ }),
    ).not.toBeInTheDocument();
    expect(
      within(pausedCard).getByRole("link", {
        name: "Task details for Own paused task",
      }),
    ).toHaveAttribute("href", "/tasks/task-2");
  });
});
