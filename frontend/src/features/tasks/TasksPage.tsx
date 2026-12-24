import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { ListChecks, Plus, Timer } from "lucide-react";
import { DataTable } from "@/components/shared/data-table";
import {
  ErrorState,
  PageContainer,
  PageHeader,
  Pagination,
} from "@/components/shared/page";
import { Button } from "@/components/ui/button";
import { getTaskColumns } from "@/features/tasks/columns";
import { TasksPageFilters } from "@/features/tasks/components/TasksPageFilters";
import { useTasksQuery } from "@/features/tasks/queries";
import { useDebouncedValue, usePageTitle } from "@/hooks";
import type { TaskPriority, TaskStatus } from "@/lib/api/types";
import {
  PERMISSIONS,
  canCreateTask,
} from "@/lib/permissions";
import { errorMessage } from "@/lib/utils";
import { useAuthStore } from "@/stores/auth-store";

export { taskProgressPercent, TASK_STATUS_ORDER } from "@/features/tasks/helpers";
export { TaskOverviewPage } from "@/features/tasks/components/TaskOverviewPage";

export function TasksPage() {
  usePageTitle("All Tasks");
  const [searchParams, setSearchParams] = useSearchParams();
  const hasPermission = useAuthStore((state) => state.hasPermission);
  const permissions = useAuthStore((state) => state.permissions);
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

  const query = useTasksQuery(params);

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

      <TasksPageFilters
        searchInput={searchInput}
        onSearchChange={setSearchInput}
        statusParam={statusParam}
        priorityParam={priorityParam}
        onUpdateParam={updateParam}
        onClearFilters={clearFilters}
        hasFilters={hasFilters}
        isLoading={query.isLoading}
        isError={query.isError}
        total={total}
      />

      {query.isError ? (
        <ErrorState
          title="Unable to load tasks"
          message={errorMessage(query.error, "The task list could not be loaded.")}
          onRetry={() => void query.refetch()}
        />
      ) : (
        <section className="overflow-hidden rounded-md border border-border bg-card shadow-sm">
          <DataTable
            columns={getTaskColumns()}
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
