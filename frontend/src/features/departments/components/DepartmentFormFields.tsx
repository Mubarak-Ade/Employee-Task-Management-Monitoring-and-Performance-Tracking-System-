import type { FieldErrors, UseFormRegister } from "react-hook-form";
import { FormField } from "@/components/shared/form-field";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox, Input, Label, Select, Textarea } from "@/components/ui/input";
import type { DepartmentFormValues } from "@/features/departments/department-form-schema";
import type { UserRecord } from "@/lib/api/types";
import { fullName } from "@/lib/utils";

export function DepartmentFormFields({
  mode,
  register,
  errors,
  managers,
  existingManagerId,
  managerOptionsMissingExisting,
}: {
  mode: "create" | "edit";
  register: UseFormRegister<DepartmentFormValues>;
  errors: FieldErrors<DepartmentFormValues>;
  managers: UserRecord[];
  existingManagerId: string | null;
  managerOptionsMissingExisting: boolean;
}) {
  return (
    <Card>
      <CardContent className="grid grid-cols-1 gap-4 p-5 sm:grid-cols-2 sm:p-6">
        <div className="sm:col-span-2">
          <h2 className="font-headline text-headline-md text-foreground">
            {mode === "create" ? "Department Details" : "Department Information"}
          </h2>
          <p className="font-body text-body-sm text-muted-foreground">
            Name, unique code, description and operational status.
          </p>
        </div>
        <FormField
          label="Department name"
          htmlFor="department-name"
          error={errors.name?.message}
          required
        >
          <Input
            id="department-name"
            placeholder="e.g. Data Science & AI"
            aria-invalid={errors.name ? true : undefined}
            {...register("name")}
          />
        </FormField>
        <FormField
          label="Department code"
          htmlFor="department-code"
          error={errors.code?.message}
          hint="Unique short code. Uppercase letters, numbers, hyphens and underscores."
          required
        >
          <Input
            id="department-code"
            placeholder="e.g. DSAI"
            aria-invalid={errors.code ? true : undefined}
            {...register("code")}
          />
        </FormField>
        <FormField
          label="Description"
          htmlFor="department-description"
          error={errors.description?.message}
          className="sm:col-span-2"
        >
          <Textarea
            id="department-description"
            rows={4}
            placeholder="Describe the department's responsibilities…"
            aria-invalid={errors.description ? true : undefined}
            {...register("description")}
          />
        </FormField>
        {mode === "edit" ? (
          <FormField
            label="Department manager"
            htmlFor="department-manager"
            hint="Managers must be active supervisors belonging to this department. Each supervisor can manage one department."
            className="sm:col-span-2"
          >
            <Select id="department-manager" {...register("managerId")}>
              <option value="">No manager assigned</option>
              {managerOptionsMissingExisting ? (
                <option value={existingManagerId ?? ""}>Current manager</option>
              ) : null}
              {managers.map((manager) => (
                <option key={manager.id} value={manager.id}>
                  {fullName(manager)} · {manager.email}
                </option>
              ))}
            </Select>
          </FormField>
        ) : null}
        <div className="flex items-center gap-2 sm:col-span-2">
          <Checkbox id="department-active" {...register("isActive")} />
          <div className="flex flex-col">
            <Label htmlFor="department-active">Department is active</Label>
            <span className="font-body text-label-sm text-muted-foreground">
              Inactive departments remain visible in records but cannot receive new assignments.
            </span>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
