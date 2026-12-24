import { useMemo, useState } from "react";
import { Link } from "react-router";
import {
  Activity,
  CheckCircle2,
  Clock,
  FileText,
  Pause,
  Pencil,
  Play,
  Send,
  Timer,
  UserPlus,
  UserX,
} from "lucide-react";
import { AttachmentList } from "@/features/attachments/components";
import {
  ReasonDialog,
  ReviewDialog,
} from "@/components/shared/dialogs";
import { Pagination } from "@/components/shared/page";
import { StatusBadge } from "@/components/shared/status-badge";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Avatar,
  Card,
  CardContent,
  Progress,
} from "@/components/ui/card";
import { TimeEntryRow } from "@/features/tasks/components/TimeEntryRow";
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
import { EXECUTABLE_STATUSES, isActiveAssignment } from "@/features/tasks/helpers";
import {
  useAssignmentExecutionMutation,
  useAssignmentTimeEntriesQuery,
  useCancelAssignmentMutation,
  useRequestReassignmentMutation,
  useReviewTaskReportMutation,
  useTaskReportsQuery,
} from "@/features/tasks/queries";
import type { TaskAssignment, TaskRecord, TaskReport } from "@/lib/api/types";
import {
  PERMISSIONS,
  canCancelTask,
  canExecuteAssignment,
  canReassignTask,
  canRequestReassignment,
  canReviewTaskReport,
  canUpdateTask,
  canViewEmployees,
  canViewTaskReports,
  canViewTimeEntries,
  hasPermission,
  type PermissionHolder,
} from "@/lib/permissions";
import {
  errorMessage,
  formatDateTime,
  formatDuration,
  fullName,
  initials,
} from "@/lib/utils";

export function AssignmentPanel({
  task,
  assignment,
  actor,
}: {
  task: TaskRecord;
  assignment: TaskAssignment;
  actor: PermissionHolder;
}) {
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

  const reportsQuery = useTaskReportsQuery(assignment.id, canViewReports);
  const timeQuery = useAssignmentTimeEntriesQuery(
    assignment.id,
    timePage,
    5,
    canViewTime,
  );

  const reports = reportsQuery.data ?? [];
  const pendingReport =
    reports.find((report) => report.reviewState === "pending") ?? null;
  const reportPending = pendingReport !== null;
  const orderedReports = useMemo(() => [...reports].reverse(), [reports]);

  const executionMutation = useAssignmentExecutionMutation(assignment.id);
  const cancelMutation = useCancelAssignmentMutation(assignment.id);
  const requestReassignMutation = useRequestReassignmentMutation(assignment.id);
  const reviewMutation = useReviewTaskReportMutation();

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
            setCancelOpen(false);
          } catch {
            // Error feedback is handled by the mutation hook.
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
            setRequestReassignOpen(false);
          } catch {
            // Error feedback is handled by the mutation hook.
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
            setReviewingReport(null);
          } catch {
            // Error feedback is handled by the mutation hook.
          }
        }}
      />
    </Card>
  );
}

/* ------------------------------------------------------------------ */
