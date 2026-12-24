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
import { useCreateTimeAdjustmentMutation } from "@/features/tasks/queries";
import type { TimeEntry } from "@/lib/api/types";
import { errorMessage, formatDateTime, toDateTimeLocalValue } from "@/lib/utils";

const adjustmentSchema = z
  .object({
    newStartedAt: z.string().min(1, "Start time is required."),
    newEndedAt: z.string().min(1, "End time is required."),
    reason: z
      .string()
      .trim()
      .min(1, "A reason is required.")
      .max(2000, "Reason must be 2000 characters or fewer."),
  })
  .superRefine((values, context) => {
    const start = new Date(values.newStartedAt);
    const end = new Date(values.newEndedAt);
    if (Number.isNaN(start.getTime())) {
      context.addIssue({ code: "custom", path: ["newStartedAt"], message: "Enter a valid start time." });
    }
    if (Number.isNaN(end.getTime())) {
      context.addIssue({ code: "custom", path: ["newEndedAt"], message: "Enter a valid end time." });
      return;
    }
    if (end.getTime() <= start.getTime()) {
      context.addIssue({ code: "custom", path: ["newEndedAt"], message: "End time must be after start time." });
    }
  });

type AdjustmentValues = z.infer<typeof adjustmentSchema>;

export function TimeAdjustmentDialog({
  open,
  onOpenChange,
  entry,
  direct,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  entry: TimeEntry;
  direct: boolean;
}) {
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<AdjustmentValues>({
    resolver: zodResolver(adjustmentSchema),
    defaultValues: {
      newStartedAt: toDateTimeLocalValue(entry.startedAt),
      newEndedAt: toDateTimeLocalValue(entry.endedAt),
      reason: "",
    },
  });

  useEffect(() => {
    if (open) {
      reset({
        newStartedAt: toDateTimeLocalValue(entry.startedAt),
        newEndedAt: toDateTimeLocalValue(entry.endedAt),
        reason: "",
      });
    }
  }, [open, entry.startedAt, entry.endedAt, reset]);

  const mutation = useCreateTimeAdjustmentMutation({
    direct,
    onSuccess: () => onOpenChange(false),
  });

  return (
    <Dialog open={open} onOpenChange={(next) => !mutation.isPending && onOpenChange(next)}>
      <DialogContent>
        <form
          onSubmit={handleSubmit((values) =>
            mutation.mutate({ entryId: entry.id, values }),
          )}
          noValidate
        >
          <DialogHeader>
            <DialogTitle>{direct ? "Adjust Time Entry" : "Request Time Adjustment"}</DialogTitle>
            <DialogDescription>
              {direct
                ? "As an authorized reviewer, this correction is applied and approved immediately."
                : "Your request will be reviewed by the assigning supervisor before the time entry changes."}
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="flex flex-col gap-4">
            <FormError message={mutation.error ? errorMessage(mutation.error) : null} />
            <div className="rounded-sm border border-border bg-surface-secondary/50 px-3 py-2 font-body text-body-sm text-secondary-foreground">
              Current interval: {formatDateTime(entry.startedAt)} → {formatDateTime(entry.endedAt)}
            </div>
            <FormField
              label="New started at"
              htmlFor="adjustment-start"
              error={errors.newStartedAt?.message}
              required
            >
              <Input
                id="adjustment-start"
                type="datetime-local"
                disabled={mutation.isPending}
                aria-invalid={errors.newStartedAt ? true : undefined}
                {...register("newStartedAt")}
              />
            </FormField>
            <FormField
              label="New ended at"
              htmlFor="adjustment-end"
              error={errors.newEndedAt?.message}
              required
            >
              <Input
                id="adjustment-end"
                type="datetime-local"
                disabled={mutation.isPending}
                aria-invalid={errors.newEndedAt ? true : undefined}
                {...register("newEndedAt")}
              />
            </FormField>
            <FormField label="Reason" htmlFor="adjustment-reason" error={errors.reason?.message} required>
              <Textarea
                id="adjustment-reason"
                rows={3}
                placeholder="Explain why this time entry needs correction…"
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
            <Button type="submit" loading={mutation.isPending}>
              {direct ? "Apply Adjustment" : "Submit Request"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
