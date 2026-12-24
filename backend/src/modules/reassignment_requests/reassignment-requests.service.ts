import type { PaginationMeta } from "../../shared/http/api-response.js";
import { isUniqueViolation } from "../../shared/utils/postgres-errors.js";
import {
  PERMISSIONS,
  roleHasPermission,
} from "../auth/auth.permissions.js";
import {
  canReassignTask,
  canRequestReassignment,
} from "../auth/auth.policies.js";
import type { AuthenticatedUser } from "../auth/auth.types.js";
import {
  isActiveAssignmentStatus,
} from "../task-assignments/task-assignment-rules.js";
import {
  assignmentNotActive,
  assignmentNotFound,
  forbidden,
  reassignmentRequestExists,
  reassignmentRequestNotFound,
  reassignmentRequestNotPending,
  taskNotActive,
  taskNotFound,
} from "../tasks/task-errors.js";
import type { TaskHistoryEntry } from "../tasks/task-history.repository.js";
import type {
  CreateReassignmentRequestBody,
  DecideReassignmentRequestBody,
  ListReassignmentRequestsQuery,
} from "./reassignment-requests.schemas.js";
import * as reassignmentRequestsRepository from "./reassignment-requests.repository.js";
import type {
  ReassignmentRequestScope,
  ReassignmentRequestView,
} from "./reassignment-requests.repository.js";
import * as tasksRepository from "../tasks/tasks.repository.js";

export interface PaginatedReassignmentRequests {
  requests: ReassignmentRequestView[];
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

export async function createReassignmentRequest(
  actor: AuthenticatedUser,
  input: CreateReassignmentRequestBody,
): Promise<ReassignmentRequestView> {
  if (!roleHasPermission(actor.role, PERMISSIONS.TASKS_REQUEST_REASSIGNMENT)) {
    throw forbidden();
  }

  const assignment = await tasksRepository.findAssignmentById(
    input.assignmentId,
  );
  if (!assignment) {
    throw assignmentNotFound();
  }

  if (!canRequestReassignment(actor, assignment.employeeId)) {
    throw forbidden("You can only request reassignment of your own assignment");
  }

  const task = await tasksRepository.findTaskById(assignment.taskId);
  if (!task) {
    throw taskNotFound();
  }

  if (task.status !== "active") {
    throw taskNotActive();
  }

  if (!isActiveAssignmentStatus(assignment.status)) {
    throw assignmentNotActive();
  }

  const pending =
    await reassignmentRequestsRepository.findPendingReassignmentRequestByAssignmentId(
      assignment.id,
    );
  if (pending) {
    throw reassignmentRequestExists();
  }

  let created;
  try {
    created = await reassignmentRequestsRepository.createReassignmentRequest({
      assignmentId: assignment.id,
      requestedBy: actor.id,
      reason: input.reason,
      taskId: task.id,
      taskTitle: task.title,
      taskCreatedBy: task.createdBy,
    });
  } catch (err) {
    if (isUniqueViolation(err)) {
      throw reassignmentRequestExists();
    }
    throw err;
  }

  return reassignmentRequestsRepository.toReassignmentRequestView(
    created,
    assignment,
    task,
  );
}

export async function listReassignmentRequests(
  actor: AuthenticatedUser,
  query: ListReassignmentRequestsQuery,
): Promise<PaginatedReassignmentRequests> {
  let scope: ReassignmentRequestScope;

  if (
    roleHasPermission(actor.role, PERMISSIONS.TASKS_REASSIGN_INTERVENE) ||
    roleHasPermission(actor.role, PERMISSIONS.TASKS_VIEW_ALL)
  ) {
    scope = { type: "all" };
  } else if (roleHasPermission(actor.role, PERMISSIONS.TASKS_REASSIGN)) {
    scope = { type: "managed", userId: actor.id };
  } else if (
    roleHasPermission(actor.role, PERMISSIONS.TASKS_REQUEST_REASSIGNMENT)
  ) {
    scope = { type: "own", userId: actor.id };
  } else {
    throw forbidden();
  }

  const { requests, total } =
    await reassignmentRequestsRepository.listReassignmentRequests({
      scope,
      status: query.status,
      page: query.page,
      limit: query.limit,
    });

  return {
    requests,
    pagination: buildPagination(query.page, query.limit, total),
  };
}

export async function decideReassignmentRequest(
  actor: AuthenticatedUser,
  requestId: string,
  input: DecideReassignmentRequestBody,
): Promise<ReassignmentRequestView> {
  const request = await reassignmentRequestsRepository.findReassignmentRequestById(
    requestId,
  );
  if (!request) {
    throw reassignmentRequestNotFound();
  }

  if (request.status !== "pending") {
    throw reassignmentRequestNotPending();
  }

  const assignment = await tasksRepository.findAssignmentById(
    request.assignmentId,
  );
  if (!assignment) {
    throw assignmentNotFound();
  }

  const task = await tasksRepository.findTaskById(assignment.taskId);
  if (!task) {
    throw taskNotFound();
  }

  let reviewedBy: string | null = actor.id;
  let reviewedAt: Date | null = new Date();
  const decisionNote = input.decisionNote ?? null;

  if (input.status === "withdrawn") {
    if (actor.id !== request.requestedBy) {
      throw forbidden("Only the requester can withdraw a reassignment request");
    }
    reviewedBy = null;
    reviewedAt = null;
  } else {
    if (!canReassignTask(actor, { createdBy: task.createdBy })) {
      throw forbidden(
        "You do not have permission to decide this reassignment request",
      );
    }

    if (input.status === "approved") {
      if (task.status !== "active") {
        throw taskNotActive();
      }
      if (!isActiveAssignmentStatus(assignment.status)) {
        throw assignmentNotActive();
      }
    }
  }

  const history: TaskHistoryEntry = {
    taskId: task.id,
    assignmentId: assignment.id,
    actorId: actor.id,
    action: `reassignment_request_${input.status}`,
    previousValues: { status: "pending" },
    newValues: { status: input.status, requestId: request.id },
    reason: decisionNote,
  };

  const updated =
    await reassignmentRequestsRepository.decideReassignmentRequest({
      id: request.id,
      status: input.status,
      reviewedBy,
      reviewedAt,
      decisionNote,
      history,
      actorId: actor.id,
      requestedBy: request.requestedBy,
      taskTitle: task.title,
    });
  if (!updated) {
    throw reassignmentRequestNotPending();
  }

  return reassignmentRequestsRepository.toReassignmentRequestView(
    updated,
    assignment,
    task,
  );
}
