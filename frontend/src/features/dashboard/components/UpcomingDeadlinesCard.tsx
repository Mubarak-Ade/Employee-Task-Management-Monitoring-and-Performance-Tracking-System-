import { Link } from "react-router";
import { Clock } from "lucide-react";
import { ErrorState } from "@/components/shared/page";
import { ListEmpty } from "@/features/dashboard/components/ListEmpty";
import { ListSkeleton } from "@/features/dashboard/components/ListSkeleton";
import { SurfaceCard } from "@/features/dashboard/components/SurfaceCard";
import { assigneeSummary, deadlineMeta } from "@/features/dashboard/helpers";
import type { TaskRecord } from "@/lib/api/types";
import { cn } from "@/lib/utils";

export function UpcomingDeadlinesCard({
  deadlines,
  isLoading,
  isError,
  errorText,
  onRetry,
  tasksIncomplete,
  activeTasksLength,
}: {
  deadlines: TaskRecord[];
  isLoading: boolean;
  isError: boolean;
  errorText: string;
  onRetry: () => void;
  tasksIncomplete: boolean;
  activeTasksLength: number;
}) {
  return (
    <SurfaceCard ariaLabelledBy="upcoming-deadlines-heading">
      <div className="flex items-center justify-between gap-3">
        <h2
          id="upcoming-deadlines-heading"
          className="font-headline text-headline-md text-foreground"
        >
          Upcoming Deadlines
        </h2>
        <span className="shrink-0 font-label text-label-sm text-secondary-foreground">
          {tasksIncomplete
            ? `Latest ${activeTasksLength} active tasks`
            : "Next 72 hours"}
        </span>
      </div>

      {isLoading ? (
        <ListSkeleton rows={3} />
      ) : isError ? (
        <ErrorState
          className="py-6"
          title="Unable to load deadlines"
          message={errorText}
          onRetry={onRetry}
        />
      ) : deadlines.length === 0 ? (
        <ListEmpty
          icon={<Clock className="size-4" aria-hidden="true" />}
          title="No deadlines in the next 72 hours"
          description={
            tasksIncomplete
              ? "No upcoming or overdue deadlines were found in the latest active tasks loaded for your scope."
              : "Active tasks with deadlines in the next 72 hours or overdue will appear here."
          }
        />
      ) : (
        <ul className="divide-y divide-border">
          {deadlines.map((task) => {
            const meta = deadlineMeta(task.currentDeadline);
            return (
              <li
                key={task.id}
                className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
              >
                <Link
                  to={`/tasks/${task.id}`}
                  className="flex min-w-0 flex-col rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <span className="truncate font-label text-label-md text-foreground transition-colors hover:text-primary">
                    {task.title}
                  </span>
                  <span className="truncate font-body text-body-sm text-muted-foreground">
                    {assigneeSummary(task)}
                  </span>
                </Link>
                <span
                  className={cn(
                    "inline-flex shrink-0 items-center rounded-sm border bg-card px-2 py-1 font-label text-label-sm tabular-nums",
                    meta.pillClass,
                  )}
                >
                  {meta.label}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </SurfaceCard>
  );
}
