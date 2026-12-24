import { useEffect, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { AttachmentUploader } from "@/features/attachments/components";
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
import { Textarea } from "@/components/ui/input";
import { useSubmitTaskReportMutation } from "@/features/tasks/queries";
import type { AttachmentMetadata, TaskAssignment } from "@/lib/api/types";
import { errorMessage, fullName } from "@/lib/utils";

const reportSchema = z.object({
  workPerformed: z
    .string()
    .trim()
    .min(1, "Describe the work performed.")
    .max(10000, "Work performed must be 10000 characters or fewer."),
  challenges: z.string().trim().max(5000, "Challenges must be 5000 characters or fewer."),
  accomplishments: z.string().trim().max(5000, "Accomplishments must be 5000 characters or fewer."),
  remarks: z.string().trim().max(5000, "Remarks must be 5000 characters or fewer."),
});

type ReportValues = z.infer<typeof reportSchema>;

export function SubmitTaskReportDialog({
  open,
  onOpenChange,
  assignment,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  assignment: TaskAssignment;
}) {
  const [attachments, setAttachments] = useState<AttachmentMetadata[]>([]);
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<ReportValues>({
    resolver: zodResolver(reportSchema),
    defaultValues: { workPerformed: "", challenges: "", accomplishments: "", remarks: "" },
  });

  useEffect(() => {
    if (open) {
      reset({ workPerformed: "", challenges: "", accomplishments: "", remarks: "" });
      setAttachments([]);
    }
  }, [open, reset]);

  const mutation = useSubmitTaskReportMutation({
    onSuccess: () => onOpenChange(false),
  });

  return (
    <Dialog open={open} onOpenChange={(next) => !mutation.isPending && onOpenChange(next)}>
      <DialogContent className="max-w-2xl">
        <form
          onSubmit={handleSubmit((values) =>
            mutation.mutate({
              assignmentId: assignment.id,
              values,
              attachmentIds: attachments.map((item) => item.id),
            }),
          )}
          noValidate
        >
          <DialogHeader>
            <DialogTitle>Submit Task Report</DialogTitle>
            <DialogDescription>
              Report your work for {fullName(assignment.employee)}. Submitting closes any running
              timer and creates an immutable report version for supervisor review.
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="flex flex-col gap-4">
            <FormError message={mutation.error ? errorMessage(mutation.error) : null} />
            <FormField
              label="Work performed"
              htmlFor="task-report-work"
              error={errors.workPerformed?.message}
              required
            >
              <Textarea
                id="task-report-work"
                rows={5}
                placeholder="Describe the work you completed, decisions made and results produced…"
                disabled={mutation.isPending}
                aria-invalid={errors.workPerformed ? true : undefined}
                {...register("workPerformed")}
              />
            </FormField>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FormField label="Challenges" htmlFor="task-report-challenges" error={errors.challenges?.message}>
                <Textarea
                  id="task-report-challenges"
                  rows={3}
                  placeholder="Optional blockers or difficulties…"
                  disabled={mutation.isPending}
                  {...register("challenges")}
                />
              </FormField>
              <FormField
                label="Accomplishments"
                htmlFor="task-report-accomplishments"
                error={errors.accomplishments?.message}
              >
                <Textarea
                  id="task-report-accomplishments"
                  rows={3}
                  placeholder="Optional outcomes and wins…"
                  disabled={mutation.isPending}
                  {...register("accomplishments")}
                />
              </FormField>
            </div>
            <FormField label="Remarks" htmlFor="task-report-remarks" error={errors.remarks?.message}>
              <Textarea
                id="task-report-remarks"
                rows={2}
                placeholder="Optional notes for the reviewer…"
                disabled={mutation.isPending}
                {...register("remarks")}
              />
            </FormField>
            <AttachmentUploader
              value={attachments}
              onChange={setAttachments}
              disabled={mutation.isPending}
              label="Supporting evidence"
              hint="Upload documents or images that support this report."
            />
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
              Submit Report
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
