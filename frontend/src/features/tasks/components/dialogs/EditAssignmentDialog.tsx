import { useEffect } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { FormError } from "@/components/shared/form-error";
import { FormField } from "@/components/shared/form-field";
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
import { useUpdateAssignmentMutation } from "@/features/tasks/queries";
import type { TaskAssignment, TaskRecord } from "@/lib/api/types";
import { errorMessage, fullName } from "@/lib/utils";

const editAssignmentSchema = z.object({
  responsibilityTitle: z
    .string()
    .trim()
    .max(200, "Responsibility title must be 200 characters or fewer."),
  responsibilityDescription: z
    .string()
    .trim()
    .max(2000, "Responsibility description must be 2000 characters or fewer."),
  assignmentType: z.union([z.literal(""), z.enum(["shared", "individual"])]),
  reason: z.string().trim().max(2000, "Reason must be 2000 characters or fewer."),
});

type EditAssignmentValues = z.infer<typeof editAssignmentSchema>;

export function EditAssignmentDialog({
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
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<EditAssignmentValues>({
    resolver: zodResolver(editAssignmentSchema),
    defaultValues: {
      responsibilityTitle: assignment.responsibilityTitle ?? "",
      responsibilityDescription: assignment.responsibilityDescription ?? "",
      assignmentType: assignment.assignmentType,
      reason: "",
    },
  });

  useEffect(() => {
    if (open) {
      reset({
        responsibilityTitle: assignment.responsibilityTitle ?? "",
        responsibilityDescription: assignment.responsibilityDescription ?? "",
        assignmentType: assignment.assignmentType,
        reason: "",
      });
    }
  }, [open, assignment, reset]);

  const mutation = useUpdateAssignmentMutation({
    onSuccess: () => onOpenChange(false),
  });

  return (
    <Dialog open={open} onOpenChange={(next) => !mutation.isPending && onOpenChange(next)}>
      <DialogContent>
        <form
          onSubmit={handleSubmit((values) =>
            mutation.mutate({ task, assignment, values }),
          )}
          noValidate
        >
          <DialogHeader>
            <DialogTitle>Edit Assignment</DialogTitle>
            <DialogDescription>
              Update the responsibility described for {fullName(assignment.employee)}. The employee
              and assignment progress are not changed here.
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="flex flex-col gap-4">
            <FormError message={mutation.error ? errorMessage(mutation.error) : null} />
            <FormField
              label="Responsibility title"
              htmlFor="edit-assignment-title"
              error={errors.responsibilityTitle?.message}
              hint="Leave blank to clear the optional title."
            >
              <Input
                id="edit-assignment-title"
                disabled={mutation.isPending}
                {...register("responsibilityTitle")}
              />
            </FormField>
            <FormField
              label="Responsibility description"
              htmlFor="edit-assignment-description"
              error={errors.responsibilityDescription?.message}
              hint="Leave blank to clear the optional description."
            >
              <Textarea
                id="edit-assignment-description"
                rows={3}
                disabled={mutation.isPending}
                {...register("responsibilityDescription")}
              />
            </FormField>
            {task.responsibilityMode === "mixed" ? (
              <FormField
                label="Assignment type"
                htmlFor="edit-assignment-type"
                error={errors.assignmentType?.message}
                required
              >
                <Select
                  id="edit-assignment-type"
                  disabled={mutation.isPending}
                  {...register("assignmentType")}
                >
                  <option value="shared">Shared</option>
                  <option value="individual">Individual</option>
                </Select>
              </FormField>
            ) : (
              <div className="flex flex-col gap-1">
                <span className="font-label text-label-md text-foreground">Assignment type</span>
                <span className="inline-flex w-fit items-center rounded-sm bg-primary-tint px-2 py-1 font-label text-label-sm text-primary">
                  {task.responsibilityMode === "shared" ? "Shared" : "Individual"}
                </span>
              </div>
            )}
            <FormField
              label="Change reason"
              htmlFor="edit-assignment-reason"
              error={errors.reason?.message}
              hint="Optional; recorded in task activity history."
            >
              <Textarea
                id="edit-assignment-reason"
                rows={2}
                placeholder="Why is this assignment description changing?"
                disabled={mutation.isPending}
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
            <Button type="submit" loading={mutation.isPending}>
              Save Changes
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
