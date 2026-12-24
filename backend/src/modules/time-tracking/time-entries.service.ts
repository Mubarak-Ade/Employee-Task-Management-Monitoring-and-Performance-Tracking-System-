import type { PaginationMeta } from "../../shared/http/api-response.js";
import {
  PERMISSIONS,
  roleHasPermission,
} from "../auth/auth.permissions.js";
import { canViewTimeEntries } from "../auth/auth.policies.js";
import type { AuthenticatedUser } from "../auth/auth.types.js";
import {
  assignmentNotActive,
  assignmentNotFound,
  forbidden,
  invalidTimeEntryInterval,
  reportPendingReview,
  taskNotActive,
  taskNotFound,
  timeEntryOverlap,
} from "../tasks/task-errors.js";
import * as tasksRepository from "../tasks/tasks.repository.js";
import type { TimeEntryRow } from "./time-snapshots.js";
import { durationSeconds } from "./time-rules.js";
import type {
  CreateManualTimeEntryBody,
  ListAssignmentTimeEntriesQuery,
} from "./time-entries.schemas.js";
import * as timeEntriesRepository from "./time-entries.repository.js";
import type { AssignmentTimeSummary } from "./time-entries.repository.js";

export interface TimeEntryView {
  id: string;
  assignmentId: string;
  employeeId: string;
  startedAt: Date;
  endedAt: Date | null;
  source: TimeEntryRow["source"];
  createdAt: Date;
  updatedAt: Date;
  durationSeconds: number | null;
  elapsedSeconds: number | null;
}

export interface PaginatedTimeEntries {
  entries: TimeEntryView[];
  summary: AssignmentTimeSummary;
  pagination: PaginationMeta;
}

function buildPagination(
  page: number,
  limit: number,
  total: number,
): PaginationMeta {
  return {
    page,
    limit,
    total,
    totalPages: Math.ceil(total / limit),
  };
}

function toTimeEntryView(entry: TimeEntryRow, now: Date): TimeEntryView {
  const isOpen = entry.endedAt === null;

  return {
    id: entry.id,
    assignmentId: entry.assignmentId,
    employeeId: entry.employeeId,
    startedAt: entry.startedAt,
    endedAt: entry.endedAt,
    source: entry.source,
    createdAt: entry.createdAt,
    updatedAt: entry.updatedAt,
    durationSeconds: isOpen
      ? null
      : durationSeconds({
          startedAt: entry.startedAt,
          endedAt: entry.endedAt,
        }),
    elapsedSeconds: isOpen
      ? durationSeconds(
          { startedAt: entry.startedAt, endedAt: null },
          now,
        )
      : null,
  };
}

export async function listAssignmentTimeEntries(
  actor: AuthenticatedUser,
  assignmentId: string,
  query: ListAssignmentTimeEntriesQuery,
): Promise<PaginatedTimeEntries> {
  const assignment = await tasksRepository.findAssignmentById(assignmentId);
  if (!assignment) {
    throw assignmentNotFound();
  }

  const task = await tasksRepository.findTaskById(assignment.taskId);
  if (!task) {
    throw taskNotFound();
  }

  if (
    !canViewTimeEntries(
      actor,
      { createdBy: task.createdBy },
      { employeeId: assignment.employeeId },
    )
  ) {
    throw forbidden("You do not have permission to view these time entries");
  }

  const now = new Date();
  const [{ entries, total }, summary] = await Promise.all([
    timeEntriesRepository.listAssignmentTimeEntries({
      assignmentId: assignment.id,
      page: query.page,
      limit: query.limit,
    }),
    timeEntriesRepository.getAssignmentTimeSummary(assignment.id, now),
  ]);

  return {
    entries: entries.map((entry) => toTimeEntryView(entry, now)),
    summary,
    pagination: buildPagination(query.page, query.limit, total),
  };
}

export async function createManualTimeEntry(
  actor: AuthenticatedUser,
  assignmentId: string,
  input: CreateManualTimeEntryBody,
): Promise<TimeEntryView> {
  if (!roleHasPermission(actor.role, PERMISSIONS.TIME_ENTRIES_LOG_MANUAL)) {
    throw forbidden();
  }

  const assignment = await tasksRepository.findAssignmentById(assignmentId);
  if (!assignment) {
    throw assignmentNotFound();
  }

  if (actor.id !== assignment.employeeId) {
    throw forbidden("You can only log time for your own assignment");
  }

  const task = await tasksRepository.findTaskById(assignment.taskId);
  if (!task) {
    throw taskNotFound();
  }

  if (task.status !== "active") {
    throw taskNotActive();
  }

  const outcome = await timeEntriesRepository.createManualTimeEntry({
    assignmentId: assignment.id,
    actorId: actor.id,
    startedAt: input.startedAt,
    endedAt: input.endedAt,
  });

  if (outcome.type === "not_found") {
    throw assignmentNotFound();
  }
  if (outcome.type === "task_not_active") {
    throw taskNotActive();
  }
  if (outcome.type === "assignment_not_active") {
    throw assignmentNotActive();
  }
  if (outcome.type === "report_pending") {
    throw reportPendingReview();
  }
  if (outcome.type === "invalid_interval") {
    throw invalidTimeEntryInterval(outcome.message);
  }
  if (outcome.type === "overlap") {
    throw timeEntryOverlap();
  }

  return toTimeEntryView(outcome.entry, new Date());
}
