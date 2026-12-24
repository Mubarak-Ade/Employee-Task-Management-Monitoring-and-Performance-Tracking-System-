import type { FieldErrors, UseFormRegister } from "react-hook-form";
import type { BaseSyntheticEvent } from "react";
import { Link } from "react-router";
import { Save } from "lucide-react";
import { FormError } from "@/components/shared/form-error";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { EmployeeAccountFields } from "@/features/employees/components/EmployeeAccountFields";
import type { EmployeeFormValues } from "@/features/employees/employee-form-schema";
import type { DepartmentRecord, UserRole } from "@/lib/api/types";
import { errorMessage } from "@/lib/utils";

export function EmployeeFormLayout({
  mode,
  id,
  error,
  isPending,
  isSuperAdmin,
  register,
  errors,
  selectedRole,
  roleOptions,
  roleLocked,
  departmentLocked,
  departments,
  onSubmit,
}: {
  mode: "create" | "edit";
  id: string;
  error: unknown;
  isPending: boolean;
  isSuperAdmin: boolean;
  register: UseFormRegister<EmployeeFormValues>;
  errors: FieldErrors<EmployeeFormValues>;
  selectedRole: UserRole;
  roleOptions: Array<{ value: UserRole; label: string }>;
  roleLocked: boolean;
  departmentLocked: boolean;
  departments: DepartmentRecord[];
  onSubmit: (event?: BaseSyntheticEvent) => Promise<unknown>;
}) {
  return (
    <form
      onSubmit={onSubmit}
      noValidate
      className="flex flex-col gap-6"
      aria-label="Employee form"
    >
      <FormError message={error ? errorMessage(error) : null} />

      {!isSuperAdmin && mode === "create" ? (
        <Alert variant="info">
          Supervisors can create staff accounts in their own department. Role and department
          are fixed to your authorized scope.
        </Alert>
      ) : null}

      {mode === "create" ? (
        <Alert variant="info">
          The employee will receive an activation link by email and choose their own password.
          You can also copy the link after the account is created.
        </Alert>
      ) : null}

      <EmployeeAccountFields
        mode={mode}
        register={register}
        errors={errors}
        selectedRole={selectedRole}
        roleOptions={roleOptions}
        roleLocked={roleLocked}
        departmentLocked={departmentLocked}
        isSuperAdmin={isSuperAdmin}
        departments={departments}
      />

      <div className="flex flex-wrap justify-end gap-3">
        <Button asChild variant="secondary">
          <Link to={mode === "edit" ? `/employees/${id}` : "/employees"}>
            Cancel
          </Link>
        </Button>
        <Button type="submit" loading={isPending}>
          <Save aria-hidden="true" />
          {mode === "create" ? "Create Employee" : "Save Changes"}
        </Button>
      </div>
    </form>
  );
}
