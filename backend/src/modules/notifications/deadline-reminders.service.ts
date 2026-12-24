import { db } from "../../db/index.js";
import { env } from "../../app/config/env.js";
import { notifyDeadlineReminder } from "./notification-events.js";
import { findDeadlineReminderCandidates } from "./deadline-reminders.repository.js";

export interface ProcessDeadlineRemindersOptions {
  now?: Date;
  hoursBefore?: number;
}

export interface ProcessDeadlineRemindersResult {
  checked: number;
  notified: number;
}

export async function processDeadlineReminders(
  options: ProcessDeadlineRemindersOptions = {},
): Promise<ProcessDeadlineRemindersResult> {
  const now = options.now ?? new Date();
  const hoursBefore = options.hoursBefore ?? env.DEADLINE_REMINDER_HOURS_BEFORE;
  const leadCutoff = new Date(now.getTime() + hoursBefore * 60 * 60 * 1000);
  const candidates = await findDeadlineReminderCandidates(leadCutoff);

  let notified = 0;
  if (candidates.length === 0) {
    return { checked: 0, notified: 0 };
  }

  await db.transaction(async (tx) => {
    for (const candidate of candidates) {
      const overdue = candidate.deadline.getTime() <= now.getTime();
      const kind = overdue ? "overdue" : `upcoming_${hoursBefore}h`;
      const dedupeKey = `deadline:${candidate.assignmentId}:${candidate.deadline.toISOString()}:${kind}`;

      const inserted = await notifyDeadlineReminder(tx, {
        assignmentId: candidate.assignmentId,
        employeeId: candidate.employeeId,
        taskTitle: candidate.taskTitle,
        deadline: candidate.deadline,
        overdue,
        dedupeKey,
      });
      notified += inserted.length;
    }
  });

  return { checked: candidates.length, notified };
}
