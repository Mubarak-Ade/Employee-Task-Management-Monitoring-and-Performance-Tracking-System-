import { Search } from "lucide-react";
import { Input, Select } from "@/components/ui/input";
import type { TaskPriority, TaskStatus } from "@/lib/api/types";

export function MyTasksFilters({
  searchInput,
  onSearchChange,
  statusParam,
  priorityParam,
  onFilterChange,
}: {
  searchInput: string;
  onSearchChange: (value: string) => void;
  statusParam: TaskStatus | "";
  priorityParam: TaskPriority | "";
  onFilterChange: (key: "status" | "priority", value: string) => void;
}) {
  return (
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
          onChange={(event) => onSearchChange(event.target.value)}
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
            onChange={(event) => onFilterChange("status", event.target.value)}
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
            onChange={(event) => onFilterChange("priority", event.target.value)}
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
  );
}
