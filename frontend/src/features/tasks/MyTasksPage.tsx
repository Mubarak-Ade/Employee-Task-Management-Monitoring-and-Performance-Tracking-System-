import { useEffect, useMemo, useState } from "react";
import { Navigate, useSearchParams } from "react-router";
import { Info, Timer, X } from "lucide-react";
import {
  EmptyState,
  ErrorState,
  PageContainer,
  PageHeader,
  Pagination,
} from "@/components/shared/page";
import { Button } from "@/components/ui/button";
import { MyTaskCard } from "@/features/tasks/components/MyTaskCard";
import { MyTasksFilters } from "@/features/tasks/components/MyTasksFilters";
import { MyTasksMetrics } from "@/features/tasks/components/MyTasksMetrics";
import {
  assignmentForUser,
  parseTaskPriority,
  parseTaskStatus,
} from "@/features/tasks/helpers";
import {
  useMyTasksQuery,
  useMyTaskStatusCounts,
} from "@/features/tasks/queries";
import { ProgressDialog } from "@/features/tasks/task-dialogs";
import { useDebouncedValue, usePageTitle } from "@/hooks";
import type { TaskAssignment } from "@/lib/api/types";
import {
  PERMISSIONS,
  hasPermission,
  type PermissionHolder,
} from "@/lib/permissions";
import { errorMessage } from "@/lib/utils";
import { useAuthStore } from "@/stores/auth-store";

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

  const query = useMyTasksQuery(params, canViewAssigned);
  const countQueries = useMyTaskStatusCounts(canViewAssigned);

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

  const kpis = [
    {
      label: "Assigned to Me",
      value: totalAssigned,
      helper: "All assigned tasks",
      tone: "default" as const,
    },
    {
      label: "Active",
      value: activeCount,
      helper: "Currently active tasks",
      tone: "primary" as const,
    },
    {
      label: "Completed",
      value: completedCount,
      helper: "Finished tasks",
      tone: "success" as const,
    },
    {
      label: "Cancelled",
      value: cancelledCount,
      helper: "No longer active",
      tone: "danger" as const,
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
    // Removing it immediately would let the stale debounced value re-add it.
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

      <MyTasksMetrics
        kpis={kpis}
        loading={countsLoading}
        error={countsError}
      />

      <MyTasksFilters
        searchInput={searchInput}
        onSearchChange={setSearchInput}
        statusParam={statusParam}
        priorityParam={priorityParam}
        onFilterChange={updateFilter}
      />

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
            {rows.map((task) => (
              <MyTaskCard
                key={task.id}
                task={task}
                assignment={assignmentForUser(task, user?.id)}
                actor={actor}
                canSubmitReports={canSubmitReports}
                onUpdateProgress={setProgressTarget}
              />
            ))}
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
