import {
  and,
  asc,
  eq,
  gt,
  isNull,
  lt,
  ne,
  or,
} from "drizzle-orm";
import { db } from "../../db/index.js";
import {
  taskAssignments,
  tasks,
  timeAdjustments,
  timeEntries,
  users,
} from "../../db/schema/index.js";
import {
  notifyTimeAdjustmentDecided,
  notifyTimeAdjustmentRequested,
} from "../notifications/notification-events.js";
import {
  insertTaskHistory,
  type TaskHistoryEntry,
} from "../tasks/task-history.repository.js";
import { isValidClosedInterval } from "./time-rules.js";
import {
  timeAdjustmentSnapshot,
  type TimeAdjustmentRow,
  type TimeEntryRow,
} from "./time-snapshots.js";

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

export interface TimeEntryContext {
  entry: TimeEntryRow;
  assignment: {
    id: string;
    taskId: string;
    employeeId: string;
  };
  task: {
    id: string;
    createdBy: string;
  };
}

export interface TimeAdjustmentContext extends TimeEntryContext {
  adjustment: TimeAdjustmentRow;
}

interface LockedEntryContext {
  task: { id: string; title: string; createdBy: string };
  assignment: { id: string };
  employee: { id: string };
  entry: TimeEntryRow;
}

export async function findTimeEntryContextById(
  entryId: string,
): Promise<TimeEntryContext | undefined> {
  const [entry] = await db
    .select()
    .from(timeEntries)
    .where(eq(timeEntries.id, entryId))
    .limit(1);

  if (!entry) {
    return undefined;
  }

  const [assignment] = await db
    .select({
      id: taskAssignments.id,
      taskId: taskAssignments.taskId,
      employeeId: taskAssignments.employeeId,
    })
    .from(taskAssignments)
    .where(eq(taskAssignments.id, entry.assignmentId))
    .limit(1);

  if (!assignment) {
    return undefined;
  }

  const [task] = await db
    .select({ id: tasks.id, createdBy: tasks.createdBy })
    .from(tasks)
    .where(eq(tasks.id, assignment.taskId))
    .limit(1);

  if (!task) {
    return undefined;
  }

  return { entry, assignment, task };
}

export async function findTimeAdjustmentContextById(
  adjustmentId: string,
): Promise<TimeAdjustmentContext | undefined> {
  const [adjustment] = await db
    .select()
    .from(timeAdjustments)
    .where(eq(timeAdjustments.id, adjustmentId))
    .limit(1);

  if (!adjustment) {
    return undefined;
  }

  const entryContext = await findTimeEntryContextById(
    adjustment.timeEntryId,
  );
  if (!entryContext) {
    return undefined;
  }

  return { adjustment, ...entryContext };
}

export async function listTimeEntryAdjustments(
  timeEntryId: string,
): Promise<TimeAdjustmentRow[]> {
  return db
    .select()
    .from(timeAdjustments)
    .where(eq(timeAdjustments.timeEntryId, timeEntryId))
    .orderBy(asc(timeAdjustments.createdAt), asc(timeAdjustments.id));
}

async function lockEntryContext(
  tx: Transaction,
  input: {
    taskId: string;
    assignmentId: string;
    employeeId: string;
    entryId: string;
  },
): Promise<LockedEntryContext | null> {
  // Preserve the shared lock order: task -> assignment -> employee -> entry.
  const [task] = await tx
    .select({
      id: tasks.id,
      title: tasks.title,
      createdBy: tasks.createdBy,
    })
    .from(tasks)
    .where(eq(tasks.id, input.taskId))
    .for("update")
    .limit(1);
  if (!task) {
    return null;
  }

  const [assignment] = await tx
    .select({ id: taskAssignments.id })
    .from(taskAssignments)
    .where(eq(taskAssignments.id, input.assignmentId))
    .for("update")
    .limit(1);
  if (!assignment) {
    return null;
  }

  const [employee] = await tx
    .select({ id: users.id })
    .from(users)
    .where(eq(users.id, input.employeeId))
    .for("update")
    .limit(1);
  if (!employee) {
    return null;
  }

  const [entry] = await tx
    .select()
    .from(timeEntries)
    .where(eq(timeEntries.id, input.entryId))
    .for("update")
    .limit(1);
  if (!entry) {
    return null;
  }

  return { task, assignment, employee, entry };
}

async function hasOverlap(
  tx: Transaction,
  input: {
    employeeId: string;
    excludedEntryId: string;
    startedAt: Date;
    endedAt: Date;
  },
): Promise<boolean> {
  const [overlap] = await tx
    .select({ id: timeEntries.id })
    .from(timeEntries)
    .where(
      and(
        eq(timeEntries.employeeId, input.employeeId),
        ne(timeEntries.id, input.excludedEntryId),
        lt(timeEntries.startedAt, input.endedAt),
        or(
          isNull(timeEntries.endedAt),
          gt(timeEntries.endedAt, input.startedAt),
        ),
      ),
    )
    .limit(1);

  return Boolean(overlap);
}

function entryIntervalValues(
  entry: Pick<TimeEntryRow, "startedAt" | "endedAt">,
): Record<string, unknown> {
  return {
    startedAt: entry.startedAt.toISOString(),
    endedAt: entry.endedAt ? entry.endedAt.toISOString() : null,
  };
}

export interface CreateTimeAdjustmentInput {
  taskId: string;
  assignmentId: string;
  employeeId: string;
  entryId: string;
  actorId: string;
  mode: "request" | "direct_approved";
  newStartedAt: Date;
  newEndedAt: Date;
  reason: string;
}

export type CreateTimeAdjustmentOutcome =
  | { type: "ok"; adjustment: TimeAdjustmentRow }
  | { type: "not_found" }
  | { type: "time_entry_open" }
  | { type: "invalid_interval"; message: string }
  | { type: "overlap" }
  | { type: "adjustment_exists" };

export async function createTimeAdjustment(
  input: CreateTimeAdjustmentInput,
): Promise<CreateTimeAdjustmentOutcome> {
  return db.transaction(
    async (tx): Promise<CreateTimeAdjustmentOutcome> => {
      const locked = await lockEntryContext(tx, input);
      if (!locked) {
        return { type: "not_found" };
      }

      const previousEndedAt = locked.entry.endedAt;
      if (previousEndedAt === null) {
        return { type: "time_entry_open" };
      }

      const now = new Date();
      if (!isValidClosedInterval(input.newStartedAt, input.newEndedAt)) {
        return {
          type: "invalid_interval",
          message: "newEndedAt must be after newStartedAt",
        };
      }

      if (input.newEndedAt.getTime() > now.getTime()) {
        return {
          type: "invalid_interval",
          message: "Adjusted time entries cannot end in the future",
        };
      }

      if (
        await hasOverlap(tx, {
          employeeId: locked.employee.id,
          excludedEntryId: locked.entry.id,
          startedAt: input.newStartedAt,
          endedAt: input.newEndedAt,
        })
      ) {
        return { type: "overlap" };
      }

      if (input.mode === "request") {
        const [pending] = await tx
          .select({ id: timeAdjustments.id })
          .from(timeAdjustments)
          .where(
            and(
              eq(timeAdjustments.timeEntryId, locked.entry.id),
              eq(timeAdjustments.status, "pending"),
            ),
          )
          .limit(1);

        if (pending) {
          return { type: "adjustment_exists" };
        }

        const [created] = await tx
          .insert(timeAdjustments)
          .values({
            timeEntryId: locked.entry.id,
            requestedBy: input.actorId,
            reviewedBy: null,
            previousStartedAt: locked.entry.startedAt,
            previousEndedAt,
            newStartedAt: input.newStartedAt,
            newEndedAt: input.newEndedAt,
            reason: input.reason,
            status: "pending",
            reviewedAt: null,
            decisionNote: null,
            createdAt: now,
          })
          .returning();

        if (!created) {
          throw new Error("Failed to create time adjustment request");
        }

        const history: TaskHistoryEntry = {
          taskId: locked.task.id,
          assignmentId: locked.assignment.id,
          actorId: input.actorId,
          action: "time_adjustment_requested",
          previousValues: entryIntervalValues(locked.entry),
          newValues: timeAdjustmentSnapshot(created),
          reason: input.reason,
        };

        await insertTaskHistory(tx, [history]);

        await notifyTimeAdjustmentRequested(tx, {
          adjustmentId: created.id,
          taskCreatedBy: locked.task.createdBy,
          requestedBy: input.actorId,
          taskTitle: locked.task.title,
        });

        return { type: "ok", adjustment: created };
      }

      const [created] = await tx
        .insert(timeAdjustments)
        .values({
          timeEntryId: locked.entry.id,
          requestedBy: input.actorId,
          reviewedBy: input.actorId,
          previousStartedAt: locked.entry.startedAt,
          previousEndedAt,
          newStartedAt: input.newStartedAt,
          newEndedAt: input.newEndedAt,
          reason: input.reason,
          status: "approved",
          reviewedAt: now,
          decisionNote: null,
          createdAt: now,
        })
        .returning();

      if (!created) {
        throw new Error("Failed to create direct time adjustment");
      }

      const [updatedEntry] = await tx
        .update(timeEntries)
        .set({
          startedAt: input.newStartedAt,
          endedAt: input.newEndedAt,
          updatedAt: now,
        })
        .where(eq(timeEntries.id, locked.entry.id))
        .returning();

      if (!updatedEntry) {
        throw new Error("Failed to apply direct time adjustment");
      }

      const history: TaskHistoryEntry = {
        taskId: locked.task.id,
        assignmentId: locked.assignment.id,
        actorId: input.actorId,
        action: "time_adjustment_approved",
        previousValues: entryIntervalValues(locked.entry),
        newValues: {
          ...timeAdjustmentSnapshot(created),
          ...entryIntervalValues(updatedEntry),
        },
        reason: input.reason,
      };

      await insertTaskHistory(tx, [history]);

      await notifyTimeAdjustmentDecided(tx, {
        adjustmentId: created.id,
        recipientId: locked.employee.id,
        actorId: input.actorId,
        taskTitle: locked.task.title,
        status: "approved",
        decisionNote: null,
        direct: true,
      });

      return { type: "ok", adjustment: created };
    },
  );
}

export interface DecideTimeAdjustmentInput {
  taskId: string;
  assignmentId: string;
  employeeId: string;
  entryId: string;
  adjustmentId: string;
  actorId: string;
  status: "approved" | "rejected" | "withdrawn";
  decisionNote: string | null;
}

export type DecideTimeAdjustmentOutcome =
  | { type: "ok"; adjustment: TimeAdjustmentRow }
  | { type: "not_found" }
  | { type: "not_pending" }
  | { type: "stale" }
  | { type: "time_entry_open" }
  | { type: "invalid_interval"; message: string }
  | { type: "overlap" };

export async function decideTimeAdjustment(
  input: DecideTimeAdjustmentInput,
): Promise<DecideTimeAdjustmentOutcome> {
  return db.transaction(
    async (tx): Promise<DecideTimeAdjustmentOutcome> => {
      const locked = await lockEntryContext(tx, input);
      if (!locked) {
        return { type: "not_found" };
      }

      const [adjustment] = await tx
        .select()
        .from(timeAdjustments)
        .where(eq(timeAdjustments.id, input.adjustmentId))
        .for("update")
        .limit(1);

      if (!adjustment || adjustment.timeEntryId !== locked.entry.id) {
        return { type: "not_found" };
      }

      if (adjustment.status !== "pending") {
        return { type: "not_pending" };
      }

      const now = new Date();

      if (input.status === "withdrawn") {
        const [updated] = await tx
          .update(timeAdjustments)
          .set({
            status: "withdrawn",
            reviewedBy: null,
            reviewedAt: null,
            decisionNote: input.decisionNote,
          })
          .where(
            and(
              eq(timeAdjustments.id, adjustment.id),
              eq(timeAdjustments.status, "pending"),
            ),
          )
          .returning();

        if (!updated) {
          return { type: "not_pending" };
        }

        const history: TaskHistoryEntry = {
          taskId: locked.task.id,
          assignmentId: locked.assignment.id,
          actorId: input.actorId,
          action: "time_adjustment_withdrawn",
          previousValues: { status: "pending" },
          newValues: timeAdjustmentSnapshot(updated),
          reason: input.decisionNote,
        };

        await insertTaskHistory(tx, [history]);
        return { type: "ok", adjustment: updated };
      }

      if (input.status === "rejected") {
        const [updated] = await tx
          .update(timeAdjustments)
          .set({
            status: "rejected",
            reviewedBy: input.actorId,
            reviewedAt: now,
            decisionNote: input.decisionNote,
          })
          .where(
            and(
              eq(timeAdjustments.id, adjustment.id),
              eq(timeAdjustments.status, "pending"),
            ),
          )
          .returning();

        if (!updated) {
          return { type: "not_pending" };
        }

        const history: TaskHistoryEntry = {
          taskId: locked.task.id,
          assignmentId: locked.assignment.id,
          actorId: input.actorId,
          action: "time_adjustment_rejected",
          previousValues: { status: "pending" },
          newValues: timeAdjustmentSnapshot(updated),
          reason: input.decisionNote,
        };

        await insertTaskHistory(tx, [history]);

        await notifyTimeAdjustmentDecided(tx, {
          adjustmentId: updated.id,
          recipientId: adjustment.requestedBy,
          actorId: input.actorId,
          taskTitle: locked.task.title,
          status: "rejected",
          decisionNote: input.decisionNote,
        });

        return { type: "ok", adjustment: updated };
      }

      const previousEndedAt = locked.entry.endedAt;
      if (
        locked.entry.startedAt.getTime() !==
          adjustment.previousStartedAt.getTime() ||
        previousEndedAt === null ||
        adjustment.previousEndedAt === null ||
        previousEndedAt.getTime() !==
          adjustment.previousEndedAt.getTime()
      ) {
        return { type: "stale" };
      }

      const newEndedAt = adjustment.newEndedAt;
      if (
        newEndedAt === null ||
        !isValidClosedInterval(adjustment.newStartedAt, newEndedAt)
      ) {
        return {
          type: "invalid_interval",
          message: "newEndedAt must be after newStartedAt",
        };
      }

      if (newEndedAt.getTime() > now.getTime()) {
        return {
          type: "invalid_interval",
          message: "Adjusted time entries cannot end in the future",
        };
      }

      if (
        await hasOverlap(tx, {
          employeeId: locked.employee.id,
          excludedEntryId: locked.entry.id,
          startedAt: adjustment.newStartedAt,
          endedAt: newEndedAt,
        })
      ) {
        return { type: "overlap" };
      }

      const [updatedAdjustment] = await tx
        .update(timeAdjustments)
        .set({
          status: "approved",
          reviewedBy: input.actorId,
          reviewedAt: now,
          decisionNote: input.decisionNote,
        })
        .where(
          and(
            eq(timeAdjustments.id, adjustment.id),
            eq(timeAdjustments.status, "pending"),
          ),
        )
        .returning();

      if (!updatedAdjustment) {
        return { type: "not_pending" };
      }

      const [updatedEntry] = await tx
        .update(timeEntries)
        .set({
          startedAt: adjustment.newStartedAt,
          endedAt: newEndedAt,
          updatedAt: now,
        })
        .where(eq(timeEntries.id, locked.entry.id))
        .returning();

      if (!updatedEntry) {
        throw new Error("Failed to apply time adjustment");
      }

      const history: TaskHistoryEntry = {
        taskId: locked.task.id,
        assignmentId: locked.assignment.id,
        actorId: input.actorId,
        action: "time_adjustment_approved",
        previousValues: entryIntervalValues(locked.entry),
        newValues: {
          ...timeAdjustmentSnapshot(updatedAdjustment),
          ...entryIntervalValues(updatedEntry),
        },
        reason: input.decisionNote,
      };

      await insertTaskHistory(tx, [history]);

      await notifyTimeAdjustmentDecided(tx, {
        adjustmentId: updatedAdjustment.id,
        recipientId: adjustment.requestedBy,
        actorId: input.actorId,
        taskTitle: locked.task.title,
        status: "approved",
        decisionNote: input.decisionNote,
      });

      return { type: "ok", adjustment: updatedAdjustment };
    },
  );
}
