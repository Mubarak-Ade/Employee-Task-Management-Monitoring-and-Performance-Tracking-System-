import { useMemo, useState } from "react";
import { Link, useParams } from "react-router";
import {
  ArrowLeft,
  Pencil,
  Plus,
  ShieldAlert,
  XCircle,
} from "lucide-react";
import { ReasonDialog } from "@/components/shared/dialogs";
import {
  ErrorState,
  PageContainer,
  PageHeader,
  PageLoading,
} from "@/components/shared/page";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { AssignmentPanel } from "@/features/tasks/components/AssignmentPanel";
import { TaskActivityHistoryCard } from "@/features/tasks/components/TaskActivityHistoryCard";
import { TaskAssignmentSummaryCard } from "@/features/tasks/components/TaskAssignmentSummaryCard";
import { TaskProgressCard } from "@/features/tasks/components/TaskProgressCard";
import { TaskSummaryCard } from "@/features/tasks/components/TaskSummaryCard";
import {
  AddAssignmentsDialog,
  EditTaskDialog,
} from "@/features/tasks/task-dialogs";
import {
  useCancelTaskMutation,
  useTaskDetailQuery,
  useTaskHistoryQuery,
} from "@/features/tasks/queries";
import { usePageTitle } from "@/hooks";
import type { PermissionHolder } from "@/lib/permissions";
import {
  PERMISSIONS,
  canCancelTask,
  canUpdateTask,
  hasPermission,
} from "@/lib/permissions";
import { errorMessage, isOverdue } from "@/lib/utils";
import { useAuthStore } from "@/stores/auth-store";

export function TaskDetailPage() {
  const { id } = useParams<{ id: string }>();
  usePageTitle("Task Details");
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

  const [editOpen, setEditOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);

  const taskQuery = useTaskDetailQuery(id);
  const task = taskQuery.data;
  const historyQuery = useTaskHistoryQuery(task?.id);
  const cancelMutation = useCancelTaskMutation();

  if (!id || taskQuery.isLoading) {
    return (
      <PageContainer>
        <PageLoading label="Loading task details…" />
      </PageContainer>
    );
  }

  if (taskQuery.isError || !task) {
    return (
      <PageContainer>
        <ErrorState
          title="Unable to load this task"
          message={errorMessage(
            taskQuery.error,
            "The task could not be loaded or you do not have access to it.",
          )}
          onRetry={() => void taskQuery.refetch()}
        />
      </PageContainer>
    );
  }

  const taskActive = task.status === "active";
  const isCreator = task.createdBy === actor.id;
  const canEdit = taskActive && canUpdateTask(actor, task);
  const canCancel = taskActive && canCancelTask(actor, task);
  const canAddAssignments =
    taskActive && isCreator && hasPermission(actor, PERMISSIONS.TASKS_ASSIGN);
  const overdue = isOverdue(task.currentDeadline, task.status);
  const deadlineExtended =
    new Date(task.currentDeadline).getTime() !==
    new Date(task.originalDeadline).getTime();
  const history = [...(historyQuery.data ?? [])].reverse();

  return (
    <PageContainer>
      <PageHeader
        title={task.title}
        breadcrumbs={[{ label: "Tasks", to: "/tasks" }, { label: task.title }]}
        actions={
          <>
            <Button asChild variant="secondary">
              <Link to="/tasks">
                <ArrowLeft aria-hidden="true" />
                Back to Tasks
              </Link>
            </Button>
            {canEdit ? (
              <Button type="button" variant="secondary" onClick={() => setEditOpen(true)}>
                <Pencil aria-hidden="true" />
                Edit Task
              </Button>
            ) : null}
            {canAddAssignments ? (
              <Button type="button" variant="secondary" onClick={() => setAddOpen(true)}>
                <Plus aria-hidden="true" />
                Add Assignment
              </Button>
            ) : null}
            {canCancel ? (
              <Button
                type="button"
                variant="danger-outline"
                onClick={() => setCancelOpen(true)}
              >
                <XCircle aria-hidden="true" />
                Cancel Task
              </Button>
            ) : null}
          </>
        }
      />

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <div className="flex flex-col gap-6 xl:col-span-2">
          <TaskSummaryCard
            task={task}
            overdue={overdue}
            deadlineExtended={deadlineExtended}
          />

          <section className="flex flex-col gap-4" aria-labelledby="assignments-heading">
            <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-col gap-1">
                <h2
                  id="assignments-heading"
                  className="font-headline text-headline-md text-foreground"
                >
                  Assignments ({task.assignments.length})
                </h2>
                <p className="font-body text-body-sm text-muted-foreground">
                  Execution progress, task reports and time tracking for each assigned employee.
                </p>
              </div>
              {canAddAssignments ? (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setAddOpen(true)}
                >
                  <Plus aria-hidden="true" />
                  Add Assignment
                </Button>
              ) : null}
            </div>

            {task.assignments.length === 0 ? (
              <Card>
                <CardContent className="px-6 py-10 text-center font-body text-body-sm text-muted-foreground">
                  This task has no assignments.
                </CardContent>
              </Card>
            ) : (
              <div className="flex flex-col gap-4">
                {task.assignments.map((assignment) => (
                  <AssignmentPanel
                    key={assignment.id}
                    task={task}
                    assignment={assignment}
                    actor={actor}
                  />
                ))}
              </div>
            )}
          </section>
        </div>

        <aside className="flex flex-col gap-6">
          <TaskProgressCard task={task} />
          <TaskAssignmentSummaryCard task={task} />
          <TaskActivityHistoryCard
            history={history}
            isLoading={historyQuery.isLoading}
            error={historyQuery.isError ? historyQuery.error : null}
            onRetry={() => void historyQuery.refetch()}
          />

          {task.status === "cancelled" ? (
            <Card>
              <CardContent className="flex items-start gap-2 p-4 font-body text-body-sm text-secondary-foreground">
                <ShieldAlert className="mt-0.5 size-4 shrink-0 text-danger" aria-hidden="true" />
                This task was cancelled. Assignments, reports, time entries and history remain
                available for reference.
              </CardContent>
            </Card>
          ) : null}
        </aside>
      </div>

      <EditTaskDialog open={editOpen} onOpenChange={setEditOpen} task={task} />
      <AddAssignmentsDialog open={addOpen} onOpenChange={setAddOpen} task={task} />
      <ReasonDialog
        open={cancelOpen}
        onOpenChange={setCancelOpen}
        title="Cancel Task"
        description="Cancelling the task stops all active assignments, closes running timers and prevents further work. Active assignees are notified. This cannot be undone."
        label="Cancellation reason"
        placeholder="Explain why this task is being cancelled…"
        submitLabel="Cancel Task"
        submitVariant="danger"
        loading={cancelMutation.isPending}
        onSubmit={async (reason) => {
          try {
            await cancelMutation.mutateAsync({ taskId: task.id, reason });
            setCancelOpen(false);
          } catch {
            // Error feedback is handled by the mutation hook.
          }
        }}
      />
    </PageContainer>
  );
}
