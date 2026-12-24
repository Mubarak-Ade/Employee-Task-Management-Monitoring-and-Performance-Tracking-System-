import { and, eq, inArray, isNull } from "drizzle-orm";
import { db } from "../../db/index.js";
import { timeEntries } from "../../db/schema/index.js";

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];
export type TimeEntryRow = typeof timeEntries.$inferSelect;

function closeAt(now: Date, startedAt: Date): Date {
  return now.getTime() > startedAt.getTime()
    ? now
    : new Date(startedAt.getTime() + 1);
}

export async function closeOpenTimersForAssignments(
  tx: Transaction,
  assignmentIds: string[],
  now: Date,
): Promise<TimeEntryRow[]> {
  if (assignmentIds.length === 0) {
    return [];
  }

  const openTimers = await tx
    .select()
    .from(timeEntries)
    .where(
      and(
        inArray(timeEntries.assignmentId, assignmentIds),
        isNull(timeEntries.endedAt),
      ),
    )
    .for("update");

  const closed: TimeEntryRow[] = [];

  for (const timer of openTimers) {
    const [updated] = await tx
      .update(timeEntries)
      .set({
        endedAt: closeAt(now, timer.startedAt),
        updatedAt: now,
      })
      .where(and(eq(timeEntries.id, timer.id), isNull(timeEntries.endedAt)))
      .returning();

    if (updated) {
      closed.push(updated);
    }
  }

  return closed;
}
