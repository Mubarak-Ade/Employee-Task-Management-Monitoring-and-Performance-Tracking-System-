import { Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import type { TaskPriority, TaskStatus } from "@/lib/api/types";

export function TasksPageFilters({
  searchInput,
  onSearchChange,
  statusParam,
  priorityParam,
  onUpdateParam,
  onClearFilters,
  hasFilters,
  isLoading,
  isError,
  total,
}: {
  searchInput: string;
  onSearchChange: (value: string) => void;
  statusParam: TaskStatus | "";
  priorityParam: TaskPriority | "";
  onUpdateParam: (key: string, value: string) => void;
  onClearFilters: () => void;
  hasFilters: boolean;
  isLoading: boolean;
  isError: boolean;
  total: number;
}) {
  return (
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
            onChange={(event) => onSearchChange(event.target.value)}
            placeholder="Search by task title or description..."
            leadingIcon={<Search />}
            className="bg-background"
          />
        </div>
        <Button
          type="button"
          variant="secondary"
          size="md"
          onClick={onClearFilters}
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
            onChange={(event) => onUpdateParam("status", event.target.value)}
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
            onChange={(event) => onUpdateParam("priority", event.target.value)}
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
            {isLoading
              ? "Loading tasks..."
              : isError
                ? "Unable to load tasks."
                : `${total} task${total === 1 ? "" : "s"} found${hasFilters ? " with current filters" : ""}.`}
          </p>
        </div>
      </div>
    </section>
  );
}
