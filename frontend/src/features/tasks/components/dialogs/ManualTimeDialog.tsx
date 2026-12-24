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
import { Input } from "@/components/ui/input";
import { useCreateManualTimeMutation } from "@/features/tasks/queries";
import type { TaskAssignment } from "@/lib/api/types";
import { errorMessage, fullName, toDateTimeLocalValue } from "@/lib/utils";

const manualTimeSchema = z
  .object({
    startedAt: z.string().min(1, "Start time is required."),
    endedAt: z.string().min(1, "End time is required."),
  })
  .superRefine((values, context) => {
    const start = new Date(values.startedAt);
    const end = new Date(values.endedAt);
    if (Number.isNaN(start.getTime())) {
      context.addIssue({ code: "custom", path: ["startedAt"], message: "Enter a valid start time." });
    }
    if (Number.isNaN(end.getTime())) {
      context.addIssue({ code: "custom", path: ["endedAt"], message: "Enter a valid end time." });
      return;
    }
    if (end.getTime() > Date.now()) {
      context.addIssue({ code: "custom", path: ["endedAt"], message: "Manual time cannot end in the future." });
    }
    if (end.getTime() <= start.getTime()) {
      context.addIssue({ code: "custom", path: ["endedAt"], message: "End time must be after start time." });
    }
  });

type ManualTimeValues = z.infer<typeof manualTimeSchema>;

export function ManualTimeDialog({
  open,
  onOpenChange,
  assignment,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  assignment: TaskAssignment;
}) {
  const now = new Date();
  const defaultStart = toDateTimeLocalValue(new Date(now.getTime() - 60 * 60_000));
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<ManualTimeValues>({
    resolver: zodResolver(manualTimeSchema),
    defaultValues: { startedAt: defaultStart, endedAt: toDateTimeLocalValue(now) },
  });

  useEffect(() => {
    if (open) {
      const current = new Date();
      reset({
        startedAt: toDateTimeLocalValue(new Date(current.getTime() - 60 * 60_000)),
        endedAt: toDateTimeLocalValue(current),
      });
    }
  }, [open, reset]);

  const mutation = useCreateManualTimeMutation({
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
            <DialogTitle>Log Manual Time</DialogTitle>
            <DialogDescription>
              Add a completed time interval for {fullName(assignment.employee)}. Entries cannot
              overlap existing time records or end in the future.
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="flex flex-col gap-4">
            <FormError message={mutation.error ? errorMessage(mutation.error) : null} />
            <FormField label="Started at" htmlFor="manual-time-start" error={errors.startedAt?.message} required>
              <Input
                id="manual-time-start"
                type="datetime-local"
                disabled={mutation.isPending}
                aria-invalid={errors.startedAt ? true : undefined}
                {...register("startedAt")}
              />
            </FormField>
            <FormField label="Ended at" htmlFor="manual-time-end" error={errors.endedAt?.message} required>
              <Input
                id="manual-time-end"
                type="datetime-local"
                max={toDateTimeLocalValue(new Date())}
                disabled={mutation.isPending}
                aria-invalid={errors.endedAt ? true : undefined}
                {...register("endedAt")}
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
              Log Time
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
