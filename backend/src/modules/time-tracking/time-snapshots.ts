import type {
  timeAdjustments,
  timeEntries,
} from "../../db/schema/index.js";

export type TimeEntryRow = typeof timeEntries.$inferSelect;
export type TimeAdjustmentRow = typeof timeAdjustments.$inferSelect;

function toIso(value: Date | null | undefined): string | null {
  return value ? value.toISOString() : null;
}

export function timeEntrySnapshot(
  entry: TimeEntryRow,
): Record<string, unknown> {
  return {
    id: entry.id,
    assignmentId: entry.assignmentId,
    employeeId: entry.employeeId,
    startedAt: toIso(entry.startedAt),
    endedAt: toIso(entry.endedAt),
    source: entry.source,
    createdAt: toIso(entry.createdAt),
    updatedAt: toIso(entry.updatedAt),
  };
}

export function timeAdjustmentSnapshot(
  adjustment: TimeAdjustmentRow,
): Record<string, unknown> {
  return {
    id: adjustment.id,
    timeEntryId: adjustment.timeEntryId,
    requestedBy: adjustment.requestedBy,
    reviewedBy: adjustment.reviewedBy,
    previousStartedAt: toIso(adjustment.previousStartedAt),
    previousEndedAt: toIso(adjustment.previousEndedAt),
    newStartedAt: toIso(adjustment.newStartedAt),
    newEndedAt: toIso(adjustment.newEndedAt),
    reason: adjustment.reason,
    status: adjustment.status,
    reviewedAt: toIso(adjustment.reviewedAt),
    decisionNote: adjustment.decisionNote,
    createdAt: toIso(adjustment.createdAt),
  };
}
