import { useState } from "react";
import { CircleDot, Pencil, PlayCircle, Timer } from "lucide-react";
import { ConfirmDialog, ReasonDialog } from "@/components/shared/dialogs";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { TimeAdjustmentDialog } from "@/features/tasks/components/dialogs/TimeAdjustmentDialog";
import {
  useDecideTimeAdjustmentMutation,
  useTimeEntryAdjustmentsQuery,
} from "@/features/tasks/queries";
import type {
  TaskAssignment,
  TaskRecord,
  TimeAdjustment,
  TimeEntry,
} from "@/lib/api/types";
import {
  canRequestTimeAdjustment,
  canReviewTimeAdjustment,
  type PermissionHolder,
} from "@/lib/permissions";
import { cn, formatDateTime, formatDuration, fullName } from "@/lib/utils";

export function TimeEntryRow({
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
  const [adjustOpen, setAdjustOpen] = useState(false);
  const [decisionTarget, setDecisionTarget] = useState<{
    adjustment: TimeAdjustment;
    status: "approved" | "rejected";
  } | null>(null);
  const [withdrawTarget, setWithdrawTarget] = useState<TimeAdjustment | null>(null);

  const adjustmentsQuery = useTimeEntryAdjustmentsQuery(entry.id);
  const decideMutation = useDecideTimeAdjustmentMutation(entry.id, {
    onSuccess: (_updated, variables) => {
      if (variables.status === "withdrawn") setWithdrawTarget(null);
      else setDecisionTarget(null);
    },
  });

  const direct = canReviewTimeAdjustment(actor, task);
  const canRequest = canRequestTimeAdjustment(actor, assignment.employeeId);
  const adjustments = adjustmentsQuery.data ?? [];
  const hasPendingAdjustment = adjustments.some((adjustment) => adjustment.status === "pending");
  const isOpenEntry = entry.endedAt === null;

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
            setDecisionTarget(null);
          } catch {
            // Error feedback is handled by the mutation hook.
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
            setWithdrawTarget(null);
          } catch {
            // Error feedback is handled by the mutation hook.
          }
        }}
      />
    </li>
  );
}
