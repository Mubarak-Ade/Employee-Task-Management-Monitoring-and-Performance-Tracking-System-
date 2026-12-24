import { Link } from "react-router";
import { ArrowRight, CheckCircle2, SlidersHorizontal } from "lucide-react";
import { StatusBadge } from "@/components/shared/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/card";
import type { TaskAssignment, TaskRecord } from "@/lib/api/types";
import {
  canExecuteAssignment,
  type PermissionHolder,
} from "@/lib/permissions";
import { cn, formatDate, isOverdue } from "@/lib/utils";

export function MyTaskCard({
  task,
  assignment,
  actor,
  canSubmitReports,
  onUpdateProgress,
}: {
  task: TaskRecord;
  assignment: TaskAssignment | null;
  actor: PermissionHolder;
  canSubmitReports: boolean;
  onUpdateProgress: (assignment: TaskAssignment) => void;
}) {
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
    <article className="flex flex-col gap-5 rounded-md border border-border bg-card p-5 shadow-sm lg:flex-row lg:items-center lg:justify-between">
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
            <StatusBadge kind="assignment" value={assignment.status} />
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
            {overdue ? <Badge variant="danger">Overdue</Badge> : null}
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
          <Progress value={progress} label={`${task.title} progress`} />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canUpdateProgress && assignment ? (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              aria-label={`Update progress for ${task.title}`}
              onClick={() => onUpdateProgress(assignment)}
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
}
