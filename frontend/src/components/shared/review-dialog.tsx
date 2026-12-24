import { useEffect, type ReactNode } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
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
import { FormField } from "@/components/shared/form-field";
import type { ReviewDecision } from "@/lib/api/types";

const reviewSchema = z
  .object({
    decision: z.enum(["approved", "rejected", "changes_requested"]),
    feedback: z.string().trim().max(4000, "Feedback must be 4000 characters or fewer."),
  })
  .superRefine((values, context) => {
    if (values.decision !== "approved" && values.feedback.length === 0) {
      context.addIssue({
        code: "custom",
        path: ["feedback"],
        message: "Feedback is required when rejecting or requesting changes.",
      });
    }
  });

type ReviewValues = z.infer<typeof reviewSchema>;

export interface ReviewDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: ReactNode;
  loading?: boolean;
  approveLabel?: string;
  onSubmit: (decision: ReviewDecision, feedback: string | undefined) => void | Promise<void>;
}

export function ReviewDialog({
  open,
  onOpenChange,
  title,
  description,
  loading = false,
  approveLabel = "Approve",
  onSubmit,
}: ReviewDialogProps) {
  const {
    register,
    control,
    handleSubmit,
    reset,
    watch,
    formState: { errors },
  } = useForm<ReviewValues>({
    resolver: zodResolver(reviewSchema),
    defaultValues: { decision: "approved", feedback: "" },
  });

  useEffect(() => {
    if (open) reset({ decision: "approved", feedback: "" });
  }, [open, reset]);

  const decision = watch("decision");
  const submit = handleSubmit(async (values) => {
    await onSubmit(
      values.decision,
      values.feedback.trim().length > 0 ? values.feedback.trim() : undefined,
    );
  });

  const submitLabel =
    decision === "approved"
      ? approveLabel
      : decision === "rejected"
        ? "Reject"
        : "Request Changes";

  return (
    <Dialog open={open} onOpenChange={(next) => !loading && onOpenChange(next)}>
      <DialogContent>
        <form onSubmit={submit} noValidate>
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            {description ? <DialogDescription>{description}</DialogDescription> : null}
          </DialogHeader>
          <DialogBody className="flex flex-col gap-4">
            <FormField label="Decision" htmlFor="review-decision" error={errors.decision?.message} required>
              <Controller
                control={control}
                name="decision"
                render={({ field }) => (
                  <Select
                    id="review-decision"
                    value={field.value}
                    onChange={(event) => field.onChange(event.target.value)}
                    disabled={loading}
                  >
                    <option value="approved">Approve</option>
                    <option value="changes_requested">Request Changes</option>
                    <option value="rejected">Reject</option>
                  </Select>
                )}
              />
            </FormField>
            <FormField
              label="Feedback"
              htmlFor="review-feedback"
              error={errors.feedback?.message}
              hint={
                decision === "approved"
                  ? "Optional comments for the submitter."
                  : "Required when rejecting or requesting changes."
              }
              required={decision !== "approved"}
            >
              <Textarea
                id="review-feedback"
                rows={4}
                placeholder={
                  decision === "approved"
                    ? "Optional recognition or notes…"
                    : "Explain what needs to be corrected or why this is rejected…"
                }
                disabled={loading}
                aria-invalid={errors.feedback ? true : undefined}
                {...register("feedback")}
              />
            </FormField>
          </DialogBody>
          <DialogFooter>
            <Button
              type="button"
              variant="secondary"
              disabled={loading}
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant={
                decision === "rejected"
                  ? "danger"
                  : decision === "changes_requested"
                    ? "secondary"
                    : "success"
              }
              loading={loading}
            >
              {submitLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
