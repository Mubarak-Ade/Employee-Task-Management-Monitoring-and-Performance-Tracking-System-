import { useEffect, useMemo, useState } from "react";
import { Link, Navigate, useSearchParams } from "react-router";
import { useQueries, useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  CheckCircle2,
  Info,
  Search,
  SlidersHorizontal,
  Timer,
  X,
} from "lucide-react";
import {
  EmptyState,
  ErrorState,
  PageContainer,
  PageHeader,
  Pagination,
} from "@/components/shared/page";
import { StatusBadge } from "@/components/shared/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import { listTasks } from "@/features/tasks/api";
import { ProgressDialog } from "@/features/tasks/task-dialogs";
import { useDebouncedValue, usePageTitle } from "@/hooks";
import { queryKeys } from "@/lib/api/keys";
import type {
  TaskAssignment,
  TaskPriority,
  TaskRecord,
  TaskStatus,
} from "@/lib/api/types";
import {
  PERMISSIONS,
  canExecuteAssignment,
  hasPermission,
  type PermissionHolder,
} from "@/lib/permissions";
import { cn, errorMessage, formatDate, isOverdue } from "@/lib/utils";
import { useAuthStore } from "@/stores/auth-store";

const MY_TASK_STATUS_ORDER: TaskStatus[] = ["active", "completed", "cancelled"];
const TASK_STATUS_VALUES: readonly TaskStatus[] = [
  "active",
  "completed",
  "cancelled",
];
const TASK_PRIORITY_VALUES: readonly TaskPriority[] = [
  "low",
  "medium",
  "high",
  "critical",
];

type KpiTone = "default" | "primary" | "success" | "danger";

const KPI_TONE_CLASSES: Record<KpiTone, string> = {
  default: "text-foreground",
  primary: "text-primary",
  success: "text-success",
  danger: "text-danger",
};

function assignmentForUser(
  task: TaskRecord,
  userId: string | undefined,
): TaskAssignment | null {
  if (!userId) return null;
  const mine = task.assignments.filter(
    (assignment) => assignment.employeeId === userId,
  );
  if (mine.length === 0) return null;
  const active = mine.find((assignment) => assignment.status !== "cancelled");
  return active ?? mine[mine.length - 1] ?? null;
}

function parseTaskStatus(value: string | null): TaskStatus | "" {
  return TASK_STATUS_VALUES.includes(value as TaskStatus)
    ? (value as TaskStatus)
    : "";
}

function parseTaskPriority(value: string | null): TaskPriority | "" {
  return TASK_PRIORITY_VALUES.includes(value as TaskPriority)
    ? (value as TaskPriority)
    : "";
}

export function MyTasksPage() {
  usePageTitle("My Tasks");
  const [searchParams, setSearchParams] = useSearchParams();
  const user = useAuthStore((state) => state.user);
  const permissions = useAuthStore((state) => state.permissions);
  const actor: PermissionHolder = useMemo(
    () => ({
      id: user?.id ?? "",
      role: user?.role ?? "",
      departmentId: user?.departmentId ?? null,
      permissions,
    }),
    [user, permissions],
  );
  const canViewAssigned =
    hasPermission(actor, PERMISSIONS.TASKS_VIEW_ASSIGNED) ||
    hasPermission(actor, PERMISSIONS.ASSIGNMENTS_EXECUTE);
  const canSubmitReports = hasPermission(
    actor,
    PERMISSIONS.TASK_REPORTS_SUBMIT,
  );

  const page = Math.max(1, Number(searchParams.get("page") ?? "1") || 1);
  const searchParam = searchParams.get("search") ?? "";
  const statusParam = parseTaskStatus(searchParams.get("status"));
  const priorityParam = parseTaskPriority(searchParams.get("priority"));
  const [searchInput, setSearchInput] = useState(searchParam);
  const [progressTarget, setProgressTarget] = useState<TaskAssignment | null>(
    null,
  );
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
    queryKey: queryKeys.tasks.list({ ...params, scope: "my-tasks" }),
    queryFn: () => listTasks(params),
    enabled: canViewAssigned,
  });

  const countQueries = useQueries({
    queries: MY_TASK_STATUS_ORDER.map((status) => ({
      queryKey: queryKeys.tasks.list({
        page: 1,
        limit: 1,
        status,
        scope: "my-tasks-count",
      }),
      queryFn: () => listTasks({ page: 1, limit: 1, status }),
      enabled: canViewAssigned,
    })),
  });

  if (!canViewAssigned) {
    return <Navigate to="/403" replace />;
  }

  const activeCount = countQueries[0]?.data?.pagination.total ?? 0;
  const completedCount = countQueries[1]?.data?.pagination.total ?? 0;
  const cancelledCount = countQueries[2]?.data?.pagination.total ?? 0;
  const totalAssigned = activeCount + completedCount + cancelledCount;
  const countsLoading = countQueries.some((result) => result.isLoading);
  const countsError = countQueries.some((result) => result.isError);

  const rows = query.data?.items ?? [];
  const filteredTotal = query.data?.pagination.total ?? 0;
  const hasFilters = Boolean(searchParam || statusParam || priorityParam);

  const kpis: Array<{
    label: string;
    value: number;
    helper: string;
    tone: KpiTone;
  }> = [
    {
      label: "Assigned to Me",
      value: totalAssigned,
      helper: "All assigned tasks",
      tone: "default",
    },
    {
      label: "Active",
      value: activeCount,
      helper: "Currently active tasks",
      tone: "primary",
    },
    {
      label: "Completed",
      value: completedCount,
      helper: "Finished tasks",
      tone: "success",
    },
    {
      label: "Cancelled",
      value: cancelledCount,
      helper: "No longer active",
      tone: "danger",
    },
  ];

  const updateFilter = (key: "status" | "priority", value: string) => {
    setSearchParams((previous) => {
      const next = new URLSearchParams(previous);
      if (value) next.set(key, value);
      else next.delete(key);
      next.set("page", "1");
      return next;
    });
  };

  const updatePage = (nextPage: number) => {
    setSearchParams((previous) => {
      const next = new URLSearchParams(previous);
      if (nextPage > 1) next.set("page", String(nextPage));
      else next.delete("page");
      return next;
    });
  };

  const clearFilters = () => {
    setSearchInput("");
    // Keep the current search parameter until the debounced input catches up.
    setSearchParams((previous) => {
      const next = new URLSearchParams(previous);
      next.delete("status");
      next.delete("priority");
      next.delete("page");
      return next;
    });
  };

  return (
    <PageContainer>
      <PageHeader
        title="My Tasks"
        description="Manage your assigned tasks, update progress inline, and open Task Details to submit completed work."
        actions={
          <span className="inline-flex items-center gap-1.5 rounded border border-border bg-card px-3 py-1.5 font-label text-label-sm text-secondary-foreground">
            <Info className="size-3.5 text-primary" aria-hidden="true" />
            Work submission is handled inside Task Details
          </span>
        }
      />

      <section
        aria-label="My task metrics"
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"
      >
        {kpis.map((kpi) => (
          <article
            key={kpi.label}
            className="flex flex-col gap-1 rounded-md border border-border bg-card p-5 shadow-sm"
          >
            <span className="font-label text-label-md text-secondary-foreground">
              {kpi.label}
            </span>
            {countsLoading ? (
              <span
                className="my-0.5 block h-8 w-16 animate-pulse rounded-sm bg-surface-secondary"
                aria-hidden="true"
              />
            ) : (
              <span
                className={cn(
                  "font-headline text-headline-lg tabular-nums",
                  KPI_TONE_CLASSES[kpi.tone],
                )}
              >
                {countsError ? "—" : kpi.value}
              </span>
            )}
            <span className="font-label text-label-sm text-muted-foreground">
              {kpi.helper}
            </span>
          </article>
        ))}
      </section>

      <section
        aria-label="Search and filter my tasks"
        className="flex flex-col gap-3 rounded-md border border-border bg-card p-4 shadow-sm md:flex-row md:items-center md:justify-between"
      >
        <div className="w-full max-w-md">
          <label htmlFor="my-task-search" className="sr-only">
            Search my tasks
          </label>
          <Input
            id="my-task-search"
            type="search"
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
            placeholder="Search by task title or description..."
            leadingIcon={<Search />}
            className="bg-surface-secondary"
          />
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <div className="min-w-40">
            <label htmlFor="my-task-status-filter" className="sr-only">
              Filter by task status
            </label>
            <Select
              id="my-task-status-filter"
              value={statusParam}
              onChange={(event) => updateFilter("status", event.target.value)}
            >
              <option value="">All Statuses</option>
              <option value="active">Active</option>
              <option value="completed">Completed</option>
              <option value="cancelled">Cancelled</option>
            </Select>
          </div>
          <div className="min-w-40">
            <label htmlFor="my-task-priority-filter" className="sr-only">
              Filter by priority
            </label>
            <Select
              id="my-task-priority-filter"
              value={priorityParam}
              onChange={(event) => updateFilter("priority", event.target.value)}
            >
              <option value="">All Priorities</option>
              <option value="critical">Critical</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </Select>
          </div>
        </div>
      </section>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p
          className="font-body text-body-sm tabular-nums text-muted-foreground"
          aria-live="polite"
        >
          {query.isLoading
            ? "Loading your tasks..."
            : query.isError
              ? "Unable to load your tasks."
              : `${filteredTotal} assigned task${filteredTotal === 1 ? "" : "s"} found${hasFilters ? " with current filters" : ""}.`}
        </p>
        {hasFilters ? (
          <Button type="button" variant="ghost" size="sm" onClick={clearFilters}>
            <X aria-hidden="true" />
            Reset Filters
          </Button>
        ) : null}
      </div>

      {query.isError ? (
        <ErrorState
          title="Unable to load your tasks"
          message={errorMessage(
            query.error,
            "Your assigned tasks could not be loaded.",
          )}
          onRetry={() => void query.refetch()}
        />
      ) : query.isLoading ? (
        <div
          role="status"
          aria-label="Loading your tasks"
          className="flex flex-col gap-4"
        >
          <span className="sr-only">Loading your tasks...</span>
          {Array.from({ length: 3 }).map((_, index) => (
            <div
              key={index}
              className="h-40 animate-pulse rounded-md border border-border bg-card"
            />
          ))}
        </div>
      ) : rows.length === 0 ? (
        <div className="rounded-md border border-border bg-card shadow-sm">
          <EmptyState
            title={
              hasFilters
                ? "No tasks match these filters"
                : "No tasks assigned to you"
            }
            description={
              hasFilters
                ? "Try a different search term or reset the filters."
                : "When a supervisor assigns you work, it will appear here."
            }
            icon={<Timer className="size-5" aria-hidden="true" />}
            action={
              hasFilters ? (
                <Button variant="secondary" size="sm" onClick={clearFilters}>
                  Clear filters
                </Button>
              ) : null
            }
          />
        </div>
      ) : (
        <>
          <section
            aria-label="Assigned tasks"
            className="flex flex-col gap-4"
          >
            {rows.map((task) => {
              const assignment = assignmentForUser(task, user?.id);
              const progress = assignment?.progressPercent ?? 0;
              const overdue = isOverdue(task.currentDeadline, task.status);
              const canUpdateProgress = Boolean(
                assignment &&
                  task.status === "active" &&
                  assignment.status === "in_progress" &&
                  canExecuteAssignment(actor, assignment.employeeId),
              );
              const canSubmitWork = Boolean(
                assignment &&
                  task.status === "active" &&
                  assignment.status === "in_progress" &&
                  assignment.employeeId === actor.id &&
                  canSubmitReports,
              );

              return (
                <article
                  key={task.id}
                  className="flex flex-col gap-5 rounded-md border border-border bg-card p-5 shadow-sm lg:flex-row lg:items-center lg:justify-between"
                >
                  <div className="flex min-w-0 flex-1 flex-col gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      {assignment?.responsibilityTitle ? (
                        <span
                          className="font-label text-label-sm text-primary"
                          title={assignment.responsibilityDescription ?? undefined}
                        >
                          {assignment.responsibilityTitle}
                        </span>
                      ) : null}
                      <StatusBadge kind="priority" value={task.priority} />
                      {assignment ? (
                        <StatusBadge
                          kind="assignment"
                          value={assignment.status}
                        />
                      ) : (
                        <Badge variant="neutral">No assignment</Badge>
                      )}
                      <span className="inline-flex flex-wrap items-center gap-2">
                        <span
                          className={cn(
                            "font-label text-label-sm tabular-nums",
                            overdue
                              ? "font-medium text-danger"
                              : "text-muted-foreground",
                          )}
                        >
                          Due {formatDate(task.currentDeadline)}
                        </span>
                        {overdue ? (
                          <Badge variant="danger">Overdue</Badge>
                        ) : null}
                      </span>
                    </div>
                    <h2 className="font-headline text-headline-sm text-foreground">
                      <Link
                        to={`/tasks/${task.id}`}
                        className="hover:text-primary hover:underline"
                      >
                        {task.title}
                      </Link>
                    </h2>
                    <p className="font-body text-body-sm text-secondary-foreground">
                      {task.description}
                    </p>
                  </div>

                  <div className="flex shrink-0 flex-col gap-4 sm:flex-row sm:items-center lg:w-auto">
                    <div className="flex w-full flex-col gap-1 sm:w-44">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-label text-label-sm text-secondary-foreground">
                          Progress
                        </span>
                        <span className="font-label text-label-sm tabular-nums text-foreground">
                          {progress}%
                        </span>
                      </div>
                      <Progress
                        value={progress}
                        label={`${task.title} progress`}
                      />
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {canUpdateProgress && assignment ? (
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          aria-label={`Update progress for ${task.title}`}
                          onClick={() => setProgressTarget(assignment)}
                        >
                          <SlidersHorizontal aria-hidden="true" />
                          Update Progress
                        </Button>
                      ) : null}
                      <Button
                        asChild
                        variant="secondary"
                        size="sm"
                        className="text-primary"
                      >
                        <Link
                          to={`/tasks/${task.id}`}
                          aria-label={`Task details for ${task.title}`}
                        >
                          Task Details
                          <ArrowRight aria-hidden="true" />
                        </Link>
                      </Button>
                      {canSubmitWork ? (
                        <Button asChild size="sm">
                          <Link
                            to={`/tasks/${task.id}`}
                            aria-label={`Submit work for ${task.title}`}
                          >
                            <CheckCircle2 aria-hidden="true" />
                            Submit Work
                          </Link>
                        </Button>
                      ) : null}
                    </div>
                  </div>
                </article>
              );
            })}
          </section>

          {query.data && query.data.items.length > 0 ? (
            <div className="overflow-hidden rounded-md border border-border bg-card shadow-sm [&>nav]:border-t-0">
              <Pagination
                pagination={query.data.pagination}
                itemLabel="assigned tasks"
                onPageChange={updatePage}
              />
            </div>
          ) : null}
        </>
      )}

      {progressTarget ? (
        <ProgressDialog
          open
          onOpenChange={(open) => {
            if (!open) setProgressTarget(null);
          }}
          assignment={progressTarget}
        />
      ) : null}
    </PageContainer>
  );
}
