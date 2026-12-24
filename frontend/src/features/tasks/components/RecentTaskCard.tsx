import { Link } from "react-router";
import { StatusBadge } from "@/components/shared/status-badge";
import type { TaskRecord } from "@/lib/api/types";
import { formatDate, formatDateTime, isOverdue } from "@/lib/utils";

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
