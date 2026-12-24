import {
  and,
  desc,
  eq,
  gt,
  isNull,
  lt,
  or,
  sql,
} from "drizzle-orm";
import { db } from "../../db/index.js";
import {
  taskAssignments,
  tasks,
  timeEntries,
  users,
} from "../../db/schema/index.js";
import {
  insertTaskHistory,
  type TaskHistoryEntry,
} from "../tasks/task-history.repository.js";
import { hasPendingTaskReport } from "../task-reports/task-reports.repository.js";
import {
  durationSeconds,
  isValidClosedInterval,
} from "./time-rules.js";
import { timeEntrySnapshot, type TimeEntryRow } from "./time-snapshots.js";

export interface ListAssignmentTimeEntriesInput {
  assignmentId: string;
  page: number;
  limit: number;
}

export interface ListAssignmentTimeEntriesResult {
  entries: TimeEntryRow[];
  total: number;
}

export interface AssignmentTimeSummary {
  totalEntries: number;
  closedEntries: number;
  openEntries: number;
  totalClosedDurationSeconds: number;
  totalOpenElapsedSeconds: number;
  totalDurationSeconds: number;
}

export interface CreateManualTimeEntryInput {
  assignmentId: string;
  actorId: string;
  startedAt: Date;
  endedAt: Date;
}

export type CreateManualTimeEntryOutcome =
  | { type: "ok"; entry: TimeEntryRow }
  | { type: "not_found" }
  | { type: "task_not_active" }
  | { type: "assignment_not_active" }
  | { type: "report_pending" }
  | { type: "invalid_interval"; message: string }
  | { type: "overlap" };

const MANUAL_TIME_ASSIGNMENT_STATUSES = new Set([
  "assigned",
  "in_progress",
  "paused",
]);

export async function listAssignmentTimeEntries(
  input: ListAssignmentTimeEntriesInput,
): Promise<ListAssignmentTimeEntriesResult> {
  const [countRow] = await db
    .select({ total: sql<number>`cast(count(*) as int)` })
    .from(timeEntries)
    .where(eq(timeEntries.assignmentId, input.assignmentId));

  const entries = await db
    .select()
    .from(timeEntries)
    .where(eq(timeEntries.assignmentId, input.assignmentId))
    .orderBy(
      desc(timeEntries.startedAt),
      desc(timeEntries.createdAt),
      desc(timeEntries.id),
    )
    .limit(input.limit)
    .offset((input.page - 1) * input.limit);

  return { entries, total: countRow?.total ?? 0 };
}

export async function getAssignmentTimeSummary(
  assignmentId: string,
  now: Date,
): Promise<AssignmentTimeSummary> {
  const [summaryRow] = await db
    .select({
      totalEntries: sql<number>`cast(count(*) as int)`,
      closedEntries: sql<number>`cast(count(*) filter (where ${timeEntries.endedAt} is not null) as int)`,
      openEntries: sql<number>`cast(count(*) filter (where ${timeEntries.endedAt} is null) as int)`,
      totalClosedDurationSeconds: sql<number>`cast(coalesce(sum(floor(extract(epoch from (${timeEntries.endedAt} - ${timeEntries.startedAt})))) filter (where ${timeEntries.endedAt} is not null), 0) as double precision)`,
    })
    .from(timeEntries)
    .where(eq(timeEntries.assignmentId, assignmentId));

  const openRows = await db
    .select({ startedAt: timeEntries.startedAt })
    .from(timeEntries)
    .where(
      and(
        eq(timeEntries.assignmentId, assignmentId),
        isNull(timeEntries.endedAt),
      ),
    );

  const totalOpenElapsedSeconds = openRows.reduce(
    (total, row) =>
      total +
      durationSeconds({ startedAt: row.startedAt, endedAt: null }, now),
    0,
  );
  const totalClosedDurationSeconds = Number(
    summaryRow?.totalClosedDurationSeconds ?? 0,
  );

  return {
    totalEntries: summaryRow?.totalEntries ?? 0,
    closedEntries: summaryRow?.closedEntries ?? 0,
    openEntries: summaryRow?.openEntries ?? 0,
    totalClosedDurationSeconds,
    totalOpenElapsedSeconds,
    totalDurationSeconds:
      totalClosedDurationSeconds + totalOpenElapsedSeconds,
  };
}

export async function createManualTimeEntry(
  input: CreateManualTimeEntryInput,
): Promise<CreateManualTimeEntryOutcome> {
  return db.transaction(
    async (tx): Promise<CreateManualTimeEntryOutcome> => {
      const [reference] = await tx
        .select({ taskId: taskAssignments.taskId })
        .from(taskAssignments)
        .where(eq(taskAssignments.id, input.assignmentId))
        .limit(1);

      if (!reference) {
        return { type: "not_found" };
      }

      // Lock order task -> assignment -> employee matches assignment
      // execution transitions so timer and manual writes serialize.
      const [task] = await tx
        .select()
        .from(tasks)
        .where(eq(tasks.id, reference.taskId))
        .for("update")
        .limit(1);

      if (!task) {
        return { type: "not_found" };
      }

      if (task.status !== "active") {
        return { type: "task_not_active" };
      }

      const [assignment] = await tx
        .select()
        .from(taskAssignments)
        .where(eq(taskAssignments.id, input.assignmentId))
        .for("update")
        .limit(1);

      if (!assignment) {
        return { type: "not_found" };
      }

      if (!MANUAL_TIME_ASSIGNMENT_STATUSES.has(assignment.status)) {
        return { type: "assignment_not_active" };
      }

      if (await hasPendingTaskReport(tx, assignment.id)) {
        return { type: "report_pending" };
      }

      const [employee] = await tx
        .select({ id: users.id })
        .from(users)
        .where(eq(users.id, assignment.employeeId))
        .for("update")
        .limit(1);

      if (!employee) {
        return { type: "not_found" };
      }

      const now = new Date();

      if (!isValidClosedInterval(input.startedAt, input.endedAt)) {
        return {
          type: "invalid_interval",
          message: "endedAt must be after startedAt",
        };
      }

      if (input.endedAt.getTime() > now.getTime()) {
        return {
          type: "invalid_interval",
          message: "Manual time entries cannot end in the future",
        };
      }

      const [overlap] = await tx
        .select({ id: timeEntries.id })
        .from(timeEntries)
        .where(
          and(
            eq(timeEntries.employeeId, assignment.employeeId),
            lt(timeEntries.startedAt, input.endedAt),
            or(
              isNull(timeEntries.endedAt),
              gt(timeEntries.endedAt, input.startedAt),
            ),
          ),
        )
        .limit(1);

      if (overlap) {
        return { type: "overlap" };
      }

      const [entry] = await tx
        .insert(timeEntries)
        .values({
          assignmentId: assignment.id,
          employeeId: assignment.employeeId,
          startedAt: input.startedAt,
          endedAt: input.endedAt,
          source: "manual",
          createdAt: now,
          updatedAt: now,
        })
        .returning();

      if (!entry) {
        throw new Error("Failed to create manual time entry");
      }

      const history: TaskHistoryEntry = {
        taskId: task.id,
        assignmentId: assignment.id,
        actorId: input.actorId,
        action: "time_entry_added",
        previousValues: null,
        newValues: timeEntrySnapshot(entry),
        reason: null,
      };

      await insertTaskHistory(tx, [history]);

      return { type: "ok", entry };
    },
  );
}
