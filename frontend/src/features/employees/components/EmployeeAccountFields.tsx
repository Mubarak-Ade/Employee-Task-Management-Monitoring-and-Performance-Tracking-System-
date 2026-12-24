import type { FieldErrors, UseFormRegister } from "react-hook-form";
import { FormField } from "@/components/shared/form-field";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox, Input, Label, Select } from "@/components/ui/input";
import type { EmployeeFormValues } from "@/features/employees/employee-form-schema";
import type { DepartmentRecord, UserRole } from "@/lib/api/types";

export function EmployeeAccountFields({
  mode,
  register,
  errors,
  selectedRole,
  roleOptions,
  roleLocked,
  departmentLocked,
  isSuperAdmin,
  departments,
}: {
  mode: "create" | "edit";
  register: UseFormRegister<EmployeeFormValues>;
  errors: FieldErrors<EmployeeFormValues>;
  selectedRole: UserRole;
  roleOptions: Array<{ value: UserRole; label: string }>;
  roleLocked: boolean;
  departmentLocked: boolean;
  isSuperAdmin: boolean;
  departments: DepartmentRecord[];
}) {
  return (
    <Card>
      <CardContent className="grid grid-cols-1 gap-4 p-5 sm:grid-cols-2 sm:p-6">
        <div className="sm:col-span-2">
          <h2 className="font-headline text-headline-md text-foreground">
            Account Information
          </h2>
          <p className="font-body text-body-sm text-muted-foreground">
            Identity and employment scope.
          </p>
        </div>
        <FormField
          label="First name"
          htmlFor="employee-first-name"
          error={errors.firstName?.message}
          required
        >
          <Input
            id="employee-first-name"
            autoComplete="given-name"
            aria-invalid={errors.firstName ? true : undefined}
            {...register("firstName")}
          />
        </FormField>
        <FormField
          label="Last name"
          htmlFor="employee-last-name"
          error={errors.lastName?.message}
          required
        >
          <Input
            id="employee-last-name"
            autoComplete="family-name"
            aria-invalid={errors.lastName ? true : undefined}
            {...register("lastName")}
          />
        </FormField>
        <FormField
          label="Email address"
          htmlFor="employee-email"
          error={errors.email?.message}
          required
          className="sm:col-span-2"
        >
          <Input
            id="employee-email"
            type="email"
            autoComplete="email"
            aria-invalid={errors.email ? true : undefined}
            {...register("email")}
          />
        </FormField>
        <FormField
          label="Role"
          htmlFor="employee-role"
          error={errors.role?.message}
          required
          hint={roleLocked ? "Only System Admins can change roles." : undefined}
        >
          <Select id="employee-role" disabled={roleLocked} {...register("role")}>
            {roleOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </Select>
        </FormField>
        <FormField
          label="Department"
          htmlFor="employee-department"
          error={errors.departmentId?.message}
          hint={
            selectedRole === "super_admin"
              ? "System Admins are organization-wide and are not assigned to a department."
              : departmentLocked
                ? "Supervisors cannot move employees between departments."
                : undefined
          }
          required={selectedRole !== "super_admin"}
        >
          <Select
            id="employee-department"
            disabled={
              selectedRole === "super_admin" ||
              departmentLocked ||
              (mode === "create" && !isSuperAdmin)
            }
            aria-invalid={errors.departmentId ? true : undefined}
            {...register("departmentId")}
          >
            <option value="">Select a department</option>
            {departments.map((department) => (
              <option key={department.id} value={department.id}>
                {department.name}
              </option>
            ))}
          </Select>
        </FormField>
        {mode === "edit" ? (
          <div className="flex items-center gap-2 sm:col-span-2">
            <Checkbox id="employee-active" {...register("isActive")} />
            <div className="flex flex-col">
              <Label htmlFor="employee-active">Account is active</Label>
              <span className="font-body text-label-sm text-muted-foreground">
                Inactive employees cannot sign in; deactivation revokes active
                sessions and pending account links.
              </span>
            </div>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
