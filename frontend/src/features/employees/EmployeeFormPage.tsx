import { useEffect, useState } from "react";
import { Link, Navigate, useNavigate, useParams } from "react-router";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { ArrowLeft } from "lucide-react";
import { ErrorState, PageContainer, PageHeader } from "@/components/shared/page";
import { Button } from "@/components/ui/button";
import { AccountLinkDialog } from "@/features/employees/AccountLinkDialog";
import { EmployeeFormLayout } from "@/features/employees/components/EmployeeFormLayout";
import { useDepartmentListQuery } from "@/features/departments/queries";
import {
  employeeFormSchema,
  type EmployeeFormValues,
} from "@/features/employees/employee-form-schema";
import {
  useCreateEmployeeMutation,
  useEmployeeDetailQuery,
  useUpdateEmployeeMutation,
} from "@/features/employees/queries";
import { usePageTitle } from "@/hooks";
import type { UserRole } from "@/lib/api/types";
import { PERMISSIONS } from "@/lib/permissions";
import { errorMessage, fullName } from "@/lib/utils";
import { useAuthStore } from "@/stores/auth-store";

interface InvitationDialogState {
  employeeId: string;
  email: string;
  activationUrl: string;
  expiresAt: string | null;
}

export function EmployeeFormPage({ mode }: { mode: "create" | "edit" }) {
  usePageTitle(mode === "create" ? "Add Employee" : "Edit Employee");
  const [invitationDialog, setInvitationDialog] = useState<InvitationDialogState | null>(null);
  const navigate = useNavigate();
  const { id = "" } = useParams();
  const currentUser = useAuthStore((state) => state.user);
  const hasPermission = useAuthStore((state) => state.hasPermission);
  const canManageAll = hasPermission(PERMISSIONS.EMPLOYEES_MANAGE_ALL);
  const canManageDepartment = hasPermission(PERMISSIONS.EMPLOYEES_MANAGE_DEPARTMENT);
  const canManage = canManageAll || canManageDepartment;
  const canViewDepartments =
    hasPermission(PERMISSIONS.DEPARTMENTS_VIEW_ALL) ||
    hasPermission(PERMISSIONS.DEPARTMENTS_VIEW_DEPARTMENT);
  const isSuperAdmin = currentUser?.role === "super_admin";

  const employeeQuery = useEmployeeDetailQuery(id, {
    enabled: mode === "edit" && Boolean(id),
  });

  const departmentsQuery = useDepartmentListQuery(
    { page: 1, limit: 100 },
    {
      enabled: canManage && canViewDepartments,
      staleTime: 60_000,
      queryKeyParams: { limit: 100, scope: "form" },
    },
  );

  const {
    register,
    handleSubmit,
    reset,
    watch,
    setValue,
    formState: { errors },
  } = useForm<EmployeeFormValues>({
    resolver: zodResolver(employeeFormSchema),
    defaultValues: {
      firstName: "",
      lastName: "",
      email: "",
      role: "staff",
      departmentId: isSuperAdmin ? "" : currentUser?.departmentId ?? "",
      isActive: true,
    },
  });

  const selectedRole = watch("role");
  const employee = employeeQuery.data;

  useEffect(() => {
    if (mode === "edit" && employee) {
      reset({
        firstName: employee.firstName,
        lastName: employee.lastName,
        email: employee.email,
        role: employee.role,
        departmentId: employee.departmentId ?? "",
        isActive: employee.isActive,
      });
    }
  }, [employee, mode, reset]);

  useEffect(() => {
    if (mode === "create" && !isSuperAdmin && departmentsQuery.data?.items.length === 1) {
      setValue("departmentId", departmentsQuery.data.items[0]!.id);
    }
  }, [departmentsQuery.data, isSuperAdmin, mode, setValue]);

  useEffect(() => {
    if (selectedRole === "super_admin") setValue("departmentId", "");
  }, [selectedRole, setValue]);

  const createMutation = useCreateEmployeeMutation({
    onInvitationCreated: (saved) => {
      setInvitationDialog({
        employeeId: saved.id,
        email: saved.email,
        activationUrl: saved.activationUrl,
        expiresAt: saved.invitationExpiresAt,
      });
    },
    onCreated: (saved) => {
      navigate(`/employees/${saved.id}`, { replace: true });
    },
  });

  const updateMutation = useUpdateEmployeeMutation(id, {
    onUpdated: (saved) => {
      navigate(`/employees/${saved.id}`, { replace: true });
    },
  });

  const mutationError =
    mode === "create" ? createMutation.error : updateMutation.error;
  const mutationPending =
    mode === "create" ? createMutation.isPending : updateMutation.isPending;

  const onSubmit = handleSubmit((values) => {
    if (mode === "create") createMutation.mutate(values);
    else updateMutation.mutate(values);
  });

  const handleInvitationDialogChange = (open: boolean) => {
    if (!open && invitationDialog) {
      const targetId = invitationDialog.employeeId;
      setInvitationDialog(null);
      navigate(`/employees/${targetId}`, { replace: true });
    }
  };

  if (!canManage) {
    return <Navigate to="/403" replace />;
  }

  if (mode === "edit" && employeeQuery.isError) {
    return (
      <PageContainer>
        <PageHeader
          title="Edit Employee"
          breadcrumbs={[
            { label: "Employees", to: "/employees" },
            { label: "Employee", to: `/employees/${id}` },
            { label: "Edit" },
          ]}
        />
        <ErrorState
          title="Unable to load this employee"
          message={errorMessage(employeeQuery.error, "The employee record could not be loaded.")}
          onRetry={() => void employeeQuery.refetch()}
        />
      </PageContainer>
    );
  }

  const roleOptions: Array<{ value: UserRole; label: string }> = isSuperAdmin
    ? [
        { value: "staff", label: "Staff" },
        { value: "supervisor", label: "Supervisor" },
        { value: "super_admin", label: "System Admin" },
      ]
    : [{ value: "staff", label: "Staff" }];

  const roleLocked = !isSuperAdmin && mode === "edit";
  const departmentLocked = !isSuperAdmin && mode === "edit";
  const departments = departmentsQuery.data?.items ?? [];
  const loadingEdit = mode === "edit" && employeeQuery.isLoading;

  return (
    <PageContainer>
      <PageHeader
        title={mode === "create" ? "Add Employee" : "Edit Employee"}
        description={
          mode === "create"
            ? "Create an employee account and send an invitation to activate it."
            : employee
              ? `Update account details for ${fullName(employee)}.`
              : "Update employee account details."
        }
        breadcrumbs={[
          { label: "Employees", to: "/employees" },
          ...(mode === "edit" && employee
            ? [{ label: fullName(employee), to: `/employees/${id}` }]
            : []),
          { label: mode === "create" ? "Add Employee" : "Edit Employee" },
        ]}
        actions={
          <Button asChild variant="secondary">
            <Link to={mode === "edit" ? `/employees/${id}` : "/employees"}>
              <ArrowLeft aria-hidden="true" />
              Cancel
            </Link>
          </Button>
        }
      />

      {loadingEdit ? (
        <div className="h-96 animate-pulse rounded-md border border-border bg-card" />
      ) : (
        <EmployeeFormLayout
          mode={mode}
          id={id}
          error={mutationError}
          isPending={mutationPending}
          isSuperAdmin={isSuperAdmin}
          register={register}
          errors={errors}
          selectedRole={selectedRole}
          roleOptions={roleOptions}
          roleLocked={roleLocked}
          departmentLocked={departmentLocked}
          departments={departments}
          onSubmit={onSubmit}
        />
      )}

      <AccountLinkDialog
        open={Boolean(invitationDialog)}
        onOpenChange={handleInvitationDialogChange}
        title="Invitation sent"
        description={
          invitationDialog
            ? `An activation email has been queued for ${invitationDialog.email}.`
            : ""
        }
        link={invitationDialog?.activationUrl ?? ""}
        expiresAt={invitationDialog?.expiresAt ?? null}
        linkLabel="Activation link"
      />
    </PageContainer>
  );
}
