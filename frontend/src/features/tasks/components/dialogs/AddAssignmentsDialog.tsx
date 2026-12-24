import { useEffect } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useFieldArray, useForm } from "react-hook-form";
import { z } from "zod";
import { Plus, Save, Trash2 } from "lucide-react";
import { FormError } from "@/components/shared/form-error";
import { FormField } from "@/components/shared/form-field";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input, Select, Textarea } from "@/components/ui/input";
import { isActiveAssignment } from "@/features/tasks/helpers";
import {
  useAddAssignmentsMutation,
  useAssignableEmployees,
} from "@/features/tasks/queries";
import type { TaskRecord } from "@/lib/api/types";
import { errorMessage, fullName } from "@/lib/utils";

const addAssignmentRowSchema = z.object({
  employeeId: z.uuid("Select a valid employee."),
  responsibilityTitle: z.string().trim().max(200, "Responsibility title must be 200 characters or fewer."),
  responsibilityDescription: z
    .string()
    .trim()
    .max(2000, "Responsibility description must be 2000 characters or fewer."),
  assignmentType: z.union([z.literal(""), z.enum(["shared", "individual"])]),
});

const addAssignmentsSchema = z
  .object({
    assignments: z.array(addAssignmentRowSchema).min(1, "Add at least one employee.").max(100),
  })
  .superRefine((values, context) => {
    const seen = new Set<string>();
    values.assignments.forEach((assignment, index) => {
      if (seen.has(assignment.employeeId)) {
        context.addIssue({
          code: "custom",
          path: ["assignments", index, "employeeId"],
          message: "This employee is already included in this request.",
        });
      }
      seen.add(assignment.employeeId);
    });
  });

type AddAssignmentsValues = z.infer<typeof addAssignmentsSchema>;

export function AddAssignmentsDialog({
  open,
  onOpenChange,
  task,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  task: TaskRecord;
}) {
  const employeesQuery = useAssignableEmployees(open);
  const {
    register,
    control,
    handleSubmit,
    reset,
    watch,
    formState: { errors },
  } = useForm<AddAssignmentsValues>({
    resolver: zodResolver(addAssignmentsSchema),
    defaultValues: {
      assignments: [
        {
          employeeId: "",
          responsibilityTitle: "",
          responsibilityDescription: "",
          assignmentType: "",
        },
      ],
    },
  });
  const { fields, append, remove } = useFieldArray({ control, name: "assignments" });
  const rows = watch("assignments");

  useEffect(() => {
    if (open) {
      reset({
        assignments: [
          {
            employeeId: "",
            responsibilityTitle: "",
            responsibilityDescription: "",
            assignmentType: "",
          },
        ],
      });
    }
  }, [open, reset]);

  const mutation = useAddAssignmentsMutation({
    onSuccess: () => onOpenChange(false),
  });

  const activeEmployeeIds = new Set(
    task.assignments.filter(isActiveAssignment).map((assignment) => assignment.employeeId),
  );
  const employeeOptions = (employeesQuery.data?.items ?? []).filter(
    (employee) => !activeEmployeeIds.has(employee.id),
  );

  return (
    <Dialog open={open} onOpenChange={(next) => !mutation.isPending && onOpenChange(next)}>
      <DialogContent className="max-w-2xl">
        <form
          onSubmit={handleSubmit((values) => mutation.mutate({ task, values }))}
          noValidate
        >
          <DialogHeader>
            <DialogTitle>Add Assignments</DialogTitle>
            <DialogDescription>
              Add one or more active staff members to this task. Existing active assignees are excluded.
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="flex flex-col gap-4">
            <FormError message={mutation.error ? errorMessage(mutation.error) : null} />
            {employeeOptions.length === 0 && !employeesQuery.isLoading ? (
              <Alert variant="warning">
                No additional active staff are available in your directory scope.
              </Alert>
            ) : null}
            {fields.map((field, index) => {
              const fieldErrors = errors.assignments?.[index];
              const selectedEmployeeId = rows?.[index]?.employeeId;
              return (
                <fieldset
                  key={field.id}
                  className="flex flex-col gap-3 rounded-md border border-border bg-surface-secondary/30 p-4"
                >
                  <legend className="px-1 font-label text-label-md text-foreground">
                    Assignment {index + 1}
                  </legend>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <FormField
                      label="Employee"
                      htmlFor={`add-assignment-employee-${index}`}
                      error={fieldErrors?.employeeId?.message}
                      required
                    >
                      <Select
                        id={`add-assignment-employee-${index}`}
                        disabled={mutation.isPending || employeesQuery.isLoading}
                        aria-invalid={fieldErrors?.employeeId ? true : undefined}
                        {...register(`assignments.${index}.employeeId`)}
                      >
                        <option value="">Select an active staff member</option>
                        {employeeOptions.map((employee) => (
                          <option key={employee.id} value={employee.id}>
                            {fullName(employee)} · {employee.email}
                          </option>
                        ))}
                        {selectedEmployeeId &&
                        !employeeOptions.some((employee) => employee.id === selectedEmployeeId) ? (
                          <option value={selectedEmployeeId}>Currently selected employee</option>
                        ) : null}
                      </Select>
                    </FormField>
                    {task.responsibilityMode === "mixed" ? (
                      <FormField
                        label="Assignment type"
                        htmlFor={`add-assignment-type-${index}`}
                        error={fieldErrors?.assignmentType?.message}
                        required
                      >
                        <Select
                          id={`add-assignment-type-${index}`}
                          disabled={mutation.isPending}
                          {...register(`assignments.${index}.assignmentType`)}
                        >
                          <option value="">Select type</option>
                          <option value="shared">Shared</option>
                          <option value="individual">Individual</option>
                        </Select>
                      </FormField>
                    ) : (
                      <div className="flex flex-col justify-end gap-1.5 pb-2">
                        <span className="font-label text-label-sm text-muted-foreground">Assignment type</span>
                        <span className="inline-flex w-fit items-center rounded-sm bg-primary-tint px-2 py-1 font-label text-label-sm text-primary">
                          {task.responsibilityMode === "shared" ? "Shared" : "Individual"}
                        </span>
                      </div>
                    )}
                    <FormField
                      label="Responsibility title"
                      htmlFor={`add-assignment-title-${index}`}
                      error={fieldErrors?.responsibilityTitle?.message}
                    >
                      <Input
                        id={`add-assignment-title-${index}`}
                        placeholder="Optional short label"
                        disabled={mutation.isPending}
                        {...register(`assignments.${index}.responsibilityTitle`)}
                      />
                    </FormField>
                    <FormField
                      label="Responsibility description"
                      htmlFor={`add-assignment-description-${index}`}
                      error={fieldErrors?.responsibilityDescription?.message}
                    >
                      <Textarea
                        id={`add-assignment-description-${index}`}
                        rows={3}
                        placeholder="Optional description of the employee's responsibility"
                        disabled={mutation.isPending}
                        {...register(`assignments.${index}.responsibilityDescription`)}
                      />
                    </FormField>
                  </div>
                  {fields.length > 1 ? (
                    <div className="flex justify-end">
                      <Button
                        type="button"
                        variant="danger-outline"
                        size="sm"
                        disabled={mutation.isPending}
                        onClick={() => remove(index)}
                      >
                        <Trash2 aria-hidden="true" />
                        Remove
                      </Button>
                    </div>
                  ) : null}
                </fieldset>
              );
            })}
            <div>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={mutation.isPending || fields.length >= 100}
                onClick={() =>
                  append({
                    employeeId: "",
                    responsibilityTitle: "",
                    responsibilityDescription: "",
                    assignmentType: "",
                  })
                }
              >
                <Plus aria-hidden="true" />
                Add Another
              </Button>
            </div>
          </DialogBody>
          <DialogFooter>
            <Button
              type="button"
              variant="secondary"
              disabled={mutation.isPending}
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="submit" loading={mutation.isPending}>
              <Save aria-hidden="true" />
              Add Assignments
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
