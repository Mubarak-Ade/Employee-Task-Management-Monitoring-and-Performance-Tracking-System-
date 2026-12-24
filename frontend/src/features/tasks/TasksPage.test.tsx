import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes } from "react-router";
import { listTasks } from "@/features/tasks/api";
import { TasksPage } from "@/features/tasks/TasksPage";
import type { PaginatedResult, TaskRecord } from "@/lib/api/types";
import { PERMISSIONS } from "@/lib/permissions";
import { useAuthStore } from "@/stores/auth-store";

vi.mock("@/features/tasks/api", () => ({
  listTasks: vi.fn(),
}));

const mockedListTasks = vi.mocked(listTasks);
const originalAuthState = useAuthStore.getState();
const DAY_MS = 24 * 60 * 60 * 1000;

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

function makeTask(
  overrides: Partial<TaskRecord> = {},
  assignmentOverrides: Partial<TaskRecord["assignments"][number]>[] = [],
): TaskRecord {
  const now = Date.now();
  const deadline = new Date(now + 5 * DAY_MS).toISOString();
  const createdAt = new Date(now - 10 * DAY_MS).toISOString();
  const base: TaskRecord = {
    id: "task-1",
    title: "Prepare inbound shipment documentation",
    description: "Verify packing lists and customs paperwork for the inbound shipment.",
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
        assignedAt: createdAt,
        startedAt: null,
        completedAt: null,
        createdAt,
        updatedAt: createdAt,
        employee: {
          id: "staff-1",
          firstName: "Ada",
          lastName: "Lovelace",
          email: "ada@example.com",
        },
        ...assignmentOverrides[0],
      },
      {
        id: "assignment-2",
        taskId: "task-1",
        employeeId: "staff-2",
        assignedBy: "sup-1",
        responsibilityTitle: "Customs filing",
        responsibilityDescription: "File the customs declaration.",
        assignmentType: "individual",
        status: "completed",
        progressPercent: 100,
        assignedAt: createdAt,
        startedAt: createdAt,
        completedAt: new Date(now - 2 * DAY_MS).toISOString(),
        createdAt,
        updatedAt: createdAt,
        employee: {
          id: "staff-2",
          firstName: "Marcus",
          lastName: "Vance",
          email: "marcus@example.com",
        },
        ...assignmentOverrides[1],
      },
    ],
  };
  return { ...base, ...overrides };
}

const OVERDUE_TASK = makeTask({
  id: "task-overdue",
  title: "Legacy Auth Deprecation",
  description: "Remove deprecated v1 session tokens across core API gateways.",
  priority: "critical",
  currentDeadline: new Date(Date.now() - DAY_MS).toISOString(),
  originalDeadline: new Date(Date.now() - DAY_MS).toISOString(),
});

const ON_TRACK_TASK = makeTask({
  id: "task-on-track",
  title: "Q1 Production Access Audit",
  description: "Verify production RBAC roles and revoke stale service accounts.",
  priority: "medium",
});

function setSession(
  role: "super_admin" | "supervisor" | "staff",
  permissions: string[],
) {
  useAuthStore.setState({
    status: "authenticated",
    user: {
      id: role === "staff" ? "staff-1" : role === "supervisor" ? "sup-1" : "admin-1",
      firstName: role === "staff" ? "Ada" : role === "supervisor" ? "Grace" : "Elena",
      lastName: role === "staff" ? "Lovelace" : role === "supervisor" ? "Hopper" : "Rostova",
      email: `${role}@example.com`,
      role,
      departmentId: role === "super_admin" ? null : "dept-1",
    },
    permissions,
  });
}

function renderTasks(initialEntry = "/tasks") {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <Routes>
          <Route path="/tasks" element={<TasksPage />} />
          <Route path="/tasks/overview" element={<div>Task overview route</div>} />
          <Route path="/tasks/my" element={<div>My tasks route</div>} />
          <Route path="/tasks/new" element={<div>Create task route</div>} />
          <Route path="/tasks/:id" element={<div>Task detail route</div>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const SUPERVISOR_PERMISSIONS = [
  PERMISSIONS.TASKS_VIEW_MANAGED,
  PERMISSIONS.TASKS_CREATE,
  PERMISSIONS.TASKS_ASSIGN,
];

const STAFF_PERMISSIONS = [
  PERMISSIONS.TASKS_VIEW_ASSIGNED,
  PERMISSIONS.ASSIGNMENTS_EXECUTE,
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

describe("TasksPage", () => {
  it("renders the Stitch task table, breadcrumb, assignees and derived overdue state", async () => {
    mockedListTasks.mockResolvedValue(
      paginated([OVERDUE_TASK, ON_TRACK_TASK], 22, 20),
    );
    setSession("supervisor", SUPERVISOR_PERMISSIONS);
    renderTasks();

    expect(
      await screen.findByRole("heading", { name: "All Tasks" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Task Overview" }),
    ).toHaveAttribute("href", "/tasks/overview");
    expect(screen.getByRole("link", { name: "Create Task" })).toHaveAttribute(
      "href",
      "/tasks/new",
    );
    expect(
      screen.queryByRole("link", { name: "My Tasks" }),
    ).not.toBeInTheDocument();

    expect(await screen.findByText("Legacy Auth Deprecation")).toBeInTheDocument();
    expect(screen.getByText("Q1 Production Access Audit")).toBeInTheDocument();
    expect(
      screen.getByText(
        "Remove deprecated v1 session tokens across core API gateways.",
      ),
    ).toBeInTheDocument();
    expect(screen.getAllByText("Ada Lovelace")).toHaveLength(2);
    expect(screen.getAllByText("+1")).toHaveLength(2);
    expect(screen.getAllByText("1/2 completed")).toHaveLength(2);
    expect(screen.getAllByText("Overdue")).toHaveLength(1);
    expect(screen.getByText("22 tasks found.")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "View task Legacy Auth Deprecation" }),
    ).toHaveAttribute("href", "/tasks/task-overdue");
    expect(
      screen.getByRole("button", { name: "Reset Filters" }),
    ).toBeDisabled();
    expect(mockedListTasks).toHaveBeenCalledWith({ page: 1, limit: 20 });
  });

  it("restores filters from the URL and resets them to the first page", async () => {
    mockedListTasks.mockResolvedValue(paginated([], 0, 20, 2));
    setSession("supervisor", SUPERVISOR_PERMISSIONS);
    const user = userEvent.setup();
    renderTasks("/tasks?page=2&search=customs&status=active&priority=high");

    await waitFor(() =>
      expect(mockedListTasks).toHaveBeenCalledWith({
        page: 2,
        limit: 20,
        search: "customs",
        status: "active",
        priority: "high",
      }),
    );
    expect(screen.getByLabelText("Search tasks")).toHaveValue("customs");
    expect(screen.getByLabelText("Status")).toHaveValue("active");
    expect(screen.getByLabelText("Priority")).toHaveValue("high");
    expect(
      screen.getByRole("button", { name: "Reset Filters" }),
    ).toBeEnabled();

    await user.click(screen.getByRole("button", { name: "Reset Filters" }));

    await waitFor(() =>
      expect(mockedListTasks).toHaveBeenLastCalledWith({ page: 1, limit: 20 }),
    );
    expect(screen.getByLabelText("Search tasks")).toHaveValue("");
    expect(screen.getByLabelText("Status")).toHaveValue("");
    expect(screen.getByLabelText("Priority")).toHaveValue("");
  });

  it("resets pagination when a server-side filter changes", async () => {
    mockedListTasks.mockResolvedValue(paginated([], 0, 20, 2));
    setSession("supervisor", SUPERVISOR_PERMISSIONS);
    const user = userEvent.setup();
    renderTasks("/tasks?page=2&status=active");

    await waitFor(() =>
      expect(mockedListTasks).toHaveBeenCalledWith({
        page: 2,
        limit: 20,
        status: "active",
      }),
    );

    await user.selectOptions(screen.getByLabelText("Priority"), "high");

    await waitFor(() =>
      expect(mockedListTasks).toHaveBeenLastCalledWith({
        page: 1,
        limit: 20,
        status: "active",
        priority: "high",
      }),
    );
  });

  it("advances to the next page without resetting it to the first page", async () => {
    mockedListTasks.mockImplementation(async (params = {}) => {
      const page = params.page ?? 1;
      return page === 2
        ? paginated([ON_TRACK_TASK], 22, 20, 2)
        : paginated([OVERDUE_TASK], 22, 20, 1);
    });
    setSession("supervisor", SUPERVISOR_PERMISSIONS);
    const user = userEvent.setup();
    renderTasks();

    expect(
      await screen.findByText("Legacy Auth Deprecation"),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Next page" }));

    await waitFor(() =>
      expect(mockedListTasks).toHaveBeenLastCalledWith({
        page: 2,
        limit: 20,
      }),
    );
    expect(
      await screen.findByText("Q1 Production Access Audit"),
    ).toBeInTheDocument();
  });

  it("debounces task search and sends it to the server", async () => {
    mockedListTasks.mockResolvedValue(paginated([ON_TRACK_TASK], 1, 20));
    setSession("supervisor", SUPERVISOR_PERMISSIONS);
    const user = userEvent.setup();
    renderTasks();

    await waitFor(() =>
      expect(mockedListTasks).toHaveBeenCalledWith({ page: 1, limit: 20 }),
    );

    await user.type(screen.getByLabelText("Search tasks"), "manifest");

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
    ).toBeEnabled();
  });

  it("shows the filtered empty state and recovers from a load error", async () => {
    mockedListTasks
      .mockRejectedValueOnce(new Error("Tasks unavailable"))
      .mockResolvedValueOnce(paginated([], 0, 20))
      .mockResolvedValueOnce(paginated([], 0, 20));
    setSession("supervisor", SUPERVISOR_PERMISSIONS);
    const user = userEvent.setup();
    renderTasks();

    expect(
      await screen.findByRole("heading", { name: "Unable to load tasks" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Tasks unavailable")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Try again" }));

    expect(
      await screen.findByText("No tasks found"),
    ).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText("Status"), "completed");

    expect(
      await screen.findByText("No tasks match these filters"),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Clear filters" }),
    ).toBeInTheDocument();
  });

  it("keeps staff on their assigned-task entry point without create controls", async () => {
    mockedListTasks.mockResolvedValue(paginated([ON_TRACK_TASK], 1, 20));
    setSession("staff", STAFF_PERMISSIONS);
    renderTasks();

    expect(
      await screen.findByRole("heading", { name: "All Tasks" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "My Tasks" }),
    ).toHaveAttribute("href", "/tasks/my");
    expect(
      screen.queryByRole("link", { name: "Create Task" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: "Task Overview" }),
    ).not.toBeInTheDocument();
    expect(await screen.findByText("Q1 Production Access Audit")).toBeInTheDocument();
  });
});
