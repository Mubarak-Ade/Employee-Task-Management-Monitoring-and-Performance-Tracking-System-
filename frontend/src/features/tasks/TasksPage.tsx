import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { useQueries, useQuery } from "@tanstack/react-query";
import {
  CheckCircle2,
  Clock,
  Eye,
  ListChecks,
  Plus,
  Search,
  Timer,
  X,
} from "lucide-react";
import { DataTable, type DataTableColumn } from "@/components/shared/data-table";
import {
  EmptyState,
  ErrorState,
  PageContainer,
  PageHeader,
  Pagination,
  SummaryCard,
} from "@/components/shared/page";
import { StatusBadge } from "@/components/shared/status-badge";
import { Badge } from "@/components/ui/badge";
import { Avatar, Card, CardContent, CardHeader, CardTitle, Progress } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { listTasks } from "@/features/tasks/api";
import { useDebouncedValue, usePageTitle } from "@/hooks";
import { queryKeys } from "@/lib/api/keys";
import type { TaskPriority, TaskRecord, TaskStatus } from "@/lib/api/types";
import {
  PERMISSIONS,
  canCreateTask,
  canViewRequests,
} from "@/lib/permissions";
import {
  cn,
  errorMessage,
  formatDate,
  formatDateTime,
  fullName,
  initials,
  isOverdue,
  truncate,
} from "@/lib/utils";
import { useAuthStore } from "@/stores/auth-store";

export function taskProgressPercent(task: TaskRecord): number {
  const relevant = task.assignments.filter((assignment) => assignment.status !== "cancelled");
  if (relevant.length === 0) return task.status === "completed" ? 100 : 0;
  const total = relevant.reduce((sum, assignment) => sum + (assignment.progressPercent ?? 0), 0);
  return Math.round(total / relevant.length);
}

function formatTimelineDate(value: string): string {
  const date = new Date(value);
  const sameYear = date.getFullYear() === new Date().getFullYear();
  return formatDate(value, sameYear ? "MMM d" : "MMM d, yyyy");
}

export function TasksPage() {
  usePageTitle("All Tasks");
  const [searchParams, setSearchParams] = useSearchParams();
  const hasPermission = useAuthStore((state) => state.hasPermission);
  const permissions = useAuthStore((state) => state.permissions);
  const user = useAuthStore((state) => state.user);
  const canCreate = canCreateTask({ permissions });

  const page = Math.max(1, Number(searchParams.get("page") ?? "1") || 1);
  const searchParam = searchParams.get("search") ?? "";
  const statusParam = (searchParams.get("status") ?? "") as TaskStatus | "";
  const priorityParam = (searchParams.get("priority") ?? "") as TaskPriority | "";
  const [searchInput, setSearchInput] = useState(searchParam);
  const debouncedSearch = useDebouncedValue(searchInput.trim(), 350);

  useEffect(() => {
    setSearchInput(searchParam);
  }, [searchParam]);

  useEffect(() => {
    if (debouncedSearch === searchParam) return;
    setSearchParams(
      (previous) => {
        const next = new URLSearchParams(previous);
        if (debouncedSearch) {
          next.set("search", debouncedSearch);
          next.set("page", "1");
        } else {
          next.delete("search");
          next.delete("page");
        }
        return next;
      },
      { replace: true },
    );
  }, [debouncedSearch, searchParam, setSearchParams]);

  const params = {
    page,
    limit: 20,
    ...(searchParam ? { search: searchParam } : {}),
    ...(statusParam ? { status: statusParam } : {}),
    ...(priorityParam ? { priority: priorityParam } : {}),
  };

  const query = useQuery({
    queryKey: queryKeys.tasks.list(params),
    queryFn: () => listTasks(params),
  });

  const updateParam = (key: string, value: string) => {
    setSearchParams((previous) => {
      const next = new URLSearchParams(previous);
      if (value) next.set(key, value);
      else next.delete(key);
      if (key !== "page") next.set("page", "1");
      return next;
    });
  };

  const clearFilters = () => {
    setSearchInput("");
    // Keep the current search parameter until the debounced input catches up.
    // Removing it immediately would let the stale debounced value re-add it.
    setSearchParams((previous) => {
      const next = new URLSearchParams(previous);
      next.delete("status");
      next.delete("priority");
      next.delete("page");
      return next;
    });
  };

  const hasFilters = Boolean(searchParam || statusParam || priorityParam);
  const canSeeMyTasks =
    hasPermission(PERMISSIONS.TASKS_VIEW_ASSIGNED) || hasPermission(PERMISSIONS.ASSIGNMENTS_EXECUTE);
  const canSeeOverview =
    hasPermission(PERMISSIONS.TASKS_VIEW_ALL) || hasPermission(PERMISSIONS.TASKS_VIEW_MANAGED);

  const columns: DataTableColumn<TaskRecord>[] = [
    {
      id: "task",
      header: "Task",
      cell: (task) => (
        <div className="flex min-w-0 flex-col gap-1">
          <Link
            to={`/tasks/${task.id}`}
            className="block max-w-64 truncate font-label text-label-md text-foreground hover:text-primary hover:underline"
          >
            {task.title}
          </Link>
          <span className="block max-w-64 truncate font-body text-body-sm text-muted-foreground">
            {truncate(task.description, 100)}
          </span>
        </div>
      ),
      sortValue: (task) => task.title,
    },
    {
      id: "assignees",
      header: "Assignees",
      cell: (task) => {
        const active = task.assignments.filter((assignment) => assignment.status !== "cancelled");
        const completed = active.filter((assignment) => assignment.status === "completed").length;
        const primary = active[0];

        if (!primary) {
          return (
            <span className="font-body text-body-sm text-muted-foreground">No active assignees</span>
          );
        }

        return (
          <div className="flex min-w-0 flex-col gap-1">
            <div className="flex min-w-0 items-center gap-2">
              <Avatar
                initials={initials(primary.employee.firstName, primary.employee.lastName)}
                size="sm"
                className="border border-border"
              />
              <span className="max-w-36 truncate font-body text-body-sm text-foreground">
                {fullName(primary.employee)}
              </span>
              {active.length > 1 ? (
                <span
                  className="shrink-0 font-label text-label-sm text-muted-foreground"
                  title={active
                    .slice(1)
                    .map((assignment) => fullName(assignment.employee))
                    .join(", ")}
                >
                  +{active.length - 1}
                </span>
              ) : null}
            </div>
            <span className="font-body text-label-sm text-muted-foreground">
              {completed}/{active.length} completed
            </span>
          </div>
        );
      },
    },
    {
      id: "priority",
      header: "Priority",
      cell: (task) => <StatusBadge kind="priority" value={task.priority} />,
      sortValue: (task) => task.priority,
    },
    {
      id: "timeline",
      header: "Timeline",
      cell: (task) => {
        const overdue = isOverdue(task.currentDeadline, task.status);
        return (
          <div className="flex flex-col gap-0.5 whitespace-nowrap tabular-nums">
            <span className="font-label text-label-sm text-muted-foreground">
              {task.startedAt ? "Start" : "Created"}{" "}
              {formatTimelineDate(task.startedAt ?? task.createdAt)}
            </span>
            <span
              className={cn(
                "font-body text-body-sm",
                overdue ? "font-medium text-danger" : "text-secondary-foreground",
              )}
            >
              Due {formatTimelineDate(task.currentDeadline)}
            </span>
            {task.currentDeadline !== task.originalDeadline ? (
              <span
                className="font-label text-label-sm text-muted-foreground"
                title={`Original deadline: ${formatDate(task.originalDeadline)}`}
              >
                Extended from {formatTimelineDate(task.originalDeadline)}
              </span>
            ) : null}
          </div>
        );
      },
      sortValue: (task) => new Date(task.currentDeadline).getTime(),
    },
    {
      id: "status",
      header: "Status",
      cell: (task) =>
        isOverdue(task.currentDeadline, task.status) ? (
          <Badge variant="danger">Overdue</Badge>
        ) : (
          <StatusBadge kind="task" value={task.status} />
        ),
    },
    {
      id: "actions",
      header: "Actions",
      align: "right",
      cell: (task) => (
        <Button asChild variant="secondary" size="sm">
          <Link to={`/tasks/${task.id}`} aria-label={`View task ${task.title}`}>
            <Eye aria-hidden="true" />
            View
          </Link>
        </Button>
      ),
    },
  ];

  const total = query.data?.pagination.total ?? 0;

  return (
    <PageContainer>
      <PageHeader
        title="All Tasks"
        description="Search, filter, and sort all accessible tasks across authorized departments and groups."
        breadcrumbs={
          canSeeOverview
            ? [
                { label: "Task Overview", to: "/tasks/overview" },
                { label: "All Tasks" },
              ]
            : undefined
        }
        breadcrumbsBack={canSeeOverview}
        actions={
          <>
            {canSeeMyTasks ? (
              <Button asChild variant="secondary">
                <Link to="/tasks/my">
                  <Timer aria-hidden="true" />
                  My Tasks
                </Link>
              </Button>
            ) : null}
            {canCreate ? (
              <Button asChild>
                <Link to="/tasks/new">
                  <Plus aria-hidden="true" />
                  Create Task
                </Link>
              </Button>
            ) : null}
          </>
        }
      />

      <section
        aria-label="Task search and filters"
        className="flex flex-col gap-4 rounded-md border border-border bg-card p-4 shadow-sm sm:p-5"
      >
        <div className="flex flex-col items-stretch justify-between gap-3 sm:flex-row sm:items-center">
          <div className="w-full max-w-lg">
            <label htmlFor="task-search" className="sr-only">
              Search tasks
            </label>
            <Input
              id="task-search"
              type="search"
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              placeholder="Search by task title or description..."
              leadingIcon={<Search />}
              className="bg-background"
            />
          </div>
          <Button
            type="button"
            variant="secondary"
            size="md"
            onClick={clearFilters}
            disabled={!hasFilters}
            className="self-start bg-surface-secondary sm:self-auto"
          >
            Reset Filters
          </Button>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div className="flex flex-col gap-1">
            <label
              htmlFor="task-status-filter"
              className="font-label text-label-sm text-muted-foreground"
            >
              Status
            </label>
            <Select
              id="task-status-filter"
              value={statusParam}
              onChange={(event) => updateParam("status", event.target.value)}
            >
              <option value="">All Statuses</option>
              <option value="active">Active</option>
              <option value="completed">Completed</option>
              <option value="cancelled">Cancelled</option>
            </Select>
          </div>
          <div className="flex flex-col gap-1">
            <label
              htmlFor="task-priority-filter"
              className="font-label text-label-sm text-muted-foreground"
            >
              Priority
            </label>
            <Select
              id="task-priority-filter"
              value={priorityParam}
              onChange={(event) => updateParam("priority", event.target.value)}
            >
              <option value="">All Priorities</option>
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
              <option value="critical">Critical</option>
            </Select>
          </div>
          <div className="flex items-end justify-start sm:col-span-2 lg:col-span-3 lg:justify-end">
            <p
              className="font-body text-body-sm text-muted-foreground tabular-nums"
              aria-live="polite"
            >
              {query.isLoading
                ? "Loading tasks..."
                : query.isError
                  ? "Unable to load tasks."
                  : `${total} task${total === 1 ? "" : "s"} found${hasFilters ? " with current filters" : ""}.`}
            </p>
          </div>
        </div>
      </section>

      {query.isError ? (
        <ErrorState
          title="Unable to load tasks"
          message={errorMessage(query.error, "The task list could not be loaded.")}
          onRetry={() => void query.refetch()}
        />
      ) : (
        <section className="overflow-hidden rounded-md border border-border bg-card shadow-sm">
          <DataTable
            columns={columns}
            data={query.data?.items ?? []}
            getRowId={(task) => task.id}
            loading={query.isLoading}
            caption="Tasks"
            minWidthClass="min-w-[860px]"
            emptyTitle={hasFilters ? "No tasks match these filters" : "No tasks found"}
            emptyDescription={
              hasFilters
                ? "Try a different search term or reset the filters."
                : "Tasks within your authorized scope will appear here."
            }
            emptyIcon={<ListChecks className="size-5" aria-hidden="true" />}
            emptyAction={
              hasFilters ? (
                <Button variant="secondary" size="sm" onClick={clearFilters}>
                  Clear filters
                </Button>
              ) : canCreate ? (
                <Button asChild size="sm">
                  <Link to="/tasks/new">Create Task</Link>
                </Button>
              ) : null
            }
            footer={
              query.data && query.data.items.length > 0 ? (
                <Pagination
                  pagination={query.data.pagination}
                  itemLabel="tasks"
                  onPageChange={(nextPage) => updateParam("page", String(nextPage))}
                />
              ) : null
            }
          />
        </section>
      )}
    </PageContainer>
  );
}

// Re-export so sibling pages can share the same status ordering.
export const TASK_STATUS_ORDER: TaskStatus[] = ["active", "completed", "cancelled"];

export function RecentTaskCard({ task }: { task: TaskRecord }) {
  const overdue = isOverdue(task.currentDeadline, task.status);
  return (
    <li className="flex items-start justify-between gap-3 py-3">
      <div className="min-w-0">
        <Link
          to={`/tasks/${task.id}`}
          className="block truncate font-label text-label-md text-foreground hover:text-primary hover:underline"
        >
          {task.title}
        </Link>
        <p className="mt-0.5 font-body text-label-sm text-muted-foreground">
          {formatDateTime(task.createdAt)} · {formatDate(task.currentDeadline)}
          {overdue ? " · Overdue" : ""}
        </p>
      </div>
      <StatusBadge kind="task" value={task.status} />
    </li>
  );
}

export function TaskOverviewPage() {
  usePageTitle("Task Overview");
  const permissions = useAuthStore((state) => state.permissions);
  const canCreate = canCreateTask({ permissions });
  const canSeeRequests = canViewRequests({ permissions });

  const overviewQuery = useQuery({
    queryKey: queryKeys.tasks.list({ page: 1, limit: 5, scope: "overview" }),
    queryFn: () => listTasks({ page: 1, limit: 5 }),
  });
  const recentQuery = useQuery({
    queryKey: queryKeys.tasks.list({ page: 1, limit: 5, scope: "overview-recent" }),
    queryFn: () => listTasks({ page: 1, limit: 5 }),
  });
  const statusQueries = useQueries({
    queries: (["active", "completed", "cancelled"] as TaskStatus[]).map((status) => ({
      queryKey: queryKeys.tasks.list({ page: 1, limit: 1, status, scope: "overview-status" }),
      queryFn: () => listTasks({ status, page: 1, limit: 1 }),
    })),
  });
  const total = overviewQuery.data?.pagination.total ?? 0;
  const active = statusQueries[0]?.data?.pagination.total ?? 0;
  const completed = statusQueries[1]?.data?.pagination.total ?? 0;
  const cancelled = statusQueries[2]?.data?.pagination.total ?? 0;
  const loadingCounts = statusQueries.some((result) => result.isLoading) || overviewQuery.isLoading;
  const recent = recentQuery.data?.items ?? [];

  return (
    <PageContainer>
      <PageHeader
        title="Task Overview"
        description="A summary of tasks within your authorized scope, derived from live task records."
        actions={
          <>
            <Button asChild variant="secondary">
              <Link to="/tasks">View All Tasks</Link>
            </Button>
            {canCreate ? (
              <Button asChild>
                <Link to="/tasks/new">
                  <Plus aria-hidden="true" />
                  Create Task
                </Link>
              </Button>
            ) : null}
          </>
        }
      />

      {overviewQuery.isError ? (
        <ErrorState
          title="Unable to load task overview"
          message={errorMessage(overviewQuery.error)}
          onRetry={() => void overviewQuery.refetch()}
        />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <SummaryCard
              label="All Tasks"
              value={total}
              icon={<ListChecks aria-hidden="true" />}
              loading={loadingCounts}
            />
            <SummaryCard
              label="Active"
              value={active}
              icon={<Clock aria-hidden="true" />}
              tone="info"
              loading={loadingCounts}
            />
            <SummaryCard
              label="Completed"
              value={completed}
              icon={<CheckCircle2 aria-hidden="true" />}
              tone="success"
              loading={loadingCounts}
            />
            <SummaryCard
              label="Cancelled"
              value={cancelled}
              icon={<X aria-hidden="true" />}
              tone="danger"
              loading={loadingCounts}
            />
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <CardHeader>
                <CardTitle>Status Distribution</CardTitle>
              </CardHeader>
              <CardContent className="flex flex-col gap-4">
                {statusQueries.map((result, index) => {
                  const status = TASK_STATUS_ORDER[index]!;
                  const count = result.data?.pagination.total ?? 0;
                  const percentage = total > 0 ? Math.round((count / total) * 100) : 0;
                  return (
                    <div key={status} className="flex flex-col gap-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <StatusBadge kind="task" value={status} />
                        <span className="font-body text-body-sm tabular-nums text-secondary-foreground">
                          {count} {count === 1 ? "task" : "tasks"} · {percentage}%
                        </span>
                      </div>
                      <Progress value={percentage} label={`${status} tasks`} />
                    </div>
                  );
                })}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Quick Actions</CardTitle>
              </CardHeader>
              <CardContent className="flex flex-col gap-2">
                <Button asChild variant="secondary" className="justify-start">
                  <Link to="/tasks">All Tasks</Link>
                </Button>
                <Button asChild variant="secondary" className="justify-start">
                  <Link to="/tasks?status=active">Active Tasks</Link>
                </Button>
                {canSeeRequests ? (
                  <Button asChild variant="secondary" className="justify-start">
                    <Link to="/requests">Reassignment Requests</Link>
                  </Button>
                ) : null}
                {canCreate ? (
                  <Button asChild className="justify-start">
                    <Link to="/tasks/new">
                      <Plus aria-hidden="true" />
                      Create New Task
                    </Link>
                  </Button>
                ) : null}
              </CardContent>
            </Card>

            <Card className="lg:col-span-3">
              <CardHeader>
                <CardTitle>Recent Tasks</CardTitle>
              </CardHeader>
              <CardContent>
                {recentQuery.isLoading ? (
                  <div className="flex flex-col gap-3">
                    {Array.from({ length: 4 }).map((_, index) => (
                      <div key={index} className="h-10 animate-pulse rounded-sm bg-surface-secondary" />
                    ))}
                  </div>
                ) : recent.length === 0 ? (
                  <EmptyState
                    title="No tasks yet"
                    description="Tasks created within your scope will appear here."
                    icon={<ListChecks className="size-5" aria-hidden="true" />}
                  />
                ) : (
                  <ul className="divide-y divide-border">
                    {recent.map((task) => (
                      <RecentTaskCard key={task.id} task={task} />
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          </div>
        </>
      )}
    </PageContainer>
  );
}
