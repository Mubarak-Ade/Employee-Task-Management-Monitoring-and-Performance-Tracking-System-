import { useState } from "react";
import { Link, useParams } from "react-router";
import {
  ArrowLeft,
  BarChart3,
  Pencil,
  UserRound,
} from "lucide-react";
import { ConfirmDialog } from "@/components/shared/dialogs";
import { ErrorState, PageContainer, PageHeader } from "@/components/shared/page";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { AccountLinkDialog } from "@/features/employees/AccountLinkDialog";
import { accountStatus } from "@/features/employees/account-status";
import { EmployeeAccountAccessCard } from "@/features/employees/components/EmployeeAccountAccessCard";
import { EmployeeDetailSkeleton } from "@/features/employees/components/EmployeeDetailSkeleton";
import { EmployeeEmploymentCard } from "@/features/employees/components/EmployeeEmploymentCard";
import { EmployeeIdentityCard } from "@/features/employees/components/EmployeeIdentityCard";
import { useDepartmentListQuery } from "@/features/departments/queries";
import {
  useEmployeeDetailQuery,
  useResendEmployeeInvitationMutation,
  useRevokeEmployeeInvitationMutation,
  useSendEmployeePasswordResetMutation,
} from "@/features/employees/queries";
import { usePageTitle } from "@/hooks";
import {
  PERMISSIONS,
  canManageEmployee,
  canViewPerformance,
} from "@/lib/permissions";
import { errorMessage, fullName } from "@/lib/utils";
import { useAuthStore, usePermissionHolder } from "@/stores/auth-store";

interface LinkDialogState {
  title: string;
  description: string;
  link: string;
  expiresAt: string | null;
  linkLabel: string;
}

export function EmployeeDetailPage() {
  const { id = "" } = useParams();
  const holder = usePermissionHolder();
  const [linkDialog, setLinkDialog] = useState<LinkDialogState | null>(null);
  const [revokeDialogOpen, setRevokeDialogOpen] = useState(false);
  const hasPermission = useAuthStore((state) => state.hasPermission);
  const canViewDepartments =
    hasPermission(PERMISSIONS.DEPARTMENTS_VIEW_ALL) ||
    hasPermission(PERMISSIONS.DEPARTMENTS_VIEW_DEPARTMENT);
  usePageTitle("Employee Details");

  const employeeQuery = useEmployeeDetailQuery(id, { enabled: Boolean(id) });

  const departmentsQuery = useDepartmentListQuery(
    { page: 1, limit: 100 },
    {
      enabled: canViewDepartments,
      staleTime: 60_000,
      queryKeyParams: { limit: 100, scope: "lookup" },
    },
  );

  const employee = employeeQuery.data;
  const departmentName = employee?.departmentId
    ? departmentsQuery.data?.items.find((department) => department.id === employee.departmentId)?.name ??
      "Assigned department"
    : null;
  const canEdit = Boolean(
    holder &&
      employee &&
      canManageEmployee(holder, {
        id: employee.id,
        departmentId: employee.departmentId,
        role: employee.role,
      }),
  );
  const canViewAnalytics = Boolean(
    holder &&
      employee &&
      canViewPerformance(holder, {
        id: employee.id,
        departmentId: employee.departmentId,
      }),
  );

  usePageTitle(employee ? fullName(employee) : "Employee Details");

  const resendInvitationMutation = useResendEmployeeInvitationMutation({
    onSent: (result) => {
      setLinkDialog({
        title: "Invitation sent",
        description: `An activation email has been queued for ${employee?.email ?? "this employee"}.`,
        link: result.activationUrl,
        expiresAt: result.expiresAt,
        linkLabel: "Activation link",
      });
    },
  });

  const revokeInvitationMutation = useRevokeEmployeeInvitationMutation({
    onSuccess: () => setRevokeDialogOpen(false),
    onError: () => setRevokeDialogOpen(false),
  });

  const sendPasswordResetMutation = useSendEmployeePasswordResetMutation({
    onSent: (result) => {
      setLinkDialog({
        title: "Password reset link sent",
        description: `A password reset email has been queued for ${employee?.email ?? "this employee"}.`,
        link: result.resetUrl,
        expiresAt: result.expiresAt,
        linkLabel: "Password reset link",
      });
    },
  });

  const status = employee ? accountStatus(employee) : "inactive";
  const statusText =
    status === "pending_activation"
      ? "Pending activation"
      : status === "active"
        ? "Active"
        : "Inactive";

  if (employeeQuery.isError) {
    return (
      <PageContainer>
        <PageHeader
          title="Employee Details"
          breadcrumbs={[{ label: "Employees", to: "/employees" }, { label: "Employee" }]}
        />
        <ErrorState
          title="Unable to load this employee"
          message={errorMessage(employeeQuery.error, "The employee record could not be loaded.")}
          onRetry={() => void employeeQuery.refetch()}
        />
      </PageContainer>
    );
  }

  return (
    <PageContainer>
      <PageHeader
        title={employee ? fullName(employee) : "Employee Details"}
        description="Employee account details and organizational assignment."
        breadcrumbs={[
          { label: "Employees", to: "/employees" },
          { label: employee ? fullName(employee) : "Details" },
        ]}
        actions={
          <>
            <Button asChild variant="secondary">
              <Link to="/employees">
                <ArrowLeft aria-hidden="true" />
                Back
              </Link>
            </Button>
            {canViewAnalytics ? (
              <Button asChild variant="secondary">
                <Link to={`/analytics/employees/${id}`}>
                  <BarChart3 aria-hidden="true" />
                  View Analytics
                </Link>
              </Button>
            ) : null}
            {canEdit ? (
              <Button asChild>
                <Link to={`/employees/${id}/edit`}>
                  <Pencil aria-hidden="true" />
                  Edit Employee
                </Link>
              </Button>
            ) : null}
          </>
        }
      />

      {employeeQuery.isLoading || !employee ? (
        <EmployeeDetailSkeleton />
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <EmployeeIdentityCard employee={employee} status={status} />

          <EmployeeEmploymentCard
            employee={employee}
            departmentName={departmentName}
            statusText={statusText}
          />

          <EmployeeAccountAccessCard
            employee={employee}
            status={status}
            canEdit={canEdit}
            resendPending={resendInvitationMutation.isPending}
            revokePending={revokeInvitationMutation.isPending}
            resetPending={sendPasswordResetMutation.isPending}
            onResendInvitation={() => resendInvitationMutation.mutate(employee.id)}
            onOpenRevokeDialog={() => setRevokeDialogOpen(true)}
            onSendPasswordReset={() => sendPasswordResetMutation.mutate(employee.id)}
          />

          {!canEdit ? (
            <div className="lg:col-span-3">
              <Alert variant="info">
                <span className="inline-flex items-center gap-2">
                  <UserRound className="size-4" aria-hidden="true" />
                  This profile is read-only for your role. Changes are managed by an authorized
                  administrator or department supervisor.
                </span>
              </Alert>
            </div>
          ) : null}
        </div>
      )}

      <AccountLinkDialog
        open={Boolean(linkDialog)}
        onOpenChange={(open) => {
          if (!open) setLinkDialog(null);
        }}
        title={linkDialog?.title ?? ""}
        description={linkDialog?.description ?? ""}
        link={linkDialog?.link ?? ""}
        expiresAt={linkDialog?.expiresAt ?? null}
        linkLabel={linkDialog?.linkLabel ?? "Account link"}
      />

      {employee ? (
        <ConfirmDialog
          open={revokeDialogOpen}
          onOpenChange={setRevokeDialogOpen}
          title="Revoke invitation"
          description={`Revoke the pending activation link for ${employee.email}? The link will stop working immediately. You can send a new invitation later.`}
          confirmLabel="Revoke invitation"
          variant="danger"
          loading={revokeInvitationMutation.isPending}
          onConfirm={async () => {
            try {
              await revokeInvitationMutation.mutateAsync(employee.id);
            } catch {
              // Error feedback is handled by the mutation callbacks.
            }
          }}
        />
      ) : null}
    </PageContainer>
  );
}
