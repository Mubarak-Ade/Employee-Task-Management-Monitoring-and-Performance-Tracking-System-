import { z } from "zod";
import type {
  AssignmentStatus,
  TaskAssignment,
  TaskHistoryEntry,
  TaskPriority,
  TaskRecord,
  TaskStatus,
} from "@/lib/api/types";
import { errorMessage, formatDate, formatDateTime } from "@/lib/utils";

export const ACTIVE_ASSIGNMENT_STATUSES: readonly AssignmentStatus[] = [
  "assigned",
  "in_progress",
  "paused",
  "submitted",
];

export const EXECUTABLE_STATUSES: readonly AssignmentStatus[] = [
  "assigned",
  "in_progress",
  "paused",
];

export const TASK_STATUS_ORDER: TaskStatus[] = ["active", "completed", "cancelled"];
export const MY_TASK_STATUS_ORDER: TaskStatus[] = ["active", "completed", "cancelled"];

const TASK_STATUS_VALUES: readonly TaskStatus[] = [
  "active",
  "completed",
  "cancelled",
];

const TASK_PRIORITY_VALUES: readonly TaskPriority[] = [
  "low",
  "medium",
  "high",
  "critical",
];

export function isActiveAssignment(assignment: { status: AssignmentStatus }): boolean {
  return ACTIVE_ASSIGNMENT_STATUSES.includes(assignment.status);
}

export function taskProgressPercent(task: TaskRecord): number {
  const relevant = task.assignments.filter((assignment) => assignment.status !== "cancelled");
  if (relevant.length === 0) return task.status === "completed" ? 100 : 0;
  const total = relevant.reduce((sum, assignment) => sum + (assignment.progressPercent ?? 0), 0);
  return Math.round(total / relevant.length);
}

export function formatTimelineDate(value: string): string {
  const date = new Date(value);
  const sameYear = date.getFullYear() === new Date().getFullYear();
  return formatDate(value, sameYear ? "MMM d" : "MMM d, yyyy");
}

export function assignmentForUser(
  task: TaskRecord,
  userId: string | undefined,
): TaskAssignment | null {
  if (!userId) return null;
  const mine = task.assignments.filter(
    (assignment) => assignment.employeeId === userId,
  );
  if (mine.length === 0) return null;
  const active = mine.find((assignment) => assignment.status !== "cancelled");
  return active ?? mine[mine.length - 1] ?? null;
}

export function parseTaskStatus(value: string | null): TaskStatus | "" {
  return TASK_STATUS_VALUES.includes(value as TaskStatus)
    ? (value as TaskStatus)
    : "";
}

export function parseTaskPriority(value: string | null): TaskPriority | "" {
  return TASK_PRIORITY_VALUES.includes(value as TaskPriority)
    ? (value as TaskPriority)
    : "";
}

export function describeExecutionError(error: unknown): string {
  return errorMessage(error, "Unable to update the assignment.");
}

const HISTORY_LABELS: Record<string, string> = {
  task_created: "Task created",
  task_updated: "Task details updated",
  deadline_extended: "Deadline extended",
  task_started: "Task work started",
  task_cancelled: "Task cancelled",
  task_completed: "Task completed",
  employee_assigned: "Employee assigned",
  assignment_updated: "Assignment updated",
  assignment_cancelled: "Assignment cancelled",
  assignment_reassigned: "Assignment reassigned",
  assignment_paused: "Assignment paused",
  assignment_resumed: "Assignment resumed",
  assignment_completed: "Assignment completed",
  assignment_progress_updated: "Progress updated",
  task_report_submitted: "Task report submitted",
  task_report_approved: "Task report approved",
  task_report_rejected: "Task report rejected",
  task_report_changes_requested: "Changes requested on task report",
  time_entry_added: "Manual time entry logged",
  time_adjustment_requested: "Time adjustment requested",
  time_adjustment_approved: "Time adjustment approved",
  time_adjustment_rejected: "Time adjustment rejected",
  time_adjustment_withdrawn: "Time adjustment withdrawn",
  reassignment_requested: "Reassignment requested",
  reassignment_request_approved: "Reassignment request approved",
  reassignment_request_rejected: "Reassignment request rejected",
  reassignment_request_withdrawn: "Reassignment request withdrawn",
};

export function historyActionLabel(action: string): string {
  return (
    HISTORY_LABELS[action] ??
    action
      .split("_")
      .filter(Boolean)
      .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
      .join(" ")
  );
}

export function historyDetail(entry: TaskHistoryEntry): string | null {
  const values = entry.newValues;
  if (entry.action === "deadline_extended" && values) {
    const next = values.currentDeadline;
    if (typeof next === "string") {
      return `New deadline: ${formatDateTime(next)}`;
    }
  }
  if (entry.action === "assignment_progress_updated" && values) {
    const progress = values.progressPercent;
    if (typeof progress === "number") {
      return `Progress set to ${progress}%`;
    }
  }
  return null;
}

const assignmentSchema = z.object({
  employeeId: z.uuid("Select a valid employee."),
  responsibilityTitle: z
    .string()
    .trim()
    .max(200, "Responsibility title must be 200 characters or fewer."),
  responsibilityDescription: z
    .string()
    .trim()
    .max(2000, "Responsibility description must be 2000 characters or fewer."),
  assignmentType: z.union([z.literal(""), z.enum(["shared", "individual"])]),
});

export const createTaskSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(1, "Task title is required.")
      .max(200, "Task title must be 200 characters or fewer."),
    description: z
      .string()
      .trim()
      .min(1, "Task description is required.")
      .max(5000, "Task description must be 5000 characters or fewer."),
    priority: z.enum(["low", "medium", "high", "critical"]),
    responsibilityMode: z.enum(["shared", "individual", "mixed"]),
    deadline: z
      .string()
      .min(1, "Deadline is required.")
      .refine((value) => {
        const date = new Date(value);
        return !Number.isNaN(date.getTime()) && date.getTime() > Date.now();
      }, "Deadline must be a valid future date and time."),
    clientReference: z
      .string()
      .trim()
      .max(100, "Client reference must be 100 characters or fewer."),
    shipmentReference: z
      .string()
      .trim()
      .max(100, "Shipment reference must be 100 characters or fewer."),
    containerNumber: z
      .string()
      .trim()
      .max(50, "Container number must be 50 characters or fewer."),
    warehouseReference: z
      .string()
      .trim()
      .max(100, "Warehouse reference must be 100 characters or fewer."),
    assignments: z.array(assignmentSchema).min(1, "Assign at least one employee.").max(100),
  })
  .superRefine((values, context) => {
    const seen = new Set<string>();
    values.assignments.forEach((assignment, index) => {
      if (assignment.employeeId) {
        if (seen.has(assignment.employeeId)) {
          context.addIssue({
            code: "custom",
            path: ["assignments", index, "employeeId"],
            message: "This employee is already assigned to the task.",
          });
        }
        seen.add(assignment.employeeId);
      }
      if (values.responsibilityMode === "mixed" && !assignment.assignmentType) {
        context.addIssue({
          code: "custom",
          path: ["assignments", index, "assignmentType"],
          message: "Select an assignment type for each assignment in mixed mode.",
        });
      }
    });
  });

export type CreateTaskFormValues = z.infer<typeof createTaskSchema>;

export const PRIORITY_OPTIONS: Array<{ value: TaskPriority; label: string }> = [
  { value: "low", label: "Low" },
  { value: "medium", label: "Medium" },
  { value: "high", label: "High" },
  { value: "critical", label: "Critical" },
];

export const RESPONSIBILITY_OPTIONS: Array<{ value: "shared" | "individual" | "mixed"; label: string }> = [
  { value: "shared", label: "Shared — one responsibility across all assignees" },
  { value: "individual", label: "Individual — each assignee owns their own responsibility" },
  { value: "mixed", label: "Mixed — mix shared and individual assignments" },
];
