import { StatusBadge } from "@/components/shared/status-badge";
import { Card, CardContent, CardHeader, CardTitle, Progress } from "@/components/ui/card";
import { taskProgressPercent } from "@/features/tasks/helpers";
import type { TaskRecord } from "@/lib/api/types";

const ASSIGNMENT_STATUS_ORDER = [
  "assigned",
  "in_progress",
  "paused",
  "submitted",
  "completed",
  "cancelled",
] as const;

export function TaskProgressCard({ task }: { task: TaskRecord }) {
  const overallProgress = taskProgressPercent(task);
  const statusCounts = ASSIGNMENT_STATUS_ORDER.map((status) => ({
    status,
    count: task.assignments.filter((assignment) => assignment.status === status).length,
  })).filter((item) => item.count > 0);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Task Progress</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <div className="flex items-end justify-between gap-2">
          <span className="font-headline text-headline-lg tabular-nums text-foreground">
            {overallProgress}%
          </span>
          <span className="pb-1 font-body text-body-sm text-muted-foreground">
            average assignment progress
          </span>
        </div>
        <Progress value={overallProgress} label="Overall task progress" />
        <ul className="flex flex-col gap-2 border-t border-border pt-4">
          {statusCounts.length === 0 ? (
            <li className="font-body text-body-sm text-muted-foreground">
              No assignments recorded.
            </li>
          ) : (
            statusCounts.map((item) => (
              <li
                key={item.status}
                className="flex items-center justify-between gap-3"
              >
                <StatusBadge kind="assignment" value={item.status} />
                <span className="font-label text-label-md tabular-nums text-foreground">
                  {item.count}
                </span>
              </li>
            ))
          )}
        </ul>
      </CardContent>
    </Card>
  );
}
