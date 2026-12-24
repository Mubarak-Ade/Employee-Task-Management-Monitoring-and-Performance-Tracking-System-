import { ConfirmDialog } from "@/components/shared/dialogs";
import type { ReassignmentRequestView } from "@/lib/api/types";

export function WithdrawDialog({
  target,
  isPending,
  onOpenChange,
  onConfirm,
}: {
  target: ReassignmentRequestView | null;
  isPending: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
}) {
  return (
    <ConfirmDialog
      open={target !== null}
      onOpenChange={onOpenChange}
      title="Withdraw Reassignment Request"
      description="Withdrawing closes this request before a decision. The employee remains assigned to the task assignment."
      confirmLabel="Withdraw Request"
      variant="danger"
      loading={isPending}
      onConfirm={onConfirm}
    />
  );
}
