import { KeyRound, Mail, XCircle } from "lucide-react";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { AccountStatusValue } from "@/features/employees/account-status";
import type { UserRecord } from "@/lib/api/types";
import { formatDateTime } from "@/lib/utils";

export function EmployeeAccountAccessCard({
  employee,
  status,
  canEdit,
  resendPending,
  revokePending,
  resetPending,
  onResendInvitation,
  onOpenRevokeDialog,
  onSendPasswordReset,
}: {
  employee: UserRecord;
  status: AccountStatusValue;
  canEdit: boolean;
  resendPending: boolean;
  revokePending: boolean;
  resetPending: boolean;
  onResendInvitation: () => void;
  onOpenRevokeDialog: () => void;
  onSendPasswordReset: () => void;
}) {
  return (
    <Card className="lg:col-span-3">
      <CardHeader>
        <CardTitle>Account Access</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col gap-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge kind="account" value={status} />
            <span className="font-body text-body-sm text-muted-foreground">
              {!employee.hasPassword
                ? "The employee has not set a password yet."
                : "Password sign-in is configured."}
            </span>
          </div>
          {employee.invitationPending && employee.invitationExpiresAt ? (
            <p className="font-body text-body-sm text-muted-foreground">
              Invitation link expires {formatDateTime(employee.invitationExpiresAt)}.
            </p>
          ) : null}
          {!employee.hasPassword && !employee.invitationPending ? (
            <p className="font-body text-body-sm text-muted-foreground">
              There is no active invitation. Resend the invitation to generate a new link.
            </p>
          ) : null}
          {employee.hasPassword && !employee.isActive ? (
            <p className="font-body text-body-sm text-muted-foreground">
              Reactivate the account before sending a password reset link.
            </p>
          ) : null}
        </div>
        {canEdit ? (
          <div className="flex flex-wrap gap-2">
            {!employee.hasPassword ? (
              <>
                <Button
                  type="button"
                  onClick={onResendInvitation}
                  loading={resendPending}
                  disabled={resendPending || revokePending}
                >
                  <Mail aria-hidden="true" />
                  Resend invitation
                </Button>
                <Button
                  type="button"
                  variant="danger-outline"
                  onClick={onOpenRevokeDialog}
                  loading={revokePending}
                  disabled={
                    !employee.invitationPending ||
                    resendPending ||
                    revokePending
                  }
                >
                  <XCircle aria-hidden="true" />
                  Revoke invitation
                </Button>
              </>
            ) : employee.isActive ? (
              <Button
                type="button"
                onClick={onSendPasswordReset}
                loading={resetPending}
                disabled={resetPending}
              >
                <KeyRound aria-hidden="true" />
                Send password reset
              </Button>
            ) : null}
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
