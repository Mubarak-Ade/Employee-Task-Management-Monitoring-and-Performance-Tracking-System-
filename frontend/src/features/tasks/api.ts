import { apiList, apiRequest, apiRequestFull, type QueryParams } from "@/lib/api/client";
import type {
  AssignmentStatus,
  AssignmentTimeSummary,
  AssignmentType,
  PaginatedResult,
  PaginationMeta,
  ResponsibilityMode,
  ReviewDecision,
  TaskAssignment,
  TaskHistoryEntry,
  TaskPriority,
  TaskRecord,
  TaskReport,
  TaskStatus,
  TimeAdjustment,
  TimeEntry,
} from "@/lib/api/types";

export interface ListTasksParams {
  page?: number;
  limit?: number;
  status?: TaskStatus;
  priority?: TaskPriority;
  search?: string;
}

export interface TaskAssignmentInput {
  employeeId: string;
  responsibilityTitle?: string;
  responsibilityDescription?: string;
  assignmentType?: AssignmentType;
}

export interface CreateTaskBody {
  title: string;
  description: string;
  priority: TaskPriority;
  responsibilityMode: ResponsibilityMode;
  deadline: string;
  clientReference?: string | null;
  shipmentReference?: string | null;
  containerNumber?: string | null;
  warehouseReference?: string | null;
  assignments: TaskAssignmentInput[];
}

export interface UpdateTaskBody {
  title?: string;
  description?: string;
  priority?: TaskPriority;
  deadline?: string;
  reason?: string;
  clientReference?: string | null;
  shipmentReference?: string | null;
  containerNumber?: string | null;
  warehouseReference?: string | null;
}

export interface AddAssignmentsBody {
  assignments: TaskAssignmentInput[];
}

export interface UpdateAssignmentBody {
  responsibilityTitle?: string | null;
  responsibilityDescription?: string | null;
  assignmentType?: AssignmentType;
  reason?: string;
}

export interface ReassignAssignmentBody {
  employeeId: string;
  responsibilityTitle?: string | null;
  responsibilityDescription?: string | null;
  assignmentType?: AssignmentType;
  reason: string;
}

export interface SubmitTaskReportBody {
  workPerformed: string;
  challenges?: string | null;
  accomplishments?: string | null;
  remarks?: string | null;
  attachmentIds?: string[];
}

export interface ReviewTaskReportBody {
  decision: ReviewDecision;
  feedback?: string;
}

export interface TimeEntriesResult {
  entries: TimeEntry[];
  summary: AssignmentTimeSummary;
  pagination: PaginationMeta;
}

export function listTasks(
  params: ListTasksParams = {},
): Promise<PaginatedResult<TaskRecord>> {
  return apiList<TaskRecord>("/tasks", params as QueryParams);
}

export function getTask(id: string): Promise<TaskRecord> {
  return apiRequest<TaskRecord>(`/tasks/${id}`);
}

export function getTaskHistory(id: string): Promise<TaskHistoryEntry[]> {
  return apiRequest<TaskHistoryEntry[]>(`/tasks/${id}/history`);
}

export function createTask(body: CreateTaskBody): Promise<TaskRecord> {
  return apiRequest<TaskRecord>("/tasks", { method: "POST", body });
}

export function updateTask(id: string, body: UpdateTaskBody): Promise<TaskRecord> {
  return apiRequest<TaskRecord>(`/tasks/${id}`, { method: "PATCH", body });
}

export function cancelTask(id: string, reason: string): Promise<TaskRecord> {
  return apiRequest<TaskRecord>(`/tasks/${id}/cancel`, {
    method: "POST",
    body: { reason },
  });
}

export function addTaskAssignments(
  taskId: string,
  body: AddAssignmentsBody,
): Promise<TaskAssignment[]> {
  return apiRequest<TaskAssignment[]>(`/tasks/${taskId}/assignments`, {
    method: "POST",
    body,
  });
}

export function updateAssignment(
  assignmentId: string,
  body: UpdateAssignmentBody,
): Promise<TaskAssignment> {
  return apiRequest<TaskAssignment>(`/assignments/${assignmentId}`, {
    method: "PATCH",
    body,
  });
}

export function cancelAssignment(
  assignmentId: string,
  reason: string,
): Promise<TaskAssignment> {
  return apiRequest<TaskAssignment>(`/assignments/${assignmentId}/cancel`, {
    method: "POST",
    body: { reason },
  });
}

export function reassignAssignment(
  assignmentId: string,
  body: ReassignAssignmentBody,
): Promise<TaskAssignment> {
  return apiRequest<TaskAssignment>(`/assignments/${assignmentId}/reassign`, {
    method: "POST",
    body,
  });
}

export function startAssignment(assignmentId: string): Promise<TaskAssignment> {
  return apiRequest<TaskAssignment>(`/assignments/${assignmentId}/start`, {
    method: "POST",
  });
}

export function pauseAssignment(assignmentId: string): Promise<TaskAssignment> {
  return apiRequest<TaskAssignment>(`/assignments/${assignmentId}/pause`, {
    method: "POST",
  });
}

export function resumeAssignment(assignmentId: string): Promise<TaskAssignment> {
  return apiRequest<TaskAssignment>(`/assignments/${assignmentId}/resume`, {
    method: "POST",
  });
}

export function updateAssignmentProgress(
  assignmentId: string,
  body: { progressPercent: number; note?: string },
): Promise<TaskAssignment> {
  return apiRequest<TaskAssignment>(`/assignments/${assignmentId}/progress`, {
    method: "PATCH",
    body,
  });
}

export async function listAssignmentTimeEntries(
  assignmentId: string,
  params: { page?: number; limit?: number } = {},
): Promise<TimeEntriesResult> {
  const page = params.page ?? 1;
  const limit = params.limit ?? 20;
  const result = await apiRequestFull<
    { entries: TimeEntry[]; summary: AssignmentTimeSummary },
    { pagination?: PaginationMeta }
  >(`/assignments/${assignmentId}/time-entries`, { query: { page, limit } });
  return {
    entries: result.data.entries,
    summary: result.data.summary,
    pagination: result.meta?.pagination ?? {
      page,
      limit,
      total: result.data.entries.length,
      totalPages: 1,
    },
  };
}

export function createManualTimeEntry(
  assignmentId: string,
  body: { startedAt: string; endedAt: string },
): Promise<TimeEntry> {
  return apiRequest<TimeEntry>(`/assignments/${assignmentId}/time-entries`, {
    method: "POST",
    body,
  });
}

export function listTimeEntryAdjustments(timeEntryId: string): Promise<TimeAdjustment[]> {
  return apiRequest<TimeAdjustment[]>(`/time-entries/${timeEntryId}/adjustments`);
}

export function createTimeAdjustment(
  timeEntryId: string,
  body: { newStartedAt: string; newEndedAt: string; reason: string },
): Promise<TimeAdjustment> {
  return apiRequest<TimeAdjustment>(`/time-entries/${timeEntryId}/adjustments`, {
    method: "POST",
    body,
  });
}

export function decideTimeAdjustment(
  adjustmentId: string,
  body: { status: "approved" | "rejected" | "withdrawn"; decisionNote?: string },
): Promise<TimeAdjustment> {
  return apiRequest<TimeAdjustment>(`/time-adjustments/${adjustmentId}`, {
    method: "PATCH",
    body,
  });
}

export function listTaskReports(assignmentId: string): Promise<TaskReport[]> {
  return apiRequest<TaskReport[]>(`/assignments/${assignmentId}/reports`);
}

export function submitTaskReport(
  assignmentId: string,
  body: SubmitTaskReportBody,
): Promise<TaskReport> {
  return apiRequest<TaskReport>(`/assignments/${assignmentId}/reports`, {
    method: "POST",
    body,
  });
}

export function reviewTaskReport(
  reportId: string,
  body: ReviewTaskReportBody,
): Promise<TaskReport> {
  return apiRequest<TaskReport>(`/task-reports/${reportId}/reviews`, {
    method: "POST",
    body,
  });
}

/** Assignment statuses that still accept routine execution actions. */
export const EXECUTABLE_ASSIGNMENT_STATUSES: readonly AssignmentStatus[] = [
  "assigned",
  "in_progress",
  "paused",
];
