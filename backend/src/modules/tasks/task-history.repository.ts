import { asc, eq } from "drizzle-orm";
import { db } from "../../db/index.js";
import { taskHistory, users } from "../../db/schema/index.js";

export type TaskHistoryRow = typeof taskHistory.$inferSelect;

export interface TaskHistoryEntry {
  taskId: string;
  assignmentId: string | null;
  actorId: string;
  action: string;
  previousValues: Record<string, unknown> | null;
  newValues: Record<string, unknown> | null;
  reason: string | null;
}

export interface TaskHistoryView extends TaskHistoryRow {
  actor: {
    id: string;
    firstName: string;
    lastName: string;
    email: string;
  };
}

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

export async function insertTaskHistory(
  tx: Transaction,
  entries: TaskHistoryEntry[],
): Promise<void> {
  if (entries.length === 0) {
    return;
  }

  await tx.insert(taskHistory).values(entries);
}

export async function listTaskHistory(
  taskId: string,
): Promise<TaskHistoryView[]> {
  return db
    .select({
      id: taskHistory.id,
      taskId: taskHistory.taskId,
      assignmentId: taskHistory.assignmentId,
      actorId: taskHistory.actorId,
      action: taskHistory.action,
      previousValues: taskHistory.previousValues,
      newValues: taskHistory.newValues,
      reason: taskHistory.reason,
      createdAt: taskHistory.createdAt,
      actor: {
        id: users.id,
        firstName: users.firstName,
        lastName: users.lastName,
        email: users.email,
      },
    })
    .from(taskHistory)
    .innerJoin(users, eq(taskHistory.actorId, users.id))
    .where(eq(taskHistory.taskId, taskId))
    .orderBy(asc(taskHistory.createdAt), asc(taskHistory.id));
}
