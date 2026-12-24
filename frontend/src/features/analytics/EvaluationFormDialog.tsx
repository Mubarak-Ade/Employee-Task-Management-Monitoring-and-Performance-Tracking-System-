import { useEffect, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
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
import type { PerformanceEvaluation } from "@/lib/api/types";
import { errorMessage } from "@/lib/utils";
import {
  EVALUATION_RATING_FIELDS,
  RATING_OPTIONS,
  isValidIsoDate,
} from "./helpers";

const evaluationSchema = z
  .object({
    periodStart: z.string().trim().min(1, "Period start is required."),
    periodEnd: z.string().trim().min(1, "Period end is required."),
    workQuality: z
      .number()
      .int("Select a work quality rating.")
      .min(1, "Select a work quality rating.")
      .max(5, "Ratings must be between 1 and 5."),
    reliability: z
      .number()
      .int("Select a reliability rating.")
      .min(1, "Select a reliability rating.")
      .max(5, "Ratings must be between 1 and 5."),
    communication: z
      .number()
      .int("Select a communication rating.")
      .min(1, "Select a communication rating.")
      .max(5, "Ratings must be between 1 and 5."),
    initiative: z
      .number()
      .int("Select an initiative rating.")
      .min(1, "Select an initiative rating.")
      .max(5, "Ratings must be between 1 and 5."),
    comments: z
      .string()
      .trim()
      .max(4000, "Comments must be 4000 characters or fewer."),
  })
  .superRefine((values, context) => {
    const startValid = isValidIsoDate(values.periodStart);
    const endValid = isValidIsoDate(values.periodEnd);

    if (values.periodStart && !startValid) {
      context.addIssue({
        code: "custom",
        path: ["periodStart"],
        message: "Enter a valid start date in YYYY-MM-DD format.",
      });
    }
    if (values.periodEnd && !endValid) {
      context.addIssue({
        code: "custom",
        path: ["periodEnd"],
        message: "Enter a valid end date in YYYY-MM-DD format.",
      });
    }
    if (startValid && endValid && values.periodStart > values.periodEnd) {
      context.addIssue({
        code: "custom",
        path: ["periodEnd"],
        message: "Period end must be on or after period start.",
      });
    }
  });

type EvaluationFormValues = z.infer<typeof evaluationSchema>;

export interface EvaluationFormSubmission {
  periodStart: string;
  periodEnd: string;
  workQuality: number;
  reliability: number;
  communication: number;
  initiative: number;
  comments: string | null;
}

interface EvaluationFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  employeeName: string;
  evaluation?: PerformanceEvaluation | null;
  defaultPeriodStart?: string;
  defaultPeriodEnd?: string;
  onSubmit: (values: EvaluationFormSubmission) => Promise<void> | void;
}

export function EvaluationFormDialog({
  open,
  onOpenChange,
  employeeName,
  evaluation = null,
  defaultPeriodStart = "",
  defaultPeriodEnd = "",
  onSubmit,
}: EvaluationFormDialogProps) {
  const isEdit = Boolean(evaluation);
  const [submitting, setSubmitting] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    control,
    handleSubmit,
    reset,
    watch,
    formState: { errors },
  } = useForm<EvaluationFormValues>({
    resolver: zodResolver(evaluationSchema),
    defaultValues: {
      periodStart: defaultPeriodStart,
      periodEnd: defaultPeriodEnd,
      workQuality: 0,
      reliability: 0,
      communication: 0,
      initiative: 0,
      comments: "",
    },
  });

  useEffect(() => {
    if (!open) return;
    setServerError(null);
    reset({
      periodStart: evaluation?.periodStart ?? defaultPeriodStart,
      periodEnd: evaluation?.periodEnd ?? defaultPeriodEnd,
      workQuality: evaluation?.workQuality ?? 0,
      reliability: evaluation?.reliability ?? 0,
      communication: evaluation?.communication ?? 0,
      initiative: evaluation?.initiative ?? 0,
      comments: evaluation?.comments ?? "",
    });
  }, [open, evaluation?.id, defaultPeriodStart, defaultPeriodEnd, reset]);

  const commentsValue = watch("comments") ?? "";

  const submit = handleSubmit(async (values) => {
    setServerError(null);
    setSubmitting(true);
    try {
      const comments = values.comments.trim();
      await onSubmit({
        periodStart: values.periodStart.trim(),
        periodEnd: values.periodEnd.trim(),
        workQuality: values.workQuality,
        reliability: values.reliability,
        communication: values.communication,
        initiative: values.initiative,
        comments: comments.length > 0 ? comments : null,
      });
      onOpenChange(false);
    } catch (error) {
      setServerError(
        errorMessage(error, "Unable to save this evaluation. Please try again."),
      );
    } finally {
      setSubmitting(false);
    }
  });

  return (
    <Dialog open={open} onOpenChange={(next) => !submitting && onOpenChange(next)}>
      <DialogContent className="max-w-2xl">
        <form onSubmit={submit} noValidate>
          <DialogHeader>
            <DialogTitle>
              {isEdit ? "Edit Evaluation" : "New Evaluation"}
            </DialogTitle>
            <DialogDescription>
              Record independent qualitative ratings for {employeeName}. Ratings
              do not change objective performance metrics.
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="flex flex-col gap-4">
            {serverError ? (
              <Alert variant="danger" title="Unable to save evaluation">
                {serverError}
              </Alert>
            ) : null}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FormField
                label="Period start"
                htmlFor="evaluation-period-start"
                error={errors.periodStart?.message}
                required
              >
                <Input
                  id="evaluation-period-start"
                  type="date"
                  disabled={submitting}
                  aria-invalid={errors.periodStart ? true : undefined}
                  {...register("periodStart")}
                />
              </FormField>
              <FormField
                label="Period end"
                htmlFor="evaluation-period-end"
                error={errors.periodEnd?.message}
                required
              >
                <Input
                  id="evaluation-period-end"
                  type="date"
                  disabled={submitting}
                  aria-invalid={errors.periodEnd ? true : undefined}
                  {...register("periodEnd")}
                />
              </FormField>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {EVALUATION_RATING_FIELDS.map((field) => (
                <FormField
                  key={field.name}
                  label={field.label}
                  htmlFor={`evaluation-${field.name}`}
                  error={errors[field.name]?.message}
                  required
                >
                  <Controller
                    control={control}
                    name={field.name}
                    render={({ field: controllerField }) => (
                      <Select
                        id={`evaluation-${field.name}`}
                        name={controllerField.name}
                        value={String(controllerField.value)}
                        onChange={(event) =>
                          controllerField.onChange(Number(event.target.value))
                        }
                        onBlur={controllerField.onBlur}
                        disabled={submitting}
                        aria-invalid={
                          errors[field.name] ? true : undefined
                        }
                      >
                        <option value="0">Select rating</option>
                        {RATING_OPTIONS.map((option) => (
                          <option key={option.value} value={option.value}>
                            {option.value} — {option.label}
                          </option>
                        ))}
                      </Select>
                    )}
                  />
                </FormField>
              ))}
            </div>

            <FormField
              label="Comments"
              htmlFor="evaluation-comments"
              error={errors.comments?.message}
              hint={`${commentsValue.length} / 4000 characters. Optional.`}
            >
              <Textarea
                id="evaluation-comments"
                rows={4}
                placeholder="Optional recognition, development notes or context…"
                disabled={submitting}
                aria-invalid={errors.comments ? true : undefined}
                {...register("comments")}
              />
            </FormField>
          </DialogBody>
          <DialogFooter>
            <Button
              type="button"
              variant="secondary"
              disabled={submitting}
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="submit" loading={submitting}>
              {isEdit ? "Save Changes" : "Create Evaluation"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
