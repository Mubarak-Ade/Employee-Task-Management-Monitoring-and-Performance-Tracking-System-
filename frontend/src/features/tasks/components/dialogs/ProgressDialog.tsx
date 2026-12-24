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
import { Input, Textarea } from "@/components/ui/input";
import { useUpdateAssignmentProgressMutation } from "@/features/tasks/queries";
import type { TaskAssignment } from "@/lib/api/types";
import { errorMessage, fullName } from "@/lib/utils";

const progressSchema = z.object({
  progressPercent: z
    .string()
    .min(1, "Progress is required.")
    .refine((value) => {
      const parsed = Number(value);
      return Number.isInteger(parsed) && parsed >= 0 && parsed <= 100;
    }, "Enter a whole number between 0 and 100."),
  note: z.string().trim().max(2000, "Note must be 2000 characters or fewer."),
});

type ProgressValues = z.infer<typeof progressSchema>;

export function ProgressDialog({
  open,
  onOpenChange,
  assignment,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  assignment: TaskAssignment;
}) {
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<ProgressValues>({
    resolver: zodResolver(progressSchema),
    defaultValues: { progressPercent: "0", note: "" },
  });

  useEffect(() => {
    if (open) {
      reset({ progressPercent: String(assignment.progressPercent), note: "" });
    }
  }, [open, assignment.progressPercent, reset]);

  const mutation = useUpdateAssignmentProgressMutation({
    onSuccess: () => onOpenChange(false),
  });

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
            <DialogTitle>Update Progress</DialogTitle>
            <DialogDescription>
              Record the completion percentage for {fullName(assignment.employee)}. Only the assigned
              employee can update progress while the assignment is in progress.
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="flex flex-col gap-4">
            <FormError message={mutation.error ? errorMessage(mutation.error) : null} />
            <FormField
              label="Progress percentage"
              htmlFor="assignment-progress"
              error={errors.progressPercent?.message}
              hint="A whole number from 0 to 100."
              required
            >
              <Input
                id="assignment-progress"
                type="number"
                min={0}
                max={100}
                step={1}
                disabled={mutation.isPending}
                aria-invalid={errors.progressPercent ? true : undefined}
                {...register("progressPercent")}
              />
            </FormField>
            <FormField
              label="Progress note"
              htmlFor="assignment-progress-note"
              error={errors.note?.message}
              hint="Optional context recorded in the task activity history."
            >
              <Textarea
                id="assignment-progress-note"
                rows={3}
                placeholder="What was completed since the last update?"
                disabled={mutation.isPending}
                {...register("note")}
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
              Save Progress
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
