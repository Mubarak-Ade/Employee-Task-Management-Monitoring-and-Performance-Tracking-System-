import { useEffect, useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { zodResolver } from "@hookform/resolvers/zod";
import { useFieldArray, useForm } from "react-hook-form";
import { z } from "zod";
import { Plus, Save, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { AttachmentUploader } from "@/features/attachments/components";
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
import { Input, Select, Textarea } from "@/components/ui/input";
import {
  addTaskAssignments,
  createManualTimeEntry,
  createTimeAdjustment,
  reassignAssignment,
  submitTaskReport,
  updateAssignment,
  updateAssignmentProgress,
  updateTask,
  type AddAssignmentsBody,
  type CreateTaskBody,
  type ReassignAssignmentBody,
  type SubmitTaskReportBody,
  type UpdateAssignmentBody,
  type UpdateTaskBody,
} from "@/features/tasks/api";
import {
  isActiveAssignment,
  useAssignableEmployees,
} from "@/features/tasks/helpers";
import { queryKeys } from "@/lib/api/keys";
import type {
  AttachmentMetadata,
  TaskAssignment,
  TaskPriority,
  TaskRecord,
  TimeEntry,
} from "@/lib/api/types";
import { cn, errorMessage, formatDateTime, fromDateTimeLocalValue, fullName, toDateTimeLocalValue } from "@/lib/utils";

function useRefreshTasks() {
  const queryClient = useQueryClient();
  return () => {
    void queryClient.invalidateQueries({ queryKey: queryKeys.tasks.all });
  };
}

/* ------------------------------------------------------------------ */
/* Progress                                                            */
/* ------------------------------------------------------------------ */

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
  const refresh = useRefreshTasks();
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

  const mutation = useMutation({
    mutationFn: (values: ProgressValues) =>
      updateAssignmentProgress(assignment.id, {
        progressPercent: Number(values.progressPercent),
        ...(values.note.trim() ? { note: values.note.trim() } : {}),
      }),
    onSuccess: (updated) => {
      refresh();
      toast.success(`Progress updated to ${updated.progressPercent}%`);
      onOpenChange(false);
    },
  });

  return (
    <Dialog open={open} onOpenChange={(next) => !mutation.isPending && onOpenChange(next)}>
      <DialogContent>
        <form onSubmit={handleSubmit((values) => mutation.mutate(values))} noValidate>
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

/* ------------------------------------------------------------------ */
/* Task report submission                                              */
/* ------------------------------------------------------------------ */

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
  const refresh = useRefreshTasks();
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

  const mutation = useMutation({
    mutationFn: (values: ReportValues) => {
      const body: SubmitTaskReportBody = {
        workPerformed: values.workPerformed.trim(),
        challenges: values.challenges.trim() || null,
        accomplishments: values.accomplishments.trim() || null,
        remarks: values.remarks.trim() || null,
        ...(attachments.length > 0 ? { attachmentIds: attachments.map((item) => item.id) } : {}),
      };
      return submitTaskReport(assignment.id, body);
    },
    onSuccess: () => {
      refresh();
      toast.success("Task report submitted for review");
      onOpenChange(false);
    },
  });

  return (
    <Dialog open={open} onOpenChange={(next) => !mutation.isPending && onOpenChange(next)}>
      <DialogContent className="max-w-2xl">
        <form onSubmit={handleSubmit((values) => mutation.mutate(values))} noValidate>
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

/* ------------------------------------------------------------------ */
/* Manual time entry                                                   */
/* ------------------------------------------------------------------ */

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
  const refresh = useRefreshTasks();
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

  const mutation = useMutation({
    mutationFn: (values: ManualTimeValues) =>
      createManualTimeEntry(assignment.id, {
        startedAt: fromDateTimeLocalValue(values.startedAt),
        endedAt: fromDateTimeLocalValue(values.endedAt),
      }),
    onSuccess: () => {
      refresh();
      toast.success("Manual time entry logged");
      onOpenChange(false);
    },
  });

  return (
    <Dialog open={open} onOpenChange={(next) => !mutation.isPending && onOpenChange(next)}>
      <DialogContent>
        <form onSubmit={handleSubmit((values) => mutation.mutate(values))} noValidate>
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

/* ------------------------------------------------------------------ */
/* Time adjustment                                                     */
/* ------------------------------------------------------------------ */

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
  const refresh = useRefreshTasks();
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

  const mutation = useMutation({
    mutationFn: (values: AdjustmentValues) =>
      createTimeAdjustment(entry.id, {
        newStartedAt: fromDateTimeLocalValue(values.newStartedAt),
        newEndedAt: fromDateTimeLocalValue(values.newEndedAt),
        reason: values.reason.trim(),
      }),
    onSuccess: () => {
      refresh();
      toast.success(
        direct
          ? "Time entry adjusted and approved"
          : "Time adjustment requested for supervisor review",
      );
      onOpenChange(false);
    },
  });

  return (
    <Dialog open={open} onOpenChange={(next) => !mutation.isPending && onOpenChange(next)}>
      <DialogContent>
        <form onSubmit={handleSubmit((values) => mutation.mutate(values))} noValidate>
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

/* ------------------------------------------------------------------ */
/* Reassignment                                                        */
/* ------------------------------------------------------------------ */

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
  const refresh = useRefreshTasks();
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

  const mutation = useMutation({
    mutationFn: (values: ReassignValues) => {
      const body: ReassignAssignmentBody = {
        employeeId: values.employeeId,
        reason: values.reason.trim(),
      };
      return reassignAssignment(assignment.id, body);
    },
    onSuccess: () => {
      refresh();
      toast.success("Assignment reassigned");
      onOpenChange(false);
    },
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
        <form onSubmit={handleSubmit((values) => mutation.mutate(values))} noValidate>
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

/* ------------------------------------------------------------------ */
/* Add assignments                                                     */
/* ------------------------------------------------------------------ */

const addAssignmentRowSchema = z.object({
  employeeId: z.uuid("Select a valid employee."),
  responsibilityTitle: z.string().trim().max(200, "Responsibility title must be 200 characters or fewer."),
  responsibilityDescription: z
    .string()
    .trim()
    .max(2000, "Responsibility description must be 2000 characters or fewer."),
  assignmentType: z.union([z.literal(""), z.enum(["shared", "individual"])]),
});

const addAssignmentsSchema = z
  .object({
    assignments: z.array(addAssignmentRowSchema).min(1, "Add at least one employee.").max(100),
  })
  .superRefine((values, context) => {
    const seen = new Set<string>();
    values.assignments.forEach((assignment, index) => {
      if (seen.has(assignment.employeeId)) {
        context.addIssue({
          code: "custom",
          path: ["assignments", index, "employeeId"],
          message: "This employee is already included in this request.",
        });
      }
      seen.add(assignment.employeeId);
    });
  });

type AddAssignmentsValues = z.infer<typeof addAssignmentsSchema>;

export function AddAssignmentsDialog({
  open,
  onOpenChange,
  task,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  task: TaskRecord;
}) {
  const refresh = useRefreshTasks();
  const employeesQuery = useAssignableEmployees(open);
  const {
    register,
    control,
    handleSubmit,
    reset,
    watch,
    formState: { errors },
  } = useForm<AddAssignmentsValues>({
    resolver: zodResolver(addAssignmentsSchema),
    defaultValues: {
      assignments: [
        {
          employeeId: "",
          responsibilityTitle: "",
          responsibilityDescription: "",
          assignmentType: "",
        },
      ],
    },
  });
  const { fields, append, remove } = useFieldArray({ control, name: "assignments" });
  const rows = watch("assignments");

  useEffect(() => {
    if (open) {
      reset({
        assignments: [
          {
            employeeId: "",
            responsibilityTitle: "",
            responsibilityDescription: "",
            assignmentType: "",
          },
        ],
      });
    }
  }, [open, reset]);

  const mutation = useMutation({
    mutationFn: (values: AddAssignmentsValues) => {
      const body: AddAssignmentsBody = {
        assignments: values.assignments.map((assignment) => ({
          employeeId: assignment.employeeId,
          ...(assignment.responsibilityTitle.trim()
            ? { responsibilityTitle: assignment.responsibilityTitle.trim() }
            : {}),
          ...(assignment.responsibilityDescription.trim()
            ? { responsibilityDescription: assignment.responsibilityDescription.trim() }
            : {}),
          ...(task.responsibilityMode === "mixed" && assignment.assignmentType
            ? { assignmentType: assignment.assignmentType as "shared" | "individual" }
            : {}),
        })),
      };
      return addTaskAssignments(task.id, body);
    },
    onSuccess: (created) => {
      refresh();
      toast.success(
        created.length === 1 ? "Assignment added" : `${created.length} assignments added`,
      );
      onOpenChange(false);
    },
  });

  const activeEmployeeIds = new Set(
    task.assignments.filter(isActiveAssignment).map((assignment) => assignment.employeeId),
  );
  const employeeOptions = (employeesQuery.data?.items ?? []).filter(
    (employee) => !activeEmployeeIds.has(employee.id),
  );

  return (
    <Dialog open={open} onOpenChange={(next) => !mutation.isPending && onOpenChange(next)}>
      <DialogContent className="max-w-2xl">
        <form onSubmit={handleSubmit((values) => mutation.mutate(values))} noValidate>
          <DialogHeader>
            <DialogTitle>Add Assignments</DialogTitle>
            <DialogDescription>
              Add one or more active staff members to this task. Existing active assignees are excluded.
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="flex flex-col gap-4">
            <FormError message={mutation.error ? errorMessage(mutation.error) : null} />
            {employeeOptions.length === 0 && !employeesQuery.isLoading ? (
              <Alert variant="warning">
                No additional active staff are available in your directory scope.
              </Alert>
            ) : null}
            {fields.map((field, index) => {
              const fieldErrors = errors.assignments?.[index];
              const selectedEmployeeId = rows?.[index]?.employeeId;
              return (
                <fieldset
                  key={field.id}
                  className="flex flex-col gap-3 rounded-md border border-border bg-surface-secondary/30 p-4"
                >
                  <legend className="px-1 font-label text-label-md text-foreground">
                    Assignment {index + 1}
                  </legend>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <FormField
                      label="Employee"
                      htmlFor={`add-assignment-employee-${index}`}
                      error={fieldErrors?.employeeId?.message}
                      required
                    >
                      <Select
                        id={`add-assignment-employee-${index}`}
                        disabled={mutation.isPending || employeesQuery.isLoading}
                        aria-invalid={fieldErrors?.employeeId ? true : undefined}
                        {...register(`assignments.${index}.employeeId`)}
                      >
                        <option value="">Select an active staff member</option>
                        {employeeOptions.map((employee) => (
                          <option key={employee.id} value={employee.id}>
                            {fullName(employee)} · {employee.email}
                          </option>
                        ))}
                        {selectedEmployeeId &&
                        !employeeOptions.some((employee) => employee.id === selectedEmployeeId) ? (
                          <option value={selectedEmployeeId}>Currently selected employee</option>
                        ) : null}
                      </Select>
                    </FormField>
                    {task.responsibilityMode === "mixed" ? (
                      <FormField
                        label="Assignment type"
                        htmlFor={`add-assignment-type-${index}`}
                        error={fieldErrors?.assignmentType?.message}
                        required
                      >
                        <Select
                          id={`add-assignment-type-${index}`}
                          disabled={mutation.isPending}
                          {...register(`assignments.${index}.assignmentType`)}
                        >
                          <option value="">Select type</option>
                          <option value="shared">Shared</option>
                          <option value="individual">Individual</option>
                        </Select>
                      </FormField>
                    ) : (
                      <div className="flex flex-col justify-end gap-1.5 pb-2">
                        <span className="font-label text-label-sm text-muted-foreground">Assignment type</span>
                        <span className="inline-flex w-fit items-center rounded-sm bg-primary-tint px-2 py-1 font-label text-label-sm text-primary">
                          {task.responsibilityMode === "shared" ? "Shared" : "Individual"}
                        </span>
                      </div>
                    )}
                    <FormField
                      label="Responsibility title"
                      htmlFor={`add-assignment-title-${index}`}
                      error={fieldErrors?.responsibilityTitle?.message}
                    >
                      <Input
                        id={`add-assignment-title-${index}`}
                        placeholder="Optional short label"
                        disabled={mutation.isPending}
                        {...register(`assignments.${index}.responsibilityTitle`)}
                      />
                    </FormField>
                    <FormField
                      label="Responsibility description"
                      htmlFor={`add-assignment-description-${index}`}
                      error={fieldErrors?.responsibilityDescription?.message}
                    >
                      <Textarea
                        id={`add-assignment-description-${index}`}
                        rows={3}
                        placeholder="Optional description of the employee's responsibility"
                        disabled={mutation.isPending}
                        {...register(`assignments.${index}.responsibilityDescription`)}
                      />
                    </FormField>
                  </div>
                  {fields.length > 1 ? (
                    <div className="flex justify-end">
                      <Button
                        type="button"
                        variant="danger-outline"
                        size="sm"
                        disabled={mutation.isPending}
                        onClick={() => remove(index)}
                      >
                        <Trash2 aria-hidden="true" />
                        Remove
                      </Button>
                    </div>
                  ) : null}
                </fieldset>
              );
            })}
            <div>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={mutation.isPending || fields.length >= 100}
                onClick={() =>
                  append({
                    employeeId: "",
                    responsibilityTitle: "",
                    responsibilityDescription: "",
                    assignmentType: "",
                  })
                }
              >
                <Plus aria-hidden="true" />
                Add Another
              </Button>
            </div>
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
              <Save aria-hidden="true" />
              Add Assignments
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/* ------------------------------------------------------------------ */
/* Edit task                                                           */
/* ------------------------------------------------------------------ */

function buildEditTaskSchema(task: TaskRecord) {
  const initialDeadline = toDateTimeLocalValue(task.currentDeadline);
  return z
    .object({
      title: z.string().trim().min(1, "Task title is required.").max(200, "Task title must be 200 characters or fewer."),
      description: z
        .string()
        .trim()
        .min(1, "Task description is required.")
        .max(5000, "Task description must be 5000 characters or fewer."),
      priority: z.enum(["low", "medium", "high", "critical"]),
      deadline: z.string().min(1, "Deadline is required."),
      reason: z.string().trim().max(2000, "Reason must be 2000 characters or fewer."),
      clientReference: z.string().trim().max(100, "Client reference must be 100 characters or fewer."),
      shipmentReference: z.string().trim().max(100, "Shipment reference must be 100 characters or fewer."),
      containerNumber: z.string().trim().max(50, "Container number must be 50 characters or fewer."),
      warehouseReference: z.string().trim().max(100, "Warehouse reference must be 100 characters or fewer."),
    })
    .superRefine((values, context) => {
      if (values.deadline === initialDeadline) return;
      const date = new Date(values.deadline);
      if (Number.isNaN(date.getTime()) || date.getTime() <= Date.now()) {
        context.addIssue({
          code: "custom",
          path: ["deadline"],
          message: "New deadline must be a valid future date and time.",
        });
      }
      if (!values.reason) {
        context.addIssue({
          code: "custom",
          path: ["reason"],
          message: "A reason is required when extending the deadline.",
        });
      }
    });
}

type EditTaskValues = z.infer<ReturnType<typeof buildEditTaskSchema>>;

export function EditTaskDialog({
  open,
  onOpenChange,
  task,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  task: TaskRecord;
}) {
  const queryClient = useQueryClient();
  const schema = useMemo(() => buildEditTaskSchema(task), [task]);
  const initialDeadline = toDateTimeLocalValue(task.currentDeadline);
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<EditTaskValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      title: task.title,
      description: task.description,
      priority: task.priority,
      deadline: initialDeadline,
      reason: "",
      clientReference: task.clientReference ?? "",
      shipmentReference: task.shipmentReference ?? "",
      containerNumber: task.containerNumber ?? "",
      warehouseReference: task.warehouseReference ?? "",
    },
  });

  useEffect(() => {
    if (open) {
      reset({
        title: task.title,
        description: task.description,
        priority: task.priority,
        deadline: toDateTimeLocalValue(task.currentDeadline),
        reason: "",
        clientReference: task.clientReference ?? "",
        shipmentReference: task.shipmentReference ?? "",
        containerNumber: task.containerNumber ?? "",
        warehouseReference: task.warehouseReference ?? "",
      });
    }
  }, [open, task, reset]);

  const mutation = useMutation({
    mutationFn: (values: EditTaskValues) => {
      const patch: UpdateTaskBody = {};
      if (values.title.trim() !== task.title) patch.title = values.title.trim();
      if (values.description.trim() !== task.description) patch.description = values.description.trim();
      if (values.priority !== task.priority) patch.priority = values.priority as TaskPriority;
      if (values.deadline !== initialDeadline) {
        patch.deadline = fromDateTimeLocalValue(values.deadline);
        patch.reason = values.reason.trim();
      }
      const clientReference = values.clientReference.trim() || null;
      if (clientReference !== task.clientReference) patch.clientReference = clientReference;
      const shipmentReference = values.shipmentReference.trim() || null;
      if (shipmentReference !== task.shipmentReference) patch.shipmentReference = shipmentReference;
      const containerNumber = values.containerNumber.trim() || null;
      if (containerNumber !== task.containerNumber) patch.containerNumber = containerNumber;
      const warehouseReference = values.warehouseReference.trim() || null;
      if (warehouseReference !== task.warehouseReference) patch.warehouseReference = warehouseReference;
      if (Object.keys(patch).length === 0) {
        throw new Error("No changes to save.");
      }
      return updateTask(task.id, patch);
    },
    onSuccess: (updated) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.tasks.all });
      queryClient.setQueryData(queryKeys.tasks.detail(updated.id), updated);
      toast.success("Task updated");
      onOpenChange(false);
    },
  });

  const deadlineChanged = (deadlineValue: string) => deadlineValue !== initialDeadline;

  return (
    <Dialog open={open} onOpenChange={(next) => !mutation.isPending && onOpenChange(next)}>
      <DialogContent className="max-w-2xl">
        <form onSubmit={handleSubmit((values) => mutation.mutate(values))} noValidate>
          <DialogHeader>
            <DialogTitle>Edit Task</DialogTitle>
            <DialogDescription>
              Update task details. Changing the deadline requires a reason and extends the deadline
              for every assignee.
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="flex flex-col gap-4">
            <FormError message={mutation.error ? errorMessage(mutation.error) : null} />
            <FormField label="Task title" htmlFor="edit-task-title" error={errors.title?.message} required>
              <Input
                id="edit-task-title"
                disabled={mutation.isPending}
                aria-invalid={errors.title ? true : undefined}
                {...register("title")}
              />
            </FormField>
            <FormField
              label="Description"
              htmlFor="edit-task-description"
              error={errors.description?.message}
              required
            >
              <Textarea
                id="edit-task-description"
                rows={4}
                disabled={mutation.isPending}
                aria-invalid={errors.description ? true : undefined}
                {...register("description")}
              />
            </FormField>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FormField label="Priority" htmlFor="edit-task-priority" error={errors.priority?.message} required>
                <Select id="edit-task-priority" disabled={mutation.isPending} {...register("priority")}>
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                  <option value="critical">Critical</option>
                </Select>
              </FormField>
              <FormField
                label="Deadline"
                htmlFor="edit-task-deadline"
                error={errors.deadline?.message}
                hint="A reason is required only when the deadline changes."
                required
              >
                <Input
                  id="edit-task-deadline"
                  type="datetime-local"
                  min={toDateTimeLocalValue(new Date(Date.now() + 5 * 60_000))}
                  disabled={mutation.isPending}
                  aria-invalid={errors.deadline ? true : undefined}
                  {...register("deadline")}
                />
              </FormField>
            </div>
            <FormField
              label="Deadline change reason"
              htmlFor="edit-task-reason"
              error={errors.reason?.message}
              hint="Required when the deadline changes; recorded in task history."
            >
              <Textarea
                id="edit-task-reason"
                rows={2}
                placeholder="Why is the deadline changing?"
                disabled={mutation.isPending}
                {...register("reason")}
              />
            </FormField>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FormField label="Client reference" htmlFor="edit-task-client" error={errors.clientReference?.message}>
                <Input id="edit-task-client" disabled={mutation.isPending} {...register("clientReference")} />
              </FormField>
              <FormField
                label="Shipment reference"
                htmlFor="edit-task-shipment"
                error={errors.shipmentReference?.message}
              >
                <Input id="edit-task-shipment" disabled={mutation.isPending} {...register("shipmentReference")} />
              </FormField>
              <FormField label="Container number" htmlFor="edit-task-container" error={errors.containerNumber?.message}>
                <Input id="edit-task-container" disabled={mutation.isPending} {...register("containerNumber")} />
              </FormField>
              <FormField
                label="Warehouse reference"
                htmlFor="edit-task-warehouse"
                error={errors.warehouseReference?.message}
              >
                <Input id="edit-task-warehouse" disabled={mutation.isPending} {...register("warehouseReference")} />
              </FormField>
            </div>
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

/* ------------------------------------------------------------------ */
/* Edit assignment                                                     */
/* ------------------------------------------------------------------ */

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
  const refresh = useRefreshTasks();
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

  const mutation = useMutation({
    mutationFn: (values: EditAssignmentValues) => {
      const nextTitle = values.responsibilityTitle.trim() || null;
      const nextDescription = values.responsibilityDescription.trim() || null;
      const body: UpdateAssignmentBody = {};
      if (nextTitle !== assignment.responsibilityTitle) {
        body.responsibilityTitle = nextTitle;
      }
      if (nextDescription !== assignment.responsibilityDescription) {
        body.responsibilityDescription = nextDescription;
      }
      if (
        task.responsibilityMode === "mixed" &&
        values.assignmentType &&
        values.assignmentType !== assignment.assignmentType
      ) {
        body.assignmentType = values.assignmentType;
      }
      if (Object.keys(body).length === 0) {
        throw new Error("No changes to save.");
      }
      if (values.reason.trim()) body.reason = values.reason.trim();
      return updateAssignment(assignment.id, body);
    },
    onSuccess: () => {
      refresh();
      toast.success("Assignment updated");
      onOpenChange(false);
    },
  });

  return (
    <Dialog open={open} onOpenChange={(next) => !mutation.isPending && onOpenChange(next)}>
      <DialogContent>
        <form onSubmit={handleSubmit((values) => mutation.mutate(values))} noValidate>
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
