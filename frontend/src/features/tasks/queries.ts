import { useMutation, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { listEmployees } from "@/features/employees/api";
import { createReassignmentRequest } from "@/features/requests/api";
import {
  addTaskAssignments,
  cancelAssignment,
  cancelTask,
  createManualTimeEntry,
  createTask,
  createTimeAdjustment,
  decideTimeAdjustment,
  getTask,
  getTaskHistory,
  listAssignmentTimeEntries,
  listTaskReports,
  listTasks,
  listTimeEntryAdjustments,
  pauseAssignment,
  reassignAssignment,
  resumeAssignment,
  reviewTaskReport,
  startAssignment,
  submitTaskReport,
  updateAssignment,
  updateAssignmentProgress,
  updateTask,
  type AddAssignmentsBody,
  type CreateTaskBody,
  type ListTasksParams,
  type ReassignAssignmentBody,
  type SubmitTaskReportBody,
  type UpdateAssignmentBody,
  type UpdateTaskBody,
} from "@/features/tasks/api";
import {
  MY_TASK_STATUS_ORDER,
  TASK_STATUS_ORDER,
  describeExecutionError,
  type CreateTaskFormValues,
} from "@/features/tasks/helpers";
import { queryKeys } from "@/lib/api/keys";
import type {
  AssignmentType,
  TaskAssignment,
  TaskPriority,
  TaskRecord,
  TaskReport,
  TimeAdjustment,
} from "@/lib/api/types";
import { errorMessage, fromDateTimeLocalValue } from "@/lib/utils";

/* ------------------------------------------------------------------ */
/* Queries                                                              */
/* ------------------------------------------------------------------ */

export function useAssignableEmployees(enabled = true) {
  return useQuery({
    queryKey: queryKeys.employees.list({
      role: "staff",
      isActive: true,
      page: 1,
      limit: 100,
      scope: "task-assignable",
    }),
    queryFn: () => listEmployees({ role: "staff", isActive: true, page: 1, limit: 100 }),
    enabled,
    staleTime: 60_000,
  });
}

export function useTasksQuery(params: ListTasksParams) {
  return useQuery({
    queryKey: queryKeys.tasks.list(params),
    queryFn: () => listTasks(params),
  });
}

export function useTaskOverviewQuery() {
  return useQuery({
    queryKey: queryKeys.tasks.list({ page: 1, limit: 5, scope: "overview" }),
    queryFn: () => listTasks({ page: 1, limit: 5 }),
  });
}

export function useRecentTasksQuery() {
  return useQuery({
    queryKey: queryKeys.tasks.list({ page: 1, limit: 5, scope: "overview-recent" }),
    queryFn: () => listTasks({ page: 1, limit: 5 }),
  });
}

export function useTaskOverviewStatusCounts() {
  return useQueries({
    queries: TASK_STATUS_ORDER.map((status) => ({
      queryKey: queryKeys.tasks.list({ page: 1, limit: 1, status, scope: "overview-status" }),
      queryFn: () => listTasks({ status, page: 1, limit: 1 }),
    })),
  });
}

export function useMyTasksQuery(params: ListTasksParams, enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.tasks.list({ ...params, scope: "my-tasks" }),
    queryFn: () => listTasks(params),
    enabled,
  });
}

export function useMyTaskStatusCounts(enabled: boolean) {
  return useQueries({
    queries: MY_TASK_STATUS_ORDER.map((status) => ({
      queryKey: queryKeys.tasks.list({
        page: 1,
        limit: 1,
        status,
        scope: "my-tasks-count",
      }),
      queryFn: () => listTasks({ page: 1, limit: 1, status }),
      enabled,
    })),
  });
}

export function useTaskDetailQuery(id: string | undefined) {
  return useQuery({
    queryKey: queryKeys.tasks.detail(id ?? ""),
    queryFn: () => getTask(id ?? ""),
    enabled: Boolean(id),
  });
}

export function useTaskHistoryQuery(taskId: string | undefined) {
  return useQuery({
    queryKey: queryKeys.tasks.history(taskId ?? ""),
    queryFn: () => getTaskHistory(taskId ?? ""),
    enabled: Boolean(taskId),
  });
}

export function useTimeEntryAdjustmentsQuery(entryId: string) {
  return useQuery({
    queryKey: queryKeys.tasks.adjustments(entryId),
    queryFn: () => listTimeEntryAdjustments(entryId),
  });
}

export function useTaskReportsQuery(assignmentId: string, enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.tasks.reports(assignmentId),
    queryFn: () => listTaskReports(assignmentId),
    enabled,
  });
}

export function useAssignmentTimeEntriesQuery(
  assignmentId: string,
  page: number,
  limit: number,
  enabled: boolean,
) {
  return useQuery({
    queryKey: queryKeys.tasks.timeEntries(assignmentId, page, limit),
    queryFn: () => listAssignmentTimeEntries(assignmentId, { page, limit }),
    enabled,
  });
}

/* ------------------------------------------------------------------ */
/* Task & assignment mutations                                          */
/* ------------------------------------------------------------------ */

export function useCreateTaskMutation(options?: {
  onSuccess?: (task: TaskRecord) => void;
}) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (values: CreateTaskFormValues) => {
      const body: CreateTaskBody = {
        title: values.title.trim(),
        description: values.description.trim(),
        priority: values.priority,
        responsibilityMode: values.responsibilityMode,
        deadline: fromDateTimeLocalValue(values.deadline),
        clientReference: values.clientReference.trim() || null,
        shipmentReference: values.shipmentReference.trim() || null,
        containerNumber: values.containerNumber.trim() || null,
        warehouseReference: values.warehouseReference.trim() || null,
        assignments: values.assignments.map((assignment) => ({
          employeeId: assignment.employeeId,
          ...(assignment.responsibilityTitle.trim()
            ? { responsibilityTitle: assignment.responsibilityTitle.trim() }
            : {}),
          ...(assignment.responsibilityDescription.trim()
            ? { responsibilityDescription: assignment.responsibilityDescription.trim() }
            : {}),
          ...(values.responsibilityMode === "mixed" && assignment.assignmentType
            ? { assignmentType: assignment.assignmentType as AssignmentType }
            : {}),
        })),
      };
      return createTask(body);
    },
    onSuccess: (task) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.tasks.all });
      queryClient.setQueryData(queryKeys.tasks.detail(task.id), task);
      toast.success("Task created and employees assigned");
      options?.onSuccess?.(task);
    },
  });
}

export interface EditTaskMutationValues {
  title: string;
  description: string;
  priority: TaskPriority;
  deadline: string;
  reason: string;
  clientReference: string;
  shipmentReference: string;
  containerNumber: string;
  warehouseReference: string;
}

export function useUpdateTaskMutation(options?: {
  onSuccess?: (updated: TaskRecord) => void;
}) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      task,
      values,
      initialDeadline,
    }: {
      task: TaskRecord;
      values: EditTaskMutationValues;
      initialDeadline: string;
    }) => {
      const patch: UpdateTaskBody = {};
      if (values.title.trim() !== task.title) patch.title = values.title.trim();
      if (values.description.trim() !== task.description) {
        patch.description = values.description.trim();
      }
      if (values.priority !== task.priority) {
        patch.priority = values.priority as TaskPriority;
      }
      if (values.deadline !== initialDeadline) {
        patch.deadline = fromDateTimeLocalValue(values.deadline);
        patch.reason = values.reason.trim();
      }
      const clientReference = values.clientReference.trim() || null;
      if (clientReference !== task.clientReference) patch.clientReference = clientReference;
      const shipmentReference = values.shipmentReference.trim() || null;
      if (shipmentReference !== task.shipmentReference) {
        patch.shipmentReference = shipmentReference;
      }
      const containerNumber = values.containerNumber.trim() || null;
      if (containerNumber !== task.containerNumber) patch.containerNumber = containerNumber;
      const warehouseReference = values.warehouseReference.trim() || null;
      if (warehouseReference !== task.warehouseReference) {
        patch.warehouseReference = warehouseReference;
      }
      if (Object.keys(patch).length === 0) {
        throw new Error("No changes to save.");
      }
      return updateTask(task.id, patch);
    },
    onSuccess: (updated) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.tasks.all });
      queryClient.setQueryData(queryKeys.tasks.detail(updated.id), updated);
      toast.success("Task updated");
      options?.onSuccess?.(updated);
    },
  });
}

export function useCancelTaskMutation(options?: {
  onSuccess?: (updated: TaskRecord) => void;
}) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ taskId, reason }: { taskId: string; reason: string }) =>
      cancelTask(taskId, reason),
    onSuccess: (updated) => {
      queryClient.setQueryData(queryKeys.tasks.detail(updated.id), updated);
      void queryClient.invalidateQueries({ queryKey: queryKeys.tasks.all });
      toast.success("Task cancelled");
      options?.onSuccess?.(updated);
    },
    onError: (error) => {
      toast.error(errorMessage(error, "Unable to cancel this task."));
    },
  });
}

export interface ProgressMutationValues {
  progressPercent: string;
  note: string;
}

export function useUpdateAssignmentProgressMutation(options?: {
  onSuccess?: (updated: TaskAssignment) => void;
}) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      assignmentId,
      values,
    }: {
      assignmentId: string;
      values: ProgressMutationValues;
    }) =>
      updateAssignmentProgress(assignmentId, {
        progressPercent: Number(values.progressPercent),
        ...(values.note.trim() ? { note: values.note.trim() } : {}),
      }),
    onSuccess: (updated) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.tasks.all });
      toast.success(`Progress updated to ${updated.progressPercent}%`);
      options?.onSuccess?.(updated);
    },
  });
}

export interface ReassignMutationValues {
  employeeId: string;
  reason: string;
}

export function useReassignAssignmentMutation(options?: {
  onSuccess?: (updated: TaskAssignment) => void;
}) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      assignmentId,
      values,
    }: {
      assignmentId: string;
      values: ReassignMutationValues;
    }) => {
      const body: ReassignAssignmentBody = {
        employeeId: values.employeeId,
        reason: values.reason.trim(),
      };
      return reassignAssignment(assignmentId, body);
    },
    onSuccess: (updated) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.tasks.all });
      toast.success("Assignment reassigned");
      options?.onSuccess?.(updated);
    },
  });
}

export interface AddAssignmentsMutationValues {
  assignments: Array<{
    employeeId: string;
    responsibilityTitle: string;
    responsibilityDescription: string;
    assignmentType: "" | "shared" | "individual";
  }>;
}

export function useAddAssignmentsMutation(options?: {
  onSuccess?: (created: TaskAssignment[]) => void;
}) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      task,
      values,
    }: {
      task: TaskRecord;
      values: AddAssignmentsMutationValues;
    }) => {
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
      void queryClient.invalidateQueries({ queryKey: queryKeys.tasks.all });
      toast.success(
        created.length === 1 ? "Assignment added" : `${created.length} assignments added`,
      );
      options?.onSuccess?.(created);
    },
  });
}

export interface EditAssignmentMutationValues {
  responsibilityTitle: string;
  responsibilityDescription: string;
  assignmentType: "" | "shared" | "individual";
  reason: string;
}

export function useUpdateAssignmentMutation(options?: {
  onSuccess?: (updated: TaskAssignment) => void;
}) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      task,
      assignment,
      values,
    }: {
      task: TaskRecord;
      assignment: TaskAssignment;
      values: EditAssignmentMutationValues;
    }) => {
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
    onSuccess: (updated) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.tasks.all });
      toast.success("Assignment updated");
      options?.onSuccess?.(updated);
    },
  });
}

/* ------------------------------------------------------------------ */
/* Execution & report mutations                                         */
/* ------------------------------------------------------------------ */

export interface SubmitTaskReportValues {
  workPerformed: string;
  challenges: string;
  accomplishments: string;
  remarks: string;
}

export function useSubmitTaskReportMutation(options?: { onSuccess?: () => void }) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      assignmentId,
      values,
      attachmentIds,
    }: {
      assignmentId: string;
      values: SubmitTaskReportValues;
      attachmentIds: string[];
    }) => {
      const body: SubmitTaskReportBody = {
        workPerformed: values.workPerformed.trim(),
        challenges: values.challenges.trim() || null,
        accomplishments: values.accomplishments.trim() || null,
        remarks: values.remarks.trim() || null,
        ...(attachmentIds.length > 0 ? { attachmentIds } : {}),
      };
      return submitTaskReport(assignmentId, body);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.tasks.all });
      toast.success("Task report submitted for review");
      options?.onSuccess?.();
    },
  });
}

export interface ManualTimeMutationValues {
  startedAt: string;
  endedAt: string;
}

export function useCreateManualTimeMutation(options?: { onSuccess?: () => void }) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      assignmentId,
      values,
    }: {
      assignmentId: string;
      values: ManualTimeMutationValues;
    }) =>
      createManualTimeEntry(assignmentId, {
        startedAt: fromDateTimeLocalValue(values.startedAt),
        endedAt: fromDateTimeLocalValue(values.endedAt),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.tasks.all });
      toast.success("Manual time entry logged");
      options?.onSuccess?.();
    },
  });
}

export interface TimeAdjustmentMutationValues {
  newStartedAt: string;
  newEndedAt: string;
  reason: string;
}

export function useCreateTimeAdjustmentMutation(options: {
  direct: boolean;
  onSuccess?: () => void;
}) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      entryId,
      values,
    }: {
      entryId: string;
      values: TimeAdjustmentMutationValues;
    }) =>
      createTimeAdjustment(entryId, {
        newStartedAt: fromDateTimeLocalValue(values.newStartedAt),
        newEndedAt: fromDateTimeLocalValue(values.newEndedAt),
        reason: values.reason.trim(),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.tasks.all });
      toast.success(
        options.direct
          ? "Time entry adjusted and approved"
          : "Time adjustment requested for supervisor review",
      );
      options.onSuccess?.();
    },
  });
}

export interface DecideTimeAdjustmentVariables {
  adjustmentId: string;
  status: "approved" | "rejected" | "withdrawn";
  decisionNote?: string;
}

export function useDecideTimeAdjustmentMutation(
  entryId: string,
  options?: {
    onSuccess?: (updated: TimeAdjustment, variables: DecideTimeAdjustmentVariables) => void;
  },
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ adjustmentId, status, decisionNote }: DecideTimeAdjustmentVariables) =>
      decideTimeAdjustment(adjustmentId, {
        status,
        ...(decisionNote ? { decisionNote } : {}),
      }),
    onSuccess: (updated, variables) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.tasks.adjustments(entryId) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.tasks.all });
      toast.success(
        variables.status === "approved"
          ? "Time adjustment approved"
          : variables.status === "rejected"
            ? "Time adjustment rejected"
            : "Time adjustment request withdrawn",
      );
      options?.onSuccess?.(updated, variables);
    },
    onError: (error) => {
      toast.error(describeExecutionError(error));
    },
  });
}

export function useAssignmentExecutionMutation(assignmentId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (action: "start" | "pause" | "resume") => {
      if (action === "start") return startAssignment(assignmentId);
      if (action === "pause") return pauseAssignment(assignmentId);
      return resumeAssignment(assignmentId);
    },
    onSuccess: (_, action) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.tasks.all });
      toast.success(
        action === "start"
          ? "Work started"
          : action === "pause"
            ? "Work paused"
            : "Work resumed",
      );
    },
    onError: (error) => {
      toast.error(describeExecutionError(error));
    },
  });
}

export function useCancelAssignmentMutation(
  assignmentId: string,
  options?: { onSuccess?: (updated: TaskAssignment) => void },
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (reason: string) => cancelAssignment(assignmentId, reason),
    onSuccess: (updated) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.tasks.all });
      toast.success("Assignment cancelled");
      options?.onSuccess?.(updated);
    },
    onError: (error) => {
      toast.error(describeExecutionError(error));
    },
  });
}

export function useRequestReassignmentMutation(
  assignmentId: string,
  options?: { onSuccess?: () => void },
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (reason: string) =>
      createReassignmentRequest({ assignmentId, reason }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.tasks.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.requests.all });
      toast.success("Reassignment request submitted");
      options?.onSuccess?.();
    },
    onError: (error) => {
      toast.error(describeExecutionError(error));
    },
  });
}

export interface ReviewTaskReportVariables {
  reportId: string;
  decision: "approved" | "rejected" | "changes_requested";
  feedback?: string;
}

export function useReviewTaskReportMutation(options?: {
  onSuccess?: (updated: TaskReport, variables: ReviewTaskReportVariables) => void;
}) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ reportId, decision, feedback }: ReviewTaskReportVariables) =>
      reviewTaskReport(reportId, {
        decision,
        ...(feedback !== undefined ? { feedback } : {}),
      }),
    onSuccess: (updated, variables) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.tasks.all });
      toast.success(
        variables.decision === "approved"
          ? "Task report approved"
          : variables.decision === "rejected"
            ? "Task report rejected"
            : "Changes requested on task report",
      );
      options?.onSuccess?.(updated, variables);
    },
    onError: (error) => {
      toast.error(describeExecutionError(error));
    },
  });
}
