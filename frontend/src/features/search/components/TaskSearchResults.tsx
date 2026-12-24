import { Link } from "react-router";
import { CheckSquare } from "lucide-react";
import { StatusBadge } from "@/components/shared/status-badge";
import { ResultSection } from "@/features/search/components/ResultSection";
import type { TaskRecord } from "@/lib/api/types";
import { canViewTask, type PermissionHolder } from "@/lib/permissions";
import { formatDate, isOverdue, truncate } from "@/lib/utils";

export function TaskSearchResults({
  items,
  total,
  query,
  holder,
}: {
  items: TaskRecord[];
  total: number;
  query: string;
  holder: PermissionHolder;
}) {
  const canOpenTask = (task: TaskRecord) =>
    canViewTask(holder, {
      createdBy: task.createdBy,
      assigneeIds: task.assignments.map((assignment) => assignment.employeeId),
    });

  return (
    <ResultSection
      title="Tasks"
      icon={<CheckSquare aria-hidden="true" />}
      total={total}
      seeAllPath={`/tasks?search=${encodeURIComponent(query)}`}
      isEmpty={items.length === 0}
    >
      <ul className="divide-y divide-border">
        {items.map((task) => {
          const open = canOpenTask(task);
          const overdue = isOverdue(task.currentDeadline, task.status);
          return (
            <li
              key={task.id}
              className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-start sm:justify-between sm:px-5"
            >
              <div className="min-w-0">
                {open ? (
                  <Link
                    to={`/tasks/${task.id}`}
                    className="block truncate font-label text-label-md text-foreground hover:text-primary hover:underline"
                  >
                    {task.title}
                  </Link>
                ) : (
                  <span className="block truncate font-label text-label-md text-foreground">
                    {task.title}
                  </span>
                )}
                <p className="max-w-2xl truncate font-body text-body-sm text-muted-foreground">
                  {truncate(task.description, 120)}
                </p>
                <p className="mt-1 font-body text-label-sm text-muted-foreground">
                  Deadline {formatDate(task.currentDeadline, "MMM d, yyyy")}
                  {overdue ? (
                    <span className="text-danger"> · Overdue</span>
                  ) : null}
                </p>
              </div>
              <div className="flex shrink-0 flex-wrap items-center gap-2">
                <StatusBadge kind="priority" value={task.priority} />
                <StatusBadge kind="task" value={task.status} />
              </div>
            </li>
          );
        })}
      </ul>
    </ResultSection>
  );
}
