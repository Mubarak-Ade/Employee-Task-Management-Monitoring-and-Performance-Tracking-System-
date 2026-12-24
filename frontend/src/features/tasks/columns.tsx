import { Link } from "react-router";
import { Eye } from "lucide-react";
import type { DataTableColumn } from "@/components/shared/data-table";
import { StatusBadge } from "@/components/shared/status-badge";
import { Badge } from "@/components/ui/badge";
import { Avatar } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { formatTimelineDate } from "@/features/tasks/helpers";
import type { TaskRecord } from "@/lib/api/types";
import {
  cn,
  formatDate,
  fullName,
  initials,
  isOverdue,
  truncate,
} from "@/lib/utils";

export function getTaskColumns(): DataTableColumn<TaskRecord>[] {
  return [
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
}
