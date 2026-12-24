import type {
  FieldArrayWithId,
  FieldErrors,
  UseFormRegister,
} from "react-hook-form";
import { ClipboardList, Plus, Trash2 } from "lucide-react";
import { FormField } from "@/components/shared/form-field";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Select, Textarea } from "@/components/ui/input";
import type { DailyReportFormValues } from "@/features/reports/form-schema";
import type { AssignmentOption } from "@/features/reports/helpers";
import { errorMessage } from "@/lib/utils";

export function DailyReportAssignmentEntriesCard({
  fields,
  errors,
  register,
  watchedEntries,
  ownAssignmentOptions,
  assignmentsLoading,
  assignmentsError,
  assignmentsErrorValue,
  assignmentsTruncated,
  pending,
  onAppend,
  onRemove,
}: {
  fields: FieldArrayWithId<DailyReportFormValues, "entries", "id">[];
  errors: FieldErrors<DailyReportFormValues>;
  register: UseFormRegister<DailyReportFormValues>;
  watchedEntries: DailyReportFormValues["entries"] | undefined;
  ownAssignmentOptions: AssignmentOption[];
  assignmentsLoading: boolean;
  assignmentsError: boolean;
  assignmentsErrorValue: unknown;
  assignmentsTruncated: boolean;
  pending: boolean;
  onAppend: () => void;
  onRemove: (index: number) => void;
}) {
  return (
    <Card>
      <CardContent className="flex flex-col gap-4 p-5 sm:p-6">
        <div className="flex flex-col gap-1">
          <h2 className="flex items-center gap-2 font-headline text-headline-md text-foreground">
            <ClipboardList
              className="size-5 text-muted-foreground"
              aria-hidden="true"
            />
            Assignment Activity
          </h2>
          <p className="font-body text-body-sm text-muted-foreground">
            Optional entries connecting your daily work to your own assignments.
            Each assignment can appear once in a report.
          </p>
        </div>

        {assignmentsError ? (
          <Alert variant="danger" title="Unable to load your assignments">
            {errorMessage(
              assignmentsErrorValue,
              "Assignment options for daily report entries could not be loaded.",
            )}
          </Alert>
        ) : null}
        {assignmentsTruncated ? (
          <Alert variant="info">
            Assignment options are loaded from the first 100 tasks visible to
            you. Your existing entries are preserved even if an assignment is not
            listed.
          </Alert>
        ) : null}

        {fields.length === 0 ? (
          <p className="rounded-sm border border-dashed border-border px-4 py-4 font-body text-body-sm text-muted-foreground">
            No assignment activity entries added. You can save the report using
            accomplishments alone, or link work to specific assignments.
          </p>
        ) : (
          <div className="flex flex-col gap-4">
            {fields.map((field, index) => {
              const fieldErrors = errors.entries?.[index];
              const selectedId = watchedEntries?.[index]?.assignmentId ?? "";
              const selectedMissing =
                selectedId &&
                !ownAssignmentOptions.some(
                  (option) => option.assignmentId === selectedId,
                );
              return (
                <fieldset
                  key={field.id}
                  className="flex flex-col gap-3 rounded-md border border-border bg-surface-secondary/30 p-4"
                >
                  <legend className="px-1 font-label text-label-md text-foreground">
                    Assignment entry {index + 1}
                  </legend>
                  <FormField
                    label="Assignment"
                    htmlFor={`daily-report-entry-assignment-${index}`}
                    error={fieldErrors?.assignmentId?.message}
                    required
                  >
                    <Select
                      id={`daily-report-entry-assignment-${index}`}
                      disabled={pending}
                      aria-invalid={fieldErrors?.assignmentId ? true : undefined}
                      {...register(`entries.${index}.assignmentId`)}
                    >
                      <option value="">
                        {assignmentsLoading
                          ? "Loading assignments…"
                          : "Select one of your assignments"}
                      </option>
                      {ownAssignmentOptions.map((option) => (
                        <option
                          key={option.assignmentId}
                          value={option.assignmentId}
                        >
                          {option.taskTitle}
                          {option.responsibilityTitle
                            ? ` — ${option.responsibilityTitle}`
                            : " — General responsibility"}
                        </option>
                      ))}
                      {selectedMissing ? (
                        <option value={selectedId}>
                          Assignment {selectedId.slice(0, 8)} (not in current
                          task list)
                        </option>
                      ) : null}
                    </Select>
                  </FormField>
                  <FormField
                    label="Activity summary"
                    htmlFor={`daily-report-entry-summary-${index}`}
                    error={fieldErrors?.activitySummary?.message}
                    required
                  >
                    <Textarea
                      id={`daily-report-entry-summary-${index}`}
                      rows={3}
                      placeholder="What did you work on for this assignment today?"
                      disabled={pending}
                      aria-invalid={
                        fieldErrors?.activitySummary ? true : undefined
                      }
                      {...register(`entries.${index}.activitySummary`)}
                    />
                  </FormField>
                  <div className="flex justify-end">
                    <Button
                      type="button"
                      variant="danger-outline"
                      size="sm"
                      disabled={pending}
                      onClick={() => onRemove(index)}
                    >
                      <Trash2 aria-hidden="true" />
                      Remove entry
                    </Button>
                  </div>
                </fieldset>
              );
            })}
          </div>
        )}

        {errors.entries?.root?.message ? (
          <p className="font-body text-body-sm text-danger" role="alert">
            {errors.entries.root.message}
          </p>
        ) : null}

        <div>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={pending || fields.length >= 100}
            onClick={onAppend}
          >
            <Plus aria-hidden="true" />
            Add Assignment Entry
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
