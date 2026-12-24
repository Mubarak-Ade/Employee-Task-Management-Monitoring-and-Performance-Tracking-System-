import { ConfirmDialog } from "@/components/shared/dialogs";
import type { ApprovalTarget } from "@/features/dashboard/types";
import { formatDate, fullName } from "@/lib/utils";

export function ApprovalConfirmDialog({
  approvalTarget,
  isPending,
  onOpenChange,
  onConfirm,
}: {
  approvalTarget: ApprovalTarget | null;
  isPending: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
}) {
  return (
    <ConfirmDialog
      open={approvalTarget !== null}
      onOpenChange={onOpenChange}
      title={
        approvalTarget?.kind === "daily_report"
          ? "Approve Daily Report"
          : "Approve Reassignment Request"
      }
      description={
        approvalTarget?.kind === "daily_report" ? (
          <>
            Approve the daily report submitted by{" "}
            <strong className="text-foreground">
              {fullName(approvalTarget.report.employee)}
            </strong>{" "}
            for {formatDate(approvalTarget.report.reportDate)}? This marks the
            report as approved.
          </>
        ) : approvalTarget?.kind === "reassignment_request" ? (
          <>
            Approve the reassignment request for{" "}
            <strong className="text-foreground">
              {approvalTarget.request.assignment.task.title}
            </strong>
            ? Approving records the decision only and{" "}
            <strong className="text-foreground">
              does not reassign the employee automatically
            </strong>
            ; the task creator or a super admin must still reassign the
            assignment from the task.
          </>
        ) : null
      }
      confirmLabel={
        approvalTarget?.kind === "daily_report"
          ? "Approve Report"
          : "Approve Request"
      }
      loading={isPending}
      onConfirm={onConfirm}
    />
  );
}
