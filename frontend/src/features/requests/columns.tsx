import { Link } from "react-router";
import { CheckCircle2, Undo2, XCircle } from "lucide-react";
import type { DataTableColumn } from "@/components/shared/data-table";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { canOpenRequestTask } from "@/features/requests/helpers";
import type { ReassignmentRequestView } from "@/lib/api/types";
import { canReassignTask, type PermissionHolder } from "@/lib/permissions";
import { formatDateTime, truncate } from "@/lib/utils";

export interface RequestColumnsOptions {
  holder: PermissionHolder;
  currentUserId: string | undefined;
  personLabel: (personId: string | null, fallback: string) => string;
  isDeciding: boolean;
  onDecide: (
    request: ReassignmentRequestView,
    status: "approved" | "rejected",
  ) => void;
  onWithdraw: (request: ReassignmentRequestView) => void;
}

export function getRequestColumns({
  holder,
  currentUserId,
  personLabel,
  isDeciding,
  onDecide,
  onWithdraw,
}: RequestColumnsOptions): DataTableColumn<ReassignmentRequestView>[] {
  return [
    {
      id: "assignment",
      header: "Task & Assignment",
      cell: (request) => {
        const { assignment } = request;
        const openTask = canOpenRequestTask(holder, request);
        return (
          <div className="flex max-w-sm flex-col gap-1.5">
            <div className="flex flex-wrap items-center gap-2">
              {openTask ? (
                <Link
                  to={`/tasks/${assignment.task.id}`}
                  className="font-label text-label-md text-foreground hover:text-primary hover:underline"
                >
                  {assignment.task.title}
                </Link>
              ) : (
                <span className="font-label text-label-md text-foreground">
                  {assignment.task.title}
                </span>
              )}
              <StatusBadge kind="task" value={assignment.task.status} />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex w-fit items-center rounded-sm bg-surface-secondary px-2 py-0.5 font-label text-label-sm text-secondary-foreground">
                {assignment.assignmentType === "shared"
                  ? "Shared assignment"
                  : "Individual assignment"}
              </span>
              <StatusBadge kind="assignment" value={assignment.status} />
            </div>
            <p className="font-body text-label-sm text-muted-foreground">
              {assignment.responsibilityTitle ?? "General responsibility"}
              {assignment.responsibilityDescription
                ? ` — ${truncate(assignment.responsibilityDescription, 110)}`
                : ""}
            </p>
            <p className="font-body text-body-sm text-secondary-foreground">
              Assigned to {personLabel(assignment.employeeId, "Employee")}
            </p>
          </div>
        );
      },
      sortValue: (request) => request.assignment.task.title,
    },
    {
      id: "reason",
      header: "Reason",
      cell: (request) => (
        <p className="max-w-xs whitespace-pre-line break-words font-body text-body-sm text-secondary-foreground">
          {request.reason}
        </p>
      ),
    },
    {
      id: "status",
      header: "Status",
      cell: (request) => (
        <StatusBadge kind="reassignment" value={request.status} />
      ),
      sortValue: (request) => request.status,
    },
    {
      id: "requested",
      header: "Requested",
      cell: (request) => (
        <div className="flex flex-col gap-0.5">
          <span className="font-body text-body-sm text-foreground">
            {formatDateTime(request.createdAt)}
          </span>
          <span className="font-body text-label-sm text-muted-foreground">
            by {personLabel(request.requestedBy, "Employee")}
          </span>
        </div>
      ),
      sortValue: (request) => request.createdAt,
    },
    {
      id: "decision",
      header: "Decision",
      cell: (request) => {
        if (request.status === "pending") {
          return (
            <span className="font-body text-body-sm text-warning">
              Awaiting decision
            </span>
          );
        }
        if (request.status === "withdrawn") {
          return (
            <div className="flex flex-col gap-0.5">
              <span className="font-body text-body-sm text-secondary-foreground">
                Withdrawn by requester
              </span>
              {request.decisionNote ? (
                <span className="font-body text-label-sm text-muted-foreground">
                  Note: {request.decisionNote}
                </span>
              ) : null}
            </div>
          );
        }
        return (
          <div className="flex max-w-xs flex-col gap-1">
            <span className="font-body text-label-sm text-muted-foreground">
              {personLabel(request.reviewedBy, "Reviewer")}
              {request.reviewedAt
                ? ` · ${formatDateTime(request.reviewedAt)}`
                : ""}
            </span>
            {request.decisionNote ? (
              <p className="whitespace-pre-line break-words font-body text-body-sm text-secondary-foreground">
                {request.decisionNote}
              </p>
            ) : (
              <span className="font-body text-label-sm text-muted-foreground">
                No decision note
              </span>
            )}
          </div>
        );
      },
      sortValue: (request) => request.reviewedAt ?? "",
    },
    {
      id: "actions",
      header: "Actions",
      align: "right",
      cell: (request) => {
        if (request.status !== "pending") {
          return <span className="text-muted-foreground">—</span>;
        }
        const canDecide = canReassignTask(holder, {
          createdBy: request.assignment.task.createdBy,
        });
        const canWithdraw = request.requestedBy === currentUserId;
        if (!canDecide && !canWithdraw) {
          return (
            <span className="font-body text-label-sm text-muted-foreground">
              No actions available
            </span>
          );
        }
        return (
          <div className="flex flex-wrap items-center justify-end gap-1.5">
            {canDecide ? (
              <>
                <Button
                  type="button"
                  size="sm"
                  variant="success"
                  disabled={isDeciding}
                  onClick={() => onDecide(request, "approved")}
                >
                  <CheckCircle2 aria-hidden="true" />
                  Approve
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="danger-outline"
                  disabled={isDeciding}
                  onClick={() => onDecide(request, "rejected")}
                >
                  <XCircle aria-hidden="true" />
                  Reject
                </Button>
              </>
            ) : null}
            {canWithdraw ? (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={isDeciding}
                onClick={() => onWithdraw(request)}
              >
                <Undo2 aria-hidden="true" />
                Withdraw
              </Button>
            ) : null}
          </div>
        );
      },
    },
  ];
}
