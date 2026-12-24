import { isUniqueViolation } from "../../shared/utils/postgres-errors.js";
import { canRequestTimeAdjustment, canReviewTimeAdjustment, canViewTimeEntries } from "../auth/auth.policies.js";
import type { AuthenticatedUser } from "../auth/auth.types.js";
import {
  forbidden,
  invalidTimeEntryInterval,
  timeAdjustmentExists,
  timeAdjustmentNotFound,
  timeAdjustmentNotPending,
  timeAdjustmentStale,
  timeEntryNotFound,
  timeEntryOpen,
  timeEntryOverlap,
} from "../tasks/task-errors.js";
import * as timeAdjustmentsRepository from "./time-adjustments.repository.js";
import type { TimeAdjustmentRow } from "./time-snapshots.js";
import type {
  CreateTimeAdjustmentBody,
  DecideTimeAdjustmentBody,
} from "./time-adjustments.schemas.js";

export async function listTimeEntryAdjustments(
  actor: AuthenticatedUser,
  timeEntryId: string,
): Promise<TimeAdjustmentRow[]> {
  const context =
    await timeAdjustmentsRepository.findTimeEntryContextById(timeEntryId);
  if (!context) {
    throw timeEntryNotFound();
  }

  if (
    !canViewTimeEntries(
      actor,
      { createdBy: context.task.createdBy },
      { employeeId: context.entry.employeeId },
    )
  ) {
    throw forbidden(
      "You do not have permission to view adjustments for this time entry",
    );
  }

  return timeAdjustmentsRepository.listTimeEntryAdjustments(timeEntryId);
}

export async function createTimeAdjustment(
  actor: AuthenticatedUser,
  timeEntryId: string,
  input: CreateTimeAdjustmentBody,
): Promise<TimeAdjustmentRow> {
  const context =
    await timeAdjustmentsRepository.findTimeEntryContextById(timeEntryId);
  if (!context) {
    throw timeEntryNotFound();
  }

  const canDirect = canReviewTimeAdjustment(actor, {
    createdBy: context.task.createdBy,
  });
  const canRequest = canRequestTimeAdjustment(actor, {
    employeeId: context.entry.employeeId,
  });

  if (!canDirect && !canRequest) {
    throw forbidden(
      "You do not have permission to adjust this time entry",
    );
  }

  let outcome;
  try {
    outcome = await timeAdjustmentsRepository.createTimeAdjustment({
      taskId: context.task.id,
      assignmentId: context.assignment.id,
      employeeId: context.entry.employeeId,
      entryId: context.entry.id,
      actorId: actor.id,
      mode: canDirect ? "direct_approved" : "request",
      newStartedAt: input.newStartedAt,
      newEndedAt: input.newEndedAt,
      reason: input.reason,
    });
  } catch (err) {
    if (isUniqueViolation(err)) {
      throw timeAdjustmentExists();
    }
    throw err;
  }

  if (outcome.type === "not_found") {
    throw timeEntryNotFound();
  }
  if (outcome.type === "time_entry_open") {
    throw timeEntryOpen();
  }
  if (outcome.type === "invalid_interval") {
    throw invalidTimeEntryInterval(outcome.message);
  }
  if (outcome.type === "overlap") {
    throw timeEntryOverlap();
  }
  if (outcome.type === "adjustment_exists") {
    throw timeAdjustmentExists();
  }

  return outcome.adjustment;
}

export async function decideTimeAdjustment(
  actor: AuthenticatedUser,
  adjustmentId: string,
  input: DecideTimeAdjustmentBody,
): Promise<TimeAdjustmentRow> {
  const context =
    await timeAdjustmentsRepository.findTimeAdjustmentContextById(
      adjustmentId,
    );
  if (!context) {
    throw timeAdjustmentNotFound();
  }

  if (context.adjustment.status !== "pending") {
    throw timeAdjustmentNotPending();
  }

  if (input.status === "withdrawn") {
    if (actor.id !== context.adjustment.requestedBy) {
      throw forbidden(
        "Only the requester can withdraw a time adjustment",
      );
    }
  } else if (
    !canReviewTimeAdjustment(actor, {
      createdBy: context.task.createdBy,
    })
  ) {
    throw forbidden(
      "You do not have permission to decide this time adjustment",
    );
  }

  const outcome = await timeAdjustmentsRepository.decideTimeAdjustment({
    taskId: context.task.id,
    assignmentId: context.assignment.id,
    employeeId: context.entry.employeeId,
    entryId: context.entry.id,
    adjustmentId: context.adjustment.id,
    actorId: actor.id,
    status: input.status,
    decisionNote: input.decisionNote ?? null,
  });

  if (outcome.type === "not_found") {
    throw timeAdjustmentNotFound();
  }
  if (outcome.type === "not_pending") {
    throw timeAdjustmentNotPending();
  }
  if (outcome.type === "stale") {
    throw timeAdjustmentStale();
  }
  if (outcome.type === "time_entry_open") {
    throw timeEntryOpen();
  }
  if (outcome.type === "invalid_interval") {
    throw invalidTimeEntryInterval(outcome.message);
  }
  if (outcome.type === "overlap") {
    throw timeEntryOverlap();
  }

  return outcome.adjustment;
}
