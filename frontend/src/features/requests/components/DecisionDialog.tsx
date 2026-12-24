import { ReasonDialog } from "@/components/shared/dialogs";
import type { ReassignmentRequestView } from "@/lib/api/types";

export interface DecisionTarget {
  request: ReassignmentRequestView;
  status: "approved" | "rejected";
}

export function DecisionDialog({
  target,
  isPending,
  onOpenChange,
  onSubmit,
}: {
  target: DecisionTarget | null;
  isPending: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (note: string) => void;
}) {
  return (
    <ReasonDialog
      open={target !== null}
      onOpenChange={onOpenChange}
      title={
        target?.status === "approved"
          ? "Approve Reassignment Request"
          : "Reject Reassignment Request"
      }
      description={
        target?.status === "approved" ? (
          <>
            Approving marks this request as approved.{" "}
            <strong className="text-foreground">
              This does not reassign the employee automatically.
            </strong>{" "}
            The task creator or a super admin must still reassign the
            assignment from the task.
          </>
        ) : (
          "Rejecting closes this request. The employee remains assigned to the task assignment."
        )
      }
      label="Decision note"
      placeholder={
        target?.status === "approved"
          ? "Optional note for the requester…"
          : "Optional explanation for rejecting this request…"
      }
      submitLabel={
        target?.status === "approved" ? "Approve Request" : "Reject Request"
      }
      submitVariant={target?.status === "approved" ? "success" : "danger"}
      required={false}
      loading={isPending}
      onSubmit={onSubmit}
    />
  );
}
