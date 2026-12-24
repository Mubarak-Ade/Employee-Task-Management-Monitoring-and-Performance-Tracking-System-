import { useEffect } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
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
import { Select, Textarea } from "@/components/ui/input";
import { isActiveAssignment } from "@/features/tasks/helpers";
import {
  useAssignableEmployees,
  useReassignAssignmentMutation,
} from "@/features/tasks/queries";
import type { TaskAssignment, TaskRecord } from "@/lib/api/types";
import { errorMessage, fullName } from "@/lib/utils";

const reassignSchema = z.object({
  employeeId: z.uuid("Select a replacement employee."),
  reason: z
    .string()
    .trim()
    .min(1, "A reason is required.")
    .max(2000, "Reason must be 2000 characters or fewer."),
});

type ReassignValues = z.infer<typeof reassignSchema>;

export function ReassignAssignmentDialog({
  open,
  onOpenChange,
  task,
  assignment,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  task: TaskRecord;
  assignment: TaskAssignment;
}) {
  const employeesQuery = useAssignableEmployees(open);
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<ReassignValues>({
    resolver: zodResolver(reassignSchema),
    defaultValues: { employeeId: "", reason: "" },
  });

  useEffect(() => {
    if (open) reset({ employeeId: "", reason: "" });
  }, [open, reset]);

  const mutation = useReassignAssignmentMutation({
    onSuccess: () => onOpenChange(false),
  });

  const activeEmployeeIds = new Set(
    task.assignments.filter(isActiveAssignment).map((item) => item.employeeId),
  );
  const options = (employeesQuery.data?.items ?? []).filter(
    (employee) => !activeEmployeeIds.has(employee.id),
  );

  return (
    <Dialog open={open} onOpenChange={(next) => !mutation.isPending && onOpenChange(next)}>
      <DialogContent>
        <form
          onSubmit={handleSubmit((values) =>
            mutation.mutate({ assignmentId: assignment.id, values }),
          )}
          noValidate
        >
          <DialogHeader>
            <DialogTitle>Reassign Assignment</DialogTitle>
            <DialogDescription>
              Replace {fullName(assignment.employee)} with another active staff employee. The current
              assignment is cancelled and a new assignment is created for the replacement.
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="flex flex-col gap-4">
            <FormError message={mutation.error ? errorMessage(mutation.error) : null} />
            {employeesQuery.isError ? (
              <Alert variant="danger" title="Unable to load employees">
                {errorMessage(employeesQuery.error)}
              </Alert>
            ) : null}
            <FormField
              label="Replacement employee"
              htmlFor="reassign-employee"
              error={errors.employeeId?.message}
              required
            >
              <Select
                id="reassign-employee"
                disabled={mutation.isPending || employeesQuery.isLoading}
                aria-invalid={errors.employeeId ? true : undefined}
                {...register("employeeId")}
              >
                <option value="">Select an active staff member</option>
                {options.map((employee) => (
                  <option key={employee.id} value={employee.id}>
                    {fullName(employee)} · {employee.email}
                  </option>
                ))}
              </Select>
            </FormField>
            {!employeesQuery.isLoading && options.length === 0 ? (
              <Alert variant="warning">
                No eligible replacement employees are available in your directory scope.
              </Alert>
            ) : null}
            <FormField label="Reason" htmlFor="reassign-reason" error={errors.reason?.message} required>
              <Textarea
                id="reassign-reason"
                rows={3}
                placeholder="Explain why this assignment is being reassigned…"
                disabled={mutation.isPending}
                aria-invalid={errors.reason ? true : undefined}
                {...register("reason")}
              />
            </FormField>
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
            <Button
              type="submit"
              loading={mutation.isPending}
              disabled={employeesQuery.isLoading || options.length === 0}
            >
              Reassign
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
