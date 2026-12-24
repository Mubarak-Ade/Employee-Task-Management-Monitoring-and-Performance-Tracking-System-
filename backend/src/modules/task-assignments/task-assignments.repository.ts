import { and, eq, inArray } from "drizzle-orm";
import { db } from "../../db/index.js";
import { taskAssignments, tasks } from "../../db/schema/index.js";
import type { AssignmentType } from "../../db/schema/enums.js";
import {
  ACTIVE_ASSIGNMENT_STATUSES,
  isActiveAssignmentStatus,
} from "./task-assignment-rules.js";
import { closeOpenTimersForAssignments } from "../time-tracking/open-timer-lifecycle.js";
import { hasPendingTaskReport } from "../task-reports/task-reports.repository.js";
import {
  notifyAssignmentCancelled,
  notifyAssignmentReassignedAway,
  notifyTaskAssigned,
} from "../notifications/notification-events.js";
import {
  insertTaskHistory,
  type TaskHistoryEntry,
} from "../tasks/task-history.repository.js";
import { assignmentSnapshot } from "../tasks/task-snapshots.js";
import type {
  CreateTaskAssignmentRecord,
  TaskAssignmentRow,
} from "../tasks/tasks.repository.js";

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

    const [task] = await tx
      .select({ title: tasks.title })
      .from(tasks)
      .where(eq(tasks.id, taskId))
      .limit(1);

    if (task) {
      for (const assignment of created) {
        await notifyTaskAssigned(tx, {
          assignmentId: assignment.id,
          employeeId: assignment.employeeId,
          taskTitle: task.title,
        });
      }
    }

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

    await closeOpenTimersForAssignments(tx, [updated.id], now);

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

    const [task] = await tx
      .select({ title: tasks.title })
      .from(tasks)
      .where(eq(tasks.id, source.taskId))
      .limit(1);

    if (task) {
      await notifyAssignmentCancelled(tx, {
        assignmentId: updated.id,
        employeeId: updated.employeeId,
        taskTitle: task.title,
        reason,
      });
    }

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

export type ReassignAssignmentOutcome =
  | { type: "ok"; assignment: TaskAssignmentRow }
  | { type: "task_not_active" }
  | { type: "assignment_not_active" }
  | { type: "report_pending" };

export async function reassignAssignment(
  source: TaskAssignmentRow,
  replacement: ReassignAssignmentRecords,
  actorId: string,
  reason: string,
): Promise<ReassignAssignmentOutcome> {
  return db.transaction(async (tx): Promise<ReassignAssignmentOutcome> => {
    const now = new Date();

    const [task] = await tx
      .select({
        id: tasks.id,
        title: tasks.title,
        status: tasks.status,
      })
      .from(tasks)
      .where(eq(tasks.id, source.taskId))
      .for("update")
      .limit(1);

    if (!task || task.status !== "active") {
      return { type: "task_not_active" };
    }

    const [current] = await tx
      .select()
      .from(taskAssignments)
      .where(eq(taskAssignments.id, source.id))
      .for("update")
      .limit(1);

    if (!current || !isActiveAssignmentStatus(current.status)) {
      return { type: "assignment_not_active" };
    }

    if (await hasPendingTaskReport(tx, current.id)) {
      return { type: "report_pending" };
    }

    const [closed] = await tx
      .update(taskAssignments)
      .set({ status: "cancelled", updatedAt: now })
      .where(eq(taskAssignments.id, current.id))
      .returning();

    if (!closed) {
      return { type: "assignment_not_active" };
    }

    await closeOpenTimersForAssignments(tx, [closed.id], now);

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
        assignmentId: current.id,
        actorId,
        action: "assignment_reassigned",
        previousValues: assignmentSnapshot(current),
        newValues: {
          ...assignmentSnapshot(created),
          replacedAssignmentId: current.id,
        },
        reason,
      },
    ]);

    await notifyTaskAssigned(tx, {
      assignmentId: created.id,
      employeeId: created.employeeId,
      taskTitle: task.title,
      reassigned: true,
    });

    if (current.employeeId !== created.employeeId) {
      await notifyAssignmentReassignedAway(tx, {
        assignmentId: current.id,
        employeeId: current.employeeId,
        taskTitle: task.title,
      });
    }

    return { type: "ok", assignment: created };
  });
}
