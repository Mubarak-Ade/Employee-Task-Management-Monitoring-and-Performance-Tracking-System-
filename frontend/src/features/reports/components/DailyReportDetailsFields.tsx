import type { FieldErrors, UseFormRegister } from "react-hook-form";
import { FormField } from "@/components/shared/form-field";
import { Card, CardContent } from "@/components/ui/card";
import { Input, Textarea } from "@/components/ui/input";
import type { DailyReportFormValues } from "@/features/reports/form-schema";

export function DailyReportDetailsFields({
  mode,
  today,
  pending,
  register,
  errors,
}: {
  mode: "create" | "edit";
  today: string;
  pending: boolean;
  register: UseFormRegister<DailyReportFormValues>;
  errors: FieldErrors<DailyReportFormValues>;
}) {
  return (
    <Card>
      <CardContent className="flex flex-col gap-4 p-5 sm:p-6">
        <div className="flex flex-col gap-1">
          <h2 className="font-headline text-headline-md text-foreground">
            Report Details
          </h2>
          <p className="font-body text-body-sm text-muted-foreground">
            One daily report exists per employee and calendar day. Report dates
            use your browser's local calendar.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <FormField
            label="Report date"
            htmlFor="daily-report-date"
            error={errors.reportDate?.message}
            hint={
              mode === "edit"
                ? "The report date cannot be changed after creation."
                : "Defaults to today's local date."
            }
            required
          >
            <Input
              id="daily-report-date"
              type="date"
              max={today}
              disabled={mode === "edit" || pending}
              aria-invalid={errors.reportDate ? true : undefined}
              {...register("reportDate")}
            />
          </FormField>
        </div>

        <FormField
          label="Accomplishments"
          htmlFor="daily-report-accomplishments"
          error={errors.accomplishments?.message}
          hint="Required before submitting. Describe the outcomes and work completed today."
          required
        >
          <Textarea
            id="daily-report-accomplishments"
            rows={6}
            placeholder="Summarize what you accomplished today…"
            disabled={pending}
            aria-invalid={errors.accomplishments ? true : undefined}
            {...register("accomplishments")}
          />
        </FormField>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormField
            label="Challenges"
            htmlFor="daily-report-challenges"
            error={errors.challenges?.message}
            hint="Optional blockers or difficulties encountered."
          >
            <Textarea
              id="daily-report-challenges"
              rows={4}
              placeholder="Describe any challenges…"
              disabled={pending}
              {...register("challenges")}
            />
          </FormField>
          <FormField
            label="Outstanding activities"
            htmlFor="daily-report-outstanding"
            error={errors.outstandingActivities?.message}
            hint="Optional work still in progress or carried forward."
          >
            <Textarea
              id="daily-report-outstanding"
              rows={4}
              placeholder="Describe unfinished or upcoming work…"
              disabled={pending}
              {...register("outstandingActivities")}
            />
          </FormField>
        </div>

        <FormField
          label="Remarks"
          htmlFor="daily-report-remarks"
          error={errors.remarks?.message}
          hint="Optional additional notes for your supervisor."
        >
          <Textarea
            id="daily-report-remarks"
            rows={3}
            placeholder="Additional notes…"
            disabled={pending}
            {...register("remarks")}
          />
        </FormField>
      </CardContent>
    </Card>
  );
}
