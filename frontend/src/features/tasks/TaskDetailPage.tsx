import { useMemo, useState } from "react";
import { Link, useParams } from "react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Activity,
  ArrowLeft,
  CalendarClock,
  CheckCircle2,
  CircleDot,
  Clock,
  FileText,
  History,
  Pause,
  Pencil,
  Play,
  PlayCircle,
  Plus,
  Send,
  ShieldAlert,
  Timer,
  UserPlus,
  UserX,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { AttachmentList } from "@/features/attachments/components";
import {
  ConfirmDialog,
  ReasonDialog,
  ReviewDialog,
} from "@/components/shared/dialogs";
import {
  DetailGrid,
  ErrorState,
  PageContainer,
  PageHeader,
  PageLoading,
  Pagination,
} from "@/components/shared/page";
import { StatusBadge } from "@/components/shared/status-badge";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Avatar,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Progress,
} from "@/components/ui/card";
import {
  cancelAssignment,
  cancelTask,
  decideTimeAdjustment,
  getTask,
  getTaskHistory,
  listAssignmentTimeEntries,
  listTaskReports,
  listTimeEntryAdjustments,
  reviewTaskReport,
  startAssignment,
  pauseAssignment,
  resumeAssignment,
} from "@/features/tasks/api";
import {
  EXECUTABLE_STATUSES,
  historyActionLabel,
  historyDetail,
  isActiveAssignment,
} from "@/features/tasks/helpers";
import {
  AddAssignmentsDialog,
  EditAssignmentDialog,
  EditTaskDialog,
  ManualTimeDialog,
  ProgressDialog,
  ReassignAssignmentDialog,
  SubmitTaskReportDialog,
  TimeAdjustmentDialog,
} from "@/features/tasks/task-dialogs";
import { taskProgressPercent } from "@/features/tasks/TasksPage";
import { createReassignmentRequest } from "@/features/requests/api";
import { usePageTitle } from "@/hooks";
import { queryKeys } from "@/lib/api/keys";
import type {
  TaskAssignment,
  TaskRecord,
  TaskReport,
  TimeAdjustment,
  TimeEntry,
} from "@/lib/api/types";
import {
  PERMISSIONS,
  canCancelTask,
  canExecuteAssignment,
  canReassignTask,
  canRequestReassignment,
  canRequestTimeAdjustment,
  canReviewTaskReport,
  canReviewTimeAdjustment,
  canUpdateTask,
  canViewTimeEntries,
  canViewTaskReports,
  canViewEmployees,
  hasPermission,
  type PermissionHolder,
} from "@/lib/permissions";
import {
  cn,
  errorMessage,
  formatDateTime,
  formatDuration,
  fullName,
  initials,
  isOverdue,
} from "@/lib/utils";
import { useAuthStore } from "@/stores/auth-store";

function describeExecutionError(error: unknown): string {
  return errorMessage(error, "Unable to update the assignment.");
}

/* ------------------------------------------------------------------ */
/* Time entry row                                                      */
/* ------------------------------------------------------------------ */

function TimeEntryRow({
  task,
  assignment,
  entry,
  actor,
}: {
  task: TaskRecord;
  assignment: TaskAssignment;
  entry: TimeEntry;
  actor: PermissionHolder;
}) {
  const queryClient = useQueryClient();
  const [adjustOpen, setAdjustOpen] = useState(false);
  const [decisionTarget, setDecisionTarget] = useState<{
    adjustment: TimeAdjustment;
    status: "approved" | "rejected";
  } | null>(null);
  const [withdrawTarget, setWithdrawTarget] = useState<TimeAdjustment | null>(null);

  const adjustmentsQuery = useQuery({
    queryKey: queryKeys.tasks.adjustments(entry.id),
    queryFn: () => listTimeEntryAdjustments(entry.id),
  });

  const direct = canReviewTimeAdjustment(actor, task);
  const canRequest = canRequestTimeAdjustment(actor, assignment.employeeId);
  const adjustments = adjustmentsQuery.data ?? [];
  const hasPendingAdjustment = adjustments.some((adjustment) => adjustment.status === "pending");
  const isOpenEntry = entry.endedAt === null;

  const decideMutation = useMutation({
    mutationFn: ({
      adjustmentId,
      status,
      decisionNote,
    }: {
      adjustmentId: string;
      status: "approved" | "rejected" | "withdrawn";
      decisionNote?: string;
    }) =>
      decideTimeAdjustment(adjustmentId, {
        status,
        ...(decisionNote ? { decisionNote } : {}),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.tasks.adjustments(entry.id) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.tasks.all });
    },
  });

  const isTimer = entry.source === "timer";

  return (
    <li className="flex flex-col gap-2 rounded-sm border border-border bg-surface-secondary/40 p-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={cn(
                "inline-flex items-center gap-1 rounded-sm px-2 py-0.5 font-label text-label-sm",
                isTimer
                  ? "bg-primary-tint text-primary"
                  : "bg-surface-secondary text-secondary-foreground",
              )}
            >
              {isTimer ? <PlayCircle className="size-3.5" aria-hidden="true" /> : <Timer className="size-3.5" aria-hidden="true" />}
              {isTimer ? "Timer" : "Manual"}
            </span>
            {isOpenEntry ? (
              <span className="inline-flex items-center gap-1 font-label text-label-sm text-info">
                <CircleDot className="size-3.5" aria-hidden="true" />
                Running
              </span>
            ) : null}
          </div>
          <p className="font-body text-body-sm text-foreground">
            {formatDateTime(entry.startedAt)} →{" "}
            {isOpenEntry ? "In progress" : formatDateTime(entry.endedAt)}
          </p>
          <p className="font-body text-label-sm text-muted-foreground">
            {isOpenEntry
              ? `${formatDuration(entry.elapsedSeconds)} elapsed`
              : `Duration: ${formatDuration(entry.durationSeconds)}`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!isOpenEntry && (direct || canRequest) && !hasPendingAdjustment ? (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setAdjustOpen(true)}
            >
              <Pencil aria-hidden="true" />
              {direct ? "Adjust" : "Request Adjustment"}
            </Button>
          ) : null}
          {!isOpenEntry && hasPendingAdjustment ? (
            <span className="font-label text-label-sm text-warning">Adjustment pending</span>
          ) : null}
        </div>
      </div>

      {adjustmentsQuery.isLoading ? (
        <div className="h-4 w-40 animate-pulse rounded-sm bg-surface-secondary" />
      ) : adjustmentsQuery.isError ? (
        <p className="font-body text-label-sm text-danger">
          Unable to load adjustments for this entry.
        </p>
      ) : adjustments.length > 0 ? (
        <ul className="flex flex-col gap-2 border-t border-border pt-2">
          {adjustments.map((adjustment) => {
            const pending = adjustment.status === "pending";
            const canDecide = pending && canReviewTimeAdjustment(actor, task);
            const canWithdraw = pending && adjustment.requestedBy === actor.id;
            return (
              <li
                key={adjustment.id}
                className="flex flex-col gap-1.5 rounded-sm border border-border bg-card p-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge kind="adjustment" value={adjustment.status} />
                    <span className="font-body text-label-sm text-muted-foreground">
                      Requested {formatDateTime(adjustment.createdAt)}
                    </span>
                  </div>
                  {canDecide || canWithdraw ? (
                    <div className="flex flex-wrap items-center gap-2">
                      {canDecide ? (
                        <>
                          <Button
                            type="button"
                            variant="success"
                            size="sm"
                            disabled={decideMutation.isPending}
                            onClick={() =>
                              setDecisionTarget({ adjustment, status: "approved" })
                            }
                          >
                            Approve
                          </Button>
                          <Button
                            type="button"
                            variant="danger-outline"
                            size="sm"
                            disabled={decideMutation.isPending}
                            onClick={() =>
                              setDecisionTarget({ adjustment, status: "rejected" })
                            }
                          >
                            Reject
                          </Button>
                        </>
                      ) : null}
                      {canWithdraw ? (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={decideMutation.isPending}
                          onClick={() => setWithdrawTarget(adjustment)}
                        >
                          Withdraw
                        </Button>
                      ) : null}
                    </div>
                  ) : null}
                </div>
                <p className="font-body text-body-sm text-foreground">
                  {formatDateTime(adjustment.previousStartedAt)} →{" "}
                  {formatDateTime(adjustment.previousEndedAt)} becomes{" "}
                  {formatDateTime(adjustment.newStartedAt)} →{" "}
                  {formatDateTime(adjustment.newEndedAt)}
                </p>
                <p className="font-body text-body-sm text-secondary-foreground">
                  Reason: {adjustment.reason}
                </p>
                {adjustment.decisionNote ? (
                  <p className="font-body text-body-sm text-secondary-foreground">
                    {adjustment.status === "rejected" ? "Rejection note" : "Decision note"}:{" "}
                    {adjustment.decisionNote}
                  </p>
                ) : null}
                {adjustment.reviewedAt ? (
                  <p className="font-body text-label-sm text-muted-foreground">
                    Reviewed {formatDateTime(adjustment.reviewedAt)}
                  </p>
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : null}

      <TimeAdjustmentDialog
        open={adjustOpen}
        onOpenChange={setAdjustOpen}
        entry={entry}
        direct={direct}
      />

      <ReasonDialog
        open={decisionTarget !== null}
        onOpenChange={(open) => {
          if (!open) setDecisionTarget(null);
        }}
        title={
          decisionTarget?.status === "approved"
            ? "Approve Time Adjustment"
            : "Reject Time Adjustment"
        }
        description={
          decisionTarget?.status === "approved"
            ? `Apply the corrected interval to the time entry of ${fullName(assignment.employee)}.`
            : `Reject the time adjustment requested for ${fullName(assignment.employee)}. Explain the decision so the requester understands why.`
        }
        label={decisionTarget?.status === "rejected" ? "Rejection note" : "Decision note"}
        placeholder={
          decisionTarget?.status === "approved"
            ? "Optional note for the requester…"
            : "Explain why this adjustment is rejected…"
        }
        submitLabel={decisionTarget?.status === "approved" ? "Approve Adjustment" : "Reject Adjustment"}
        submitVariant={decisionTarget?.status === "approved" ? "success" : "danger"}
        required={decisionTarget?.status === "rejected"}
        loading={decideMutation.isPending}
        onSubmit={async (note) => {
          if (!decisionTarget) return;
          try {
            await decideMutation.mutateAsync({
              adjustmentId: decisionTarget.adjustment.id,
              status: decisionTarget.status,
              ...(note ? { decisionNote: note } : {}),
            });
            toast.success(
              decisionTarget.status === "approved"
                ? "Time adjustment approved"
                : "Time adjustment rejected",
            );
            setDecisionTarget(null);
          } catch (error) {
            toast.error(describeExecutionError(error));
          }
        }}
      />

      <ConfirmDialog
        open={withdrawTarget !== null}
        onOpenChange={(open) => {
          if (!open) setWithdrawTarget(null);
        }}
        title="Withdraw Time Adjustment Request"
        description="Withdrawing removes this request from supervisor review. The time entry remains unchanged."
        confirmLabel="Withdraw Request"
        variant="danger"
        loading={decideMutation.isPending}
        onConfirm={async () => {
          if (!withdrawTarget) return;
          try {
            await decideMutation.mutateAsync({
              adjustmentId: withdrawTarget.id,
              status: "withdrawn",
            });
            toast.success("Time adjustment request withdrawn");
            setWithdrawTarget(null);
          } catch (error) {
            toast.error(describeExecutionError(error));
          }
        }}
      />
    </li>
  );
}

/* ------------------------------------------------------------------ */
/* Assignment panel                                                    */
/* ------------------------------------------------------------------ */

function AssignmentPanel({
  task,
  assignment,
  actor,
}: {
  task: TaskRecord;
  assignment: TaskAssignment;
  actor: PermissionHolder;
}) {
  const queryClient = useQueryClient();
  const [progressOpen, setProgressOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [manualTimeOpen, setManualTimeOpen] = useState(false);
  const [reassignOpen, setReassignOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [requestReassignOpen, setRequestReassignOpen] = useState(false);
  const [reviewingReport, setReviewingReport] = useState<TaskReport | null>(null);
  const [timePage, setTimePage] = useState(1);

  const taskActive = task.status === "active";
  const assignmentActive = isActiveAssignment(assignment);
  const ownAssignment = assignment.employeeId === actor.id;

  const canViewReports =
    hasPermission(actor, PERMISSIONS.TASK_REPORTS_VIEW) &&
    canViewTaskReports(actor, task, assignment.employeeId);

  const canViewTime = canViewTimeEntries(actor, task, assignment.employeeId);

  const reportsQuery = useQuery({
    queryKey: queryKeys.tasks.reports(assignment.id),
    queryFn: () => listTaskReports(assignment.id),
    enabled: canViewReports,
  });

  const timeQuery = useQuery({
    queryKey: queryKeys.tasks.timeEntries(assignment.id, timePage, 5),
    queryFn: () => listAssignmentTimeEntries(assignment.id, { page: timePage, limit: 5 }),
    enabled: canViewTime,
  });

  const reports = reportsQuery.data ?? [];
  const pendingReport =
    reports.find((report) => report.reviewState === "pending") ?? null;
  const reportPending = pendingReport !== null;
  const orderedReports = useMemo(() => [...reports].reverse(), [reports]);

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: queryKeys.tasks.all });
  };

  const executionMutation = useMutation({
    mutationFn: (action: "start" | "pause" | "resume") => {
      if (action === "start") return startAssignment(assignment.id);
      if (action === "pause") return pauseAssignment(assignment.id);
      return resumeAssignment(assignment.id);
    },
    onSuccess: (_, action) => {
      refresh();
      toast.success(
        action === "start"
          ? "Work started"
          : action === "pause"
            ? "Work paused"
            : "Work resumed",
      );
    },
    onError: (error) => {
      toast.error(describeExecutionError(error));
    },
  });

  const cancelMutation = useMutation({
    mutationFn: (reason: string) => cancelAssignment(assignment.id, reason),
    onSuccess: () => refresh(),
  });

  const requestReassignMutation = useMutation({
    mutationFn: (reason: string) =>
      createReassignmentRequest({ assignmentId: assignment.id, reason }),
    onSuccess: () => {
      refresh();
      void queryClient.invalidateQueries({ queryKey: queryKeys.requests.all });
    },
  });

  const reviewMutation = useMutation({
    mutationFn: ({
      reportId,
      decision,
      feedback,
    }: {
      reportId: string;
      decision: "approved" | "rejected" | "changes_requested";
      feedback?: string;
    }) =>
      reviewTaskReport(reportId, {
        decision,
        ...(feedback !== undefined ? { feedback } : {}),
      }),
    onSuccess: () => refresh(),
  });

  const canExecute =
    taskActive && canExecuteAssignment(actor, assignment.employeeId);
  const canLogManual =
    taskActive &&
    ownAssignment &&
    hasPermission(actor, PERMISSIONS.TIME_ENTRIES_LOG_MANUAL) &&
    EXECUTABLE_STATUSES.includes(assignment.status);
  const canSubmitReport =
    taskActive &&
    ownAssignment &&
    assignment.status === "in_progress" &&
    hasPermission(actor, PERMISSIONS.TASK_REPORTS_SUBMIT);
  const canRequestReassign =
    taskActive &&
    assignmentActive &&
    canRequestReassignment(actor, assignment.employeeId);
  const canUpdate =
    taskActive && assignmentActive && canUpdateTask(actor, task);
  const canReassign =
    taskActive && assignmentActive && canReassignTask(actor, task);
  const canCancel =
    taskActive && assignmentActive && canCancelTask(actor, task);
  const canReview = canReviewTaskReport(actor, task);

  const showExecutorActions =
    canExecute &&
    (assignment.status === "assigned" ||
      assignment.status === "in_progress" ||
      assignment.status === "paused");

  return (
    <Card>
      <CardContent className="flex flex-col gap-5 p-5 sm:p-6">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
          <div className="flex min-w-0 items-start gap-3">
            <Avatar
              initials={initials(assignment.employee.firstName, assignment.employee.lastName)}
              size="lg"
            />
            <div className="flex min-w-0 flex-col gap-1">
              <div className="flex flex-wrap items-center gap-2">
                {canViewEmployees(actor) ? (
                  <Link
                    to={`/employees/${assignment.employee.id}`}
                    className="font-label text-label-lg text-foreground hover:text-primary hover:underline"
                  >
                    {fullName(assignment.employee)}
                  </Link>
                ) : (
                  <span className="font-label text-label-lg text-foreground">
                    {fullName(assignment.employee)}
                  </span>
                )}
                <StatusBadge kind="assignment" value={assignment.status} />
                <span className="inline-flex w-fit items-center rounded-sm bg-surface-secondary px-2 py-0.5 font-label text-label-sm text-secondary-foreground">
                  {assignment.assignmentType === "shared" ? "Shared" : "Individual"}
                </span>
                {ownAssignment ? (
                  <span className="inline-flex w-fit items-center rounded-sm bg-primary-tint px-2 py-0.5 font-label text-label-sm text-primary">
                    You
                  </span>
                ) : null}
              </div>
              <p className="truncate font-body text-body-sm text-muted-foreground">
                {assignment.employee.email}
              </p>
              <p className="font-body text-body-sm text-secondary-foreground">
                {assignment.responsibilityTitle ? (
                  <span className="font-medium text-foreground">
                    {assignment.responsibilityTitle}
                    {assignment.responsibilityDescription ? " — " : ""}
                  </span>
                ) : null}
                {assignment.responsibilityDescription ?? (
                  assignment.responsibilityTitle ? null : "General task responsibility"
                )}
              </p>
            </div>
          </div>

          <div className="flex w-full max-w-xs shrink-0 flex-col gap-1.5 lg:w-56">
            <div className="flex items-center justify-between gap-2">
              <span className="font-label text-label-sm text-muted-foreground">Progress</span>
              <span className="font-label text-label-md tabular-nums text-foreground">
                {assignment.progressPercent}%
              </span>
            </div>
            <Progress
              value={assignment.progressPercent}
              label={`${fullName(assignment.employee)} progress`}
            />
          </div>
        </div>

        <dl className="grid grid-cols-1 gap-3 border-t border-border pt-4 sm:grid-cols-3">
          <div className="flex flex-col gap-0.5">
            <dt className="font-label text-label-sm uppercase tracking-wide text-muted-foreground">
              Assigned
            </dt>
            <dd className="font-body text-body-sm text-foreground">
              {formatDateTime(assignment.assignedAt)}
            </dd>
          </div>
          <div className="flex flex-col gap-0.5">
            <dt className="font-label text-label-sm uppercase tracking-wide text-muted-foreground">
              Started
            </dt>
            <dd className="font-body text-body-sm text-foreground">
              {formatDateTime(assignment.startedAt)}
            </dd>
          </div>
          <div className="flex flex-col gap-0.5">
            <dt className="font-label text-label-sm uppercase tracking-wide text-muted-foreground">
              Completed
            </dt>
            <dd className="font-body text-body-sm text-foreground">
              {formatDateTime(assignment.completedAt)}
            </dd>
          </div>
        </dl>

        {reportPending ? (
          <Alert variant="info" title="Task report awaiting review">
            Report v{pendingReport.version} is pending supervisor review. Execution actions, progress
            updates and new reports are locked until the review is decided.
          </Alert>
        ) : null}

        <div className="flex flex-wrap items-center gap-2">
          {showExecutorActions && !reportPending ? (
            <>
              {assignment.status === "assigned" ? (
                <Button
                  type="button"
                  size="sm"
                  disabled={executionMutation.isPending}
                  onClick={() => executionMutation.mutate("start")}
                >
                  <Play aria-hidden="true" />
                  Start Work
                </Button>
              ) : null}
              {assignment.status === "in_progress" ? (
                <>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={executionMutation.isPending}
                    onClick={() => executionMutation.mutate("pause")}
                  >
                    <Pause aria-hidden="true" />
                    Pause
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => setProgressOpen(true)}
                  >
                    <Activity aria-hidden="true" />
                    Update Progress
                  </Button>
                </>
              ) : null}
              {assignment.status === "paused" ? (
                <Button
                  type="button"
                  size="sm"
                  disabled={executionMutation.isPending}
                  onClick={() => executionMutation.mutate("resume")}
                >
                  <Play aria-hidden="true" />
                  Resume Work
                </Button>
              ) : null}
            </>
          ) : null}

          {canSubmitReport && !reportPending ? (
            <Button type="button" size="sm" onClick={() => setReportOpen(true)}>
              <Send aria-hidden="true" />
              Submit Report
            </Button>
          ) : null}

          {canLogManual && !reportPending ? (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setManualTimeOpen(true)}
            >
              <Clock aria-hidden="true" />
              Log Manual Time
            </Button>
          ) : null}

          {canRequestReassign ? (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setRequestReassignOpen(true)}
            >
              <UserPlus aria-hidden="true" />
              Request Reassignment
            </Button>
          ) : null}

          {canUpdate ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setEditOpen(true)}
            >
              <Pencil aria-hidden="true" />
              Edit Assignment
            </Button>
          ) : null}

          {canReassign ? (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={reportPending}
              title={reportPending ? "Resolve the pending task report before reassigning." : undefined}
              onClick={() => setReassignOpen(true)}
            >
              <UserPlus aria-hidden="true" />
              Reassign
            </Button>
          ) : null}

          {canCancel ? (
            <Button
              type="button"
              variant="danger-outline"
              size="sm"
              onClick={() => setCancelOpen(true)}
            >
              <UserX aria-hidden="true" />
              Cancel Assignment
            </Button>
          ) : null}
        </div>

        {canViewTime ? (
          <section className="flex flex-col gap-3 border-t border-border pt-4">
            <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
              <h3 className="flex items-center gap-2 font-headline text-headline-sm text-foreground">
                <Timer className="size-4 text-muted-foreground" aria-hidden="true" />
                Time Tracking
              </h3>
              {timeQuery.data ? (
                <p className="font-body text-body-sm text-muted-foreground">
                  Total logged:{" "}
                  <span className="font-medium text-foreground tabular-nums">
                    {formatDuration(timeQuery.data.summary.totalDurationSeconds)}
                  </span>
                  {timeQuery.data.summary.openEntries > 0 ? (
                    <span className="text-info">
                      {" "}
                      · {formatDuration(timeQuery.data.summary.totalOpenElapsedSeconds)} running
                    </span>
                  ) : null}
                </p>
              ) : null}
            </div>

            {timeQuery.isLoading ? (
              <div className="flex flex-col gap-2">
                <div className="h-16 animate-pulse rounded-sm bg-surface-secondary" />
                <div className="h-16 animate-pulse rounded-sm bg-surface-secondary" />
              </div>
            ) : timeQuery.isError ? (
              <Alert variant="danger" title="Unable to load time entries">
                {errorMessage(timeQuery.error, "Time entries could not be loaded.")}
              </Alert>
            ) : timeQuery.data && timeQuery.data.entries.length > 0 ? (
              <>
                <ul className="flex flex-col gap-2">
                  {timeQuery.data.entries.map((entry) => (
                    <TimeEntryRow
                      key={entry.id}
                      task={task}
                      assignment={assignment}
                      entry={entry}
                      actor={actor}
                    />
                  ))}
                </ul>
                {timeQuery.data.pagination.totalPages > 1 ? (
                  <Pagination
                    pagination={timeQuery.data.pagination}
                    itemLabel="time entries"
                    onPageChange={setTimePage}
                  />
                ) : null}
              </>
            ) : (
              <p className="rounded-sm border border-dashed border-border px-4 py-4 font-body text-body-sm text-muted-foreground">
                No time has been logged for this assignment yet. Starting work begins the timer, or
                the assignee can log manual time.
              </p>
            )}
          </section>
        ) : null}

        {canViewReports ? (
          <section className="flex flex-col gap-3 border-t border-border pt-4">
            <h3 className="flex items-center gap-2 font-headline text-headline-sm text-foreground">
              <FileText className="size-4 text-muted-foreground" aria-hidden="true" />
              Task Reports
            </h3>

            {reportsQuery.isLoading ? (
              <div className="h-24 animate-pulse rounded-sm bg-surface-secondary" />
            ) : reportsQuery.isError ? (
              <Alert variant="danger" title="Unable to load task reports">
                {errorMessage(reportsQuery.error, "Task reports could not be loaded.")}
              </Alert>
            ) : orderedReports.length === 0 ? (
              <p className="rounded-sm border border-dashed border-border px-4 py-4 font-body text-body-sm text-muted-foreground">
                No task reports have been submitted for this assignment yet.
              </p>
            ) : (
              <ul className="flex flex-col gap-3">
                {orderedReports.map((report) => {
                  const isPending = report.reviewState === "pending";
                  return (
                    <li
                      key={report.id}
                      className="flex flex-col gap-3 rounded-md border border-border bg-surface-secondary/30 p-4"
                    >
                      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-label text-label-lg text-foreground">
                            Report v{report.version}
                          </span>
                          <StatusBadge kind="task_report" value={report.reviewState} />
                          <span className="font-body text-label-sm text-muted-foreground">
                            Submitted {formatDateTime(report.submittedAt)}
                          </span>
                        </div>
                        {isPending && canReview ? (
                          <Button
                            type="button"
                            size="sm"
                            onClick={() => setReviewingReport(report)}
                          >
                            <CheckCircle2 aria-hidden="true" />
                            Review Report
                          </Button>
                        ) : null}
                      </div>

                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div className="flex flex-col gap-1 sm:col-span-2">
                          <span className="font-label text-label-sm uppercase tracking-wide text-muted-foreground">
                            Work performed
                          </span>
                          <p className="whitespace-pre-line font-body text-body-sm text-foreground">
                            {report.workPerformed}
                          </p>
                        </div>
                        {report.accomplishments ? (
                          <div className="flex flex-col gap-1">
                            <span className="font-label text-label-sm uppercase tracking-wide text-muted-foreground">
                              Accomplishments
                            </span>
                            <p className="whitespace-pre-line font-body text-body-sm text-secondary-foreground">
                              {report.accomplishments}
                            </p>
                          </div>
                        ) : null}
                        {report.challenges ? (
                          <div className="flex flex-col gap-1">
                            <span className="font-label text-label-sm uppercase tracking-wide text-muted-foreground">
                              Challenges
                            </span>
                            <p className="whitespace-pre-line font-body text-body-sm text-secondary-foreground">
                              {report.challenges}
                            </p>
                          </div>
                        ) : null}
                        {report.remarks ? (
                          <div className="flex flex-col gap-1 sm:col-span-2">
                            <span className="font-label text-label-sm uppercase tracking-wide text-muted-foreground">
                              Remarks
                            </span>
                            <p className="whitespace-pre-line font-body text-body-sm text-secondary-foreground">
                              {report.remarks}
                            </p>
                          </div>
                        ) : null}
                      </div>

                      {report.attachments.length > 0 ? (
                        <div className="flex flex-col gap-2">
                          <span className="font-label text-label-sm uppercase tracking-wide text-muted-foreground">
                            Attachments
                          </span>
                          <AttachmentList attachments={report.attachments} />
                        </div>
                      ) : null}

                      {report.reviews.length > 0 ? (
                        <ul className="flex flex-col gap-2 border-t border-border pt-3">
                          {report.reviews.map((review) => (
                            <li key={review.id} className="flex flex-col gap-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <StatusBadge kind="review" value={review.decision} />
                                <span className="font-body text-label-sm text-muted-foreground">
                                  {fullName(review.reviewer)} · {formatDateTime(review.reviewedAt)}
                                </span>
                              </div>
                              {review.feedback ? (
                                <p className="font-body text-body-sm text-secondary-foreground">
                                  {review.feedback}
                                </p>
                              ) : null}
                            </li>
                          ))}
                        </ul>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        ) : null}
      </CardContent>

      <ProgressDialog
        open={progressOpen}
        onOpenChange={setProgressOpen}
        assignment={assignment}
      />
      <SubmitTaskReportDialog
        open={reportOpen}
        onOpenChange={setReportOpen}
        assignment={assignment}
      />
      <ManualTimeDialog
        open={manualTimeOpen}
        onOpenChange={setManualTimeOpen}
        assignment={assignment}
      />
      <ReassignAssignmentDialog
        open={reassignOpen}
        onOpenChange={setReassignOpen}
        task={task}
        assignment={assignment}
      />
      <EditAssignmentDialog
        open={editOpen}
        onOpenChange={setEditOpen}
        task={task}
        assignment={assignment}
      />

      <ReasonDialog
        open={cancelOpen}
        onOpenChange={setCancelOpen}
        title="Cancel Assignment"
        description={`Cancel the assignment for ${fullName(assignment.employee)}. Open timers are closed and the employee is notified. This cannot be undone.`}
        label="Cancellation reason"
        placeholder="Explain why this assignment is being cancelled…"
        submitLabel="Cancel Assignment"
        submitVariant="danger"
        loading={cancelMutation.isPending}
        onSubmit={async (reason) => {
          try {
            await cancelMutation.mutateAsync(reason);
            toast.success("Assignment cancelled");
            setCancelOpen(false);
          } catch (error) {
            toast.error(describeExecutionError(error));
          }
        }}
      />

      <ReasonDialog
        open={requestReassignOpen}
        onOpenChange={setRequestReassignOpen}
        title="Request Reassignment"
        description="Submit a reassignment request to the task's supervisor. Approving a request does not reassign automatically; the supervisor must still reassign the assignment on the task."
        label="Reason"
        placeholder="Explain why you need this assignment reassigned…"
        submitLabel="Submit Request"
        loading={requestReassignMutation.isPending}
        onSubmit={async (reason) => {
          try {
            await requestReassignMutation.mutateAsync(reason);
            toast.success("Reassignment request submitted");
            setRequestReassignOpen(false);
          } catch (error) {
            toast.error(describeExecutionError(error));
          }
        }}
      />

      <ReviewDialog
        open={reviewingReport !== null}
        onOpenChange={(open) => {
          if (!open) setReviewingReport(null);
        }}
        title={
          reviewingReport ? `Review Task Report v${reviewingReport.version}` : "Review Task Report"
        }
        description={
          <>
            Review the work reported for {fullName(assignment.employee)}. Approving completes this
            assignment and automatically completes the task when no active assignments remain.
            Rejecting or requesting changes requires feedback and leaves the assignment active.
          </>
        }
        loading={reviewMutation.isPending}
        onSubmit={async (decision, feedback) => {
          if (!reviewingReport) return;
          try {
            await reviewMutation.mutateAsync({
              reportId: reviewingReport.id,
              decision,
              ...(feedback !== undefined ? { feedback } : {}),
            });
            toast.success(
              decision === "approved"
                ? "Task report approved"
                : decision === "rejected"
                  ? "Task report rejected"
                  : "Changes requested on task report",
            );
            setReviewingReport(null);
          } catch (error) {
            toast.error(describeExecutionError(error));
          }
        }}
      />
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* Task detail page                                                    */
/* ------------------------------------------------------------------ */

const ASSIGNMENT_STATUS_ORDER = [
  "assigned",
  "in_progress",
  "paused",
  "submitted",
  "completed",
  "cancelled",
] as const;

export function TaskDetailPage() {
  const { id } = useParams<{ id: string }>();
  usePageTitle("Task Details");
  const queryClient = useQueryClient();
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

  const taskQuery = useQuery({
    queryKey: queryKeys.tasks.detail(id ?? ""),
    queryFn: () => getTask(id ?? ""),
    enabled: Boolean(id),
  });

  const task = taskQuery.data;

  const historyQuery = useQuery({
    queryKey: queryKeys.tasks.history(task?.id ?? ""),
    queryFn: () => getTaskHistory(task?.id ?? ""),
    enabled: Boolean(task?.id),
  });

  const cancelMutation = useMutation({
    mutationFn: (reason: string) => cancelTask(task?.id ?? "", reason),
    onSuccess: (updated) => {
      queryClient.setQueryData(queryKeys.tasks.detail(updated.id), updated);
      void queryClient.invalidateQueries({ queryKey: queryKeys.tasks.all });
    },
  });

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
          message={errorMessage(taskQuery.error, "The task could not be loaded or you do not have access to it.")}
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
  const overallProgress = taskProgressPercent(task);

  const statusCounts = ASSIGNMENT_STATUS_ORDER.map((status) => ({
    status,
    count: task.assignments.filter((assignment) => assignment.status === status).length,
  })).filter((item) => item.count > 0);

  const references = [
    { label: "Client reference", value: task.clientReference },
    { label: "Shipment reference", value: task.shipmentReference },
    { label: "Container number", value: task.containerNumber },
    { label: "Warehouse reference", value: task.warehouseReference },
  ];
  const hasReferences = references.some((reference) => reference.value);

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
          <Card>
            <CardContent className="flex flex-col gap-5 p-5 sm:p-6">
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge kind="task" value={task.status} />
                <StatusBadge kind="priority" value={task.priority} />
                <span className="inline-flex items-center rounded-sm bg-surface-secondary px-2 py-0.5 font-label text-label-sm text-secondary-foreground">
                  {task.responsibilityMode === "mixed"
                    ? "Mixed responsibilities"
                    : task.responsibilityMode === "shared"
                      ? "Shared responsibility"
                      : "Individual responsibilities"}
                </span>
                {overdue ? (
                  <span className="inline-flex items-center gap-1 rounded-sm bg-danger-tint px-2 py-0.5 font-label text-label-sm text-danger">
                    <CalendarClock className="size-3.5" aria-hidden="true" />
                    Overdue
                  </span>
                ) : null}
              </div>

              <p className="whitespace-pre-line font-body text-body-md text-secondary-foreground">
                {task.description}
              </p>

              {task.status === "cancelled" ? (
                <Alert variant="danger" title="Task cancelled">
                  {task.cancellationReason ?? "No cancellation reason was recorded."}
                  {task.cancelledAt ? ` · ${formatDateTime(task.cancelledAt)}` : ""}
                </Alert>
              ) : null}

              <DetailGrid
                columns={3}
                items={[
                  {
                    label: "Current deadline",
                    value: (
                      <span className={cn(overdue && "font-medium text-danger")}>
                        {formatDateTime(task.currentDeadline)}
                      </span>
                    ),
                  },
                  {
                    label: "Original deadline",
                    value: formatDateTime(task.originalDeadline),
                  },
                  {
                    label: "Deadline extended",
                    value: deadlineExtended ? "Yes" : "No",
                  },
                  {
                    label: "Created",
                    value: formatDateTime(task.createdAt),
                  },
                  {
                    label: "Started",
                    value: formatDateTime(task.startedAt),
                  },
                  {
                    label: "Completed",
                    value: formatDateTime(task.completedAt),
                  },
                ]}
              />

              {hasReferences ? (
                <div className="flex flex-col gap-3 border-t border-border pt-4">
                  <h2 className="font-headline text-headline-sm text-foreground">References</h2>
                  <DetailGrid
                    columns={2}
                    items={references.map((reference) => ({
                      label: reference.label,
                      value: reference.value ?? "—",
                    }))}
                  />
                </div>
              ) : null}
            </CardContent>
          </Card>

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

          <Card>
            <CardHeader>
              <CardTitle>Assignment Summary</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-3 font-body text-body-sm text-secondary-foreground">
              <div className="flex items-center justify-between gap-2">
                <span>Total assignments</span>
                <span className="font-medium tabular-nums text-foreground">
                  {task.assignments.length}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span>Active assignments</span>
                <span className="font-medium tabular-nums text-foreground">
                  {task.assignments.filter(isActiveAssignment).length}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span>Completed assignments</span>
                <span className="font-medium tabular-nums text-foreground">
                  {task.assignments.filter((item) => item.status === "completed").length}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span>Cancelled assignments</span>
                <span className="font-medium tabular-nums text-foreground">
                  {task.assignments.filter((item) => item.status === "cancelled").length}
                </span>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <History className="size-4 text-muted-foreground" aria-hidden="true" />
                Activity History
              </CardTitle>
            </CardHeader>
            <CardContent>
              {historyQuery.isLoading ? (
                <div className="flex flex-col gap-3">
                  <div className="h-12 animate-pulse rounded-sm bg-surface-secondary" />
                  <div className="h-12 animate-pulse rounded-sm bg-surface-secondary" />
                  <div className="h-12 animate-pulse rounded-sm bg-surface-secondary" />
                </div>
              ) : historyQuery.isError ? (
                <div className="flex flex-col gap-2">
                  <p className="font-body text-body-sm text-danger">
                    {errorMessage(historyQuery.error, "Activity history could not be loaded.")}
                  </p>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => void historyQuery.refetch()}
                  >
                    Try again
                  </Button>
                </div>
              ) : history.length === 0 ? (
                <p className="font-body text-body-sm text-muted-foreground">
                  No history entries recorded yet.
                </p>
              ) : (
                <ol className="flex flex-col">
                  {history.map((entry, index) => {
                    const detail = historyDetail(entry);
                    return (
                      <li
                        key={entry.id}
                        className={cn(
                          "relative flex gap-3 pb-4",
                          index === history.length - 1 && "pb-0",
                        )}
                      >
                        <div className="flex flex-col items-center">
                          <span className="mt-1 size-2 shrink-0 rounded-full bg-primary" aria-hidden="true" />
                          {index < history.length - 1 ? (
                            <span className="mt-1 w-px flex-1 bg-border" aria-hidden="true" />
                          ) : null}
                        </div>
                        <div className="flex min-w-0 flex-col gap-0.5">
                          <p className="font-label text-label-md text-foreground">
                            {historyActionLabel(entry.action)}
                          </p>
                          <p className="font-body text-label-sm text-muted-foreground">
                            {fullName(entry.actor)} · {formatDateTime(entry.createdAt)}
                          </p>
                          {detail ? (
                            <p className="font-body text-body-sm text-secondary-foreground">
                              {detail}
                            </p>
                          ) : null}
                          {entry.reason ? (
                            <p className="font-body text-body-sm text-secondary-foreground">
                              Reason: {entry.reason}
                            </p>
                          ) : null}
                        </div>
                      </li>
                    );
                  })}
                </ol>
              )}
            </CardContent>
          </Card>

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
            await cancelMutation.mutateAsync(reason);
            toast.success("Task cancelled");
            setCancelOpen(false);
          } catch (error) {
            toast.error(errorMessage(error, "Unable to cancel this task."));
          }
        }}
      />
    </PageContainer>
  );
}
