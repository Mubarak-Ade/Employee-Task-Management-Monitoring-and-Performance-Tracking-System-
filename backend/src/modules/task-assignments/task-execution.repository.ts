import { and, eq, isNull } from "drizzle-orm";
import { db } from "../../db/index.js";
import type { AssignmentStatus } from "../../db/schema/enums.js";
import {
  taskAssignments,
  tasks,
  timeEntries,
  users,
} from "../../db/schema/index.js";
import { getUniqueViolationConstraint } from "../../shared/utils/postgres-errors.js";
import { hasPendingTaskReport } from "../task-reports/task-reports.repository.js";
import {
  insertTaskHistory,
  type TaskHistoryEntry,
} from "../tasks/task-history.repository.js";
import { assignmentSnapshot, toIso } from "../tasks/task-snapshots.js";
import type { TaskAssignmentRow } from "../tasks/tasks.repository.js";

export type AssignmentExecutionAction = "start" | "pause" | "resume";
type TimeEntryRow = typeof timeEntries.$inferSelect;

export type AssignmentTransitionOutcome =
  | { type: "ok"; assignment: TaskAssignmentRow }
  | { type: "not_found" }
  | { type: "task_not_active" }
  | { type: "invalid_transition"; actualStatus: AssignmentStatus }
  | { type: "active_timer" }
  | { type: "report_pending" };

export interface ExecuteAssignmentTransitionInput {
  assignmentId: string;
  actorId: string;
  action: AssignmentExecutionAction;
}

export interface UpdateAssignmentProgressInput {
  assignmentId: string;
  actorId: string;
  progressPercent: number;
  note?: string;
}

export type AssignmentProgressOutcome =
  | { type: "ok"; assignment: TaskAssignmentRow }
  | { type: "not_found" }
  | { type: "task_not_active" }
  | { type: "invalid_transition"; actualStatus: AssignmentStatus }
  | { type: "report_pending" };

function expectedStatusForAction(
  action: AssignmentExecutionAction,
): AssignmentStatus {
  if (action === "start") {
    return "assigned";
  }
  if (action === "pause") {
    return "in_progress";
  }
  return "paused";
}

export async function executeAssignmentTransition(
  input: ExecuteAssignmentTransitionInput,
): Promise<AssignmentTransitionOutcome> {
  const expectedStatus = expectedStatusForAction(input.action);

  try {
    return await db.transaction(
      async (tx): Promise<AssignmentTransitionOutcome> => {
        const [reference] = await tx
          .select({ taskId: taskAssignments.taskId })
          .from(taskAssignments)
          .where(eq(taskAssignments.id, input.assignmentId))
          .limit(1);

        if (!reference) {
          return { type: "not_found" };
        }

        // Lock order is task -> assignment -> employee to stay consistent
        // with cancellation and timer serialization paths.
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

        if (await hasPendingTaskReport(tx, assignment.id)) {
          return { type: "report_pending" };
        }

        if (assignment.status !== expectedStatus) {
          return {
            type: "invalid_transition",
            actualStatus: assignment.status,
          };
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

        if (input.action === "pause") {
          const [openTimer] = await tx
            .select()
            .from(timeEntries)
            .where(
              and(
                eq(timeEntries.assignmentId, assignment.id),
                isNull(timeEntries.endedAt),
              ),
            )
            .for("update")
            .limit(1);

          let closedTimer: TimeEntryRow | null = null;

          if (openTimer) {
            const endedAt =
              now.getTime() > openTimer.startedAt.getTime()
                ? now
                : new Date(openTimer.startedAt.getTime() + 1);

            const [closed] = await tx
              .update(timeEntries)
              .set({ endedAt, updatedAt: now })
              .where(
                and(
                  eq(timeEntries.id, openTimer.id),
                  isNull(timeEntries.endedAt),
                ),
              )
              .returning();

            closedTimer = closed ?? null;
          }

          const [updated] = await tx
            .update(taskAssignments)
            .set({ status: "paused", updatedAt: now })
            .where(
              and(
                eq(taskAssignments.id, assignment.id),
                eq(taskAssignments.status, "in_progress"),
              ),
            )
            .returning();

          if (!updated) {
            throw new Error("Failed to pause assignment");
          }

          await insertTaskHistory(tx, [
            {
              taskId: task.id,
              assignmentId: assignment.id,
              actorId: input.actorId,
              action: "assignment_paused",
              previousValues: assignmentSnapshot(assignment),
              newValues: {
                ...assignmentSnapshot(updated),
                timerId: closedTimer?.id ?? null,
                timerStartedAt: toIso(closedTimer?.startedAt ?? null),
                timerEndedAt: toIso(closedTimer?.endedAt ?? null),
              },
              reason: null,
            },
          ]);

          return { type: "ok", assignment: updated };
        }

        const [openTimer] = await tx
          .select({ id: timeEntries.id })
          .from(timeEntries)
          .where(
            and(
              eq(timeEntries.employeeId, assignment.employeeId),
              isNull(timeEntries.endedAt),
            ),
          )
          .limit(1);

        if (openTimer) {
          return { type: "active_timer" };
        }

        let taskStarted = false;

        if (input.action === "start") {
          const [startedTask] = await tx
            .update(tasks)
            .set({ startedAt: now, updatedAt: now })
            .where(and(eq(tasks.id, task.id), isNull(tasks.startedAt)))
            .returning({ id: tasks.id });

          taskStarted = Boolean(startedTask);
        }

        const [updated] = await tx
          .update(taskAssignments)
          .set({
            status: "in_progress",
            startedAt:
              input.action === "start"
                ? (assignment.startedAt ?? now)
                : assignment.startedAt,
            updatedAt: now,
          })
          .where(
            and(
              eq(taskAssignments.id, assignment.id),
              eq(taskAssignments.status, expectedStatus),
            ),
          )
          .returning();

        if (!updated) {
          throw new Error("Failed to start or resume assignment");
        }

        const [timer] = await tx
          .insert(timeEntries)
          .values({
            assignmentId: assignment.id,
            employeeId: assignment.employeeId,
            startedAt: now,
            endedAt: null,
            source: "timer",
          })
          .returning();

        if (!timer) {
          throw new Error("Failed to create assignment timer");
        }

        const history: TaskHistoryEntry[] = [];

        if (taskStarted) {
          history.push({
            taskId: task.id,
            assignmentId: null,
            actorId: input.actorId,
            action: "task_started",
            previousValues: { startedAt: null },
            newValues: { startedAt: now.toISOString() },
            reason: null,
          });
        }

        history.push({
          taskId: task.id,
          assignmentId: assignment.id,
          actorId: input.actorId,
          action:
            input.action === "start"
              ? "assignment_started"
              : "assignment_resumed",
          previousValues: assignmentSnapshot(assignment),
          newValues: {
            ...assignmentSnapshot(updated),
            timerId: timer.id,
            timerStartedAt: timer.startedAt.toISOString(),
          },
          reason: null,
        });

        await insertTaskHistory(tx, history);

        return { type: "ok", assignment: updated };
      },
    );
  } catch (err) {
    if (
      getUniqueViolationConstraint(err) === "time_entries_open_employee_idx"
    ) {
      return { type: "active_timer" };
    }
    throw err;
  }
}

export async function updateAssignmentProgress(
  input: UpdateAssignmentProgressInput,
): Promise<AssignmentProgressOutcome> {
  return db.transaction(
    async (tx): Promise<AssignmentProgressOutcome> => {
      const [reference] = await tx
        .select({ taskId: taskAssignments.taskId })
        .from(taskAssignments)
        .where(eq(taskAssignments.id, input.assignmentId))
        .limit(1);

      if (!reference) {
        return { type: "not_found" };
      }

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

      if (await hasPendingTaskReport(tx, assignment.id)) {
        return { type: "report_pending" };
      }

      if (assignment.status !== "in_progress") {
        return {
          type: "invalid_transition",
          actualStatus: assignment.status,
        };
      }

      const now = new Date();
      const [updated] = await tx
        .update(taskAssignments)
        .set({
          progressPercent: input.progressPercent,
          updatedAt: now,
        })
        .where(
          and(
            eq(taskAssignments.id, assignment.id),
            eq(taskAssignments.status, "in_progress"),
          ),
        )
        .returning();

      if (!updated) {
        throw new Error("Failed to update assignment progress");
      }

      const newValues: Record<string, unknown> = {
        progressPercent: input.progressPercent,
      };
      if (input.note !== undefined) {
        newValues.note = input.note;
      }

      await insertTaskHistory(tx, [
        {
          taskId: task.id,
          assignmentId: assignment.id,
          actorId: input.actorId,
          action: "assignment_progress_updated",
          previousValues: { progressPercent: assignment.progressPercent },
          newValues,
          reason: null,
        },
      ]);

      return { type: "ok", assignment: updated };
    },
  );
}
