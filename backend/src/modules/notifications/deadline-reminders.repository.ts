import { and, asc, eq, inArray, lte } from "drizzle-orm";
import { db } from "../../db/index.js";
import {
  taskAssignments,
  tasks,
} from "../../db/schema/index.js";

export interface DeadlineReminderCandidate {
  assignmentId: string;
  employeeId: string;
  taskTitle: string;
  deadline: Date;
}

export async function findDeadlineReminderCandidates(
  leadCutoff: Date,
): Promise<DeadlineReminderCandidate[]> {
  return db
    .select({
      assignmentId: taskAssignments.id,
      employeeId: taskAssignments.employeeId,
      taskTitle: tasks.title,
      deadline: tasks.currentDeadline,
    })
    .from(taskAssignments)
    .innerJoin(tasks, eq(taskAssignments.taskId, tasks.id))
    .where(
      and(
        eq(tasks.status, "active"),
        inArray(taskAssignments.status, [
          "assigned",
          "in_progress",
          "paused",
        ]),
        lte(tasks.currentDeadline, leadCutoff),
      ),
    )
    .orderBy(asc(tasks.currentDeadline), asc(taskAssignments.id));
}
