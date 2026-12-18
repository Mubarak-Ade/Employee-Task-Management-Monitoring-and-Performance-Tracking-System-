import { and, eq, inArray } from "drizzle-orm";
import { db } from "../../db/index.js";
import { taskAssignments } from "../../db/schema/index.js";
import type { AssignmentType } from "../../db/schema/enums.js";
import { ACTIVE_ASSIGNMENT_STATUSES } from "./task-assignment-rules.js";
import {
  insertTaskHistory,
  type TaskHistoryEntry,
} from "./task-history.repository.js";
import { assignmentSnapshot } from "./task-snapshots.js";
import type {
  CreateTaskAssignmentRecord,
  TaskAssignmentRow,
} from "./tasks.repository.js";

export type UpdateAssignmentRecord = Partial<
  Pick<
    TaskAssignmentRow,
    "responsibilityTitle" | "responsibilityDescription" | "assignmentType"
  >
>;

export async function addAssignments(
  taskId: string,
  assignments: CreateTaskAssignmentRecord[],
  actorId: string,
): Promise<TaskAssignmentRow[]> {
  return db.transaction(async (tx) => {
    const created = await tx
      .insert(taskAssignments)
      .values(
        assignments.map((assignment) => ({
          ...assignment,
          taskId,
          status: "assigned" as const,
        })),
      )
      .returning();

    await insertTaskHistory(
      tx,
      created.map((assignment) => ({
        taskId,
        assignmentId: assignment.id,
        actorId,
        action: "employee_assigned",
        previousValues: null,
        newValues: assignmentSnapshot(assignment),
        reason: null,
      })),
    );

    return created;
  });
}

export async function updateAssignmentWithHistory(
  id: string,
  changes: UpdateAssignmentRecord,
  history: TaskHistoryEntry[],
): Promise<TaskAssignmentRow | null> {
  return db.transaction(async (tx) => {
    const [updated] = await tx
      .update(taskAssignments)
      .set({ ...changes, updatedAt: new Date() })
      .where(
        and(
          eq(taskAssignments.id, id),
          inArray(taskAssignments.status, [...ACTIVE_ASSIGNMENT_STATUSES]),
        ),
      )
      .returning();

    if (!updated) {
      return null;
    }

    await insertTaskHistory(tx, history);
    return updated;
  });
}

export async function cancelAssignment(
  source: TaskAssignmentRow,
  actorId: string,
  reason: string,
): Promise<TaskAssignmentRow | null> {
  return db.transaction(async (tx) => {
    const now = new Date();
    const [updated] = await tx
      .update(taskAssignments)
      .set({ status: "cancelled", updatedAt: now })
      .where(
        and(
          eq(taskAssignments.id, source.id),
          inArray(taskAssignments.status, [...ACTIVE_ASSIGNMENT_STATUSES]),
        ),
      )
      .returning();

    if (!updated) {
      return null;
    }

    await insertTaskHistory(tx, [
      {
        taskId: source.taskId,
        assignmentId: source.id,
        actorId,
        action: "assignment_cancelled",
        previousValues: assignmentSnapshot(source),
        newValues: assignmentSnapshot(updated),
        reason,
      },
    ]);

    return updated;
  });
}

export interface ReassignAssignmentRecords {
  employeeId: string;
  assignedBy: string;
  responsibilityTitle: string | null;
  responsibilityDescription: string | null;
  assignmentType: AssignmentType;
}

export async function reassignAssignment(
  source: TaskAssignmentRow,
  replacement: ReassignAssignmentRecords,
  actorId: string,
  reason: string,
): Promise<TaskAssignmentRow | null> {
  return db.transaction(async (tx) => {
    const now = new Date();

    const [closed] = await tx
      .update(taskAssignments)
      .set({ status: "cancelled", updatedAt: now })
      .where(
        and(
          eq(taskAssignments.id, source.id),
          inArray(taskAssignments.status, [...ACTIVE_ASSIGNMENT_STATUSES]),
        ),
      )
      .returning();

    if (!closed) {
      return null;
    }

    const [created] = await tx
      .insert(taskAssignments)
      .values({
        ...replacement,
        taskId: source.taskId,
        status: "assigned",
        assignedAt: now,
      })
      .returning();

    if (!created) {
      throw new Error("Failed to create replacement assignment");
    }

    await insertTaskHistory(tx, [
      {
        taskId: source.taskId,
        assignmentId: source.id,
        actorId,
        action: "assignment_reassigned",
        previousValues: assignmentSnapshot(source),
        newValues: {
          ...assignmentSnapshot(created),
          replacedAssignmentId: source.id,
        },
        reason,
      },
    ]);

    return created;
  });
}
