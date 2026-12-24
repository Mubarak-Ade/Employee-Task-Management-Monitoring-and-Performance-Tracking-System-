import {
  and,
  asc,
  desc,
  eq,
  ilike,
  inArray,
  or,
  sql,
  type SQL,
} from "drizzle-orm";
import { db } from "../../db/index.js";
import type {
  AssignmentStatus,
  AssignmentType,
  ResponsibilityMode,
  TaskPriority,
  TaskStatus,
} from "../../db/schema/enums.js";
import { taskAssignments, tasks, users } from "../../db/schema/index.js";
import { ACTIVE_ASSIGNMENT_STATUSES } from "../task-assignments/task-assignment-rules.js";
import { closeOpenTimersForAssignments } from "../time-tracking/open-timer-lifecycle.js";
import {
  notifyAssignmentCancelled,
  notifyTaskAssigned,
  notifyTaskDeadlineChanged,
} from "../notifications/notification-events.js";
import {
  insertTaskHistory,
  type TaskHistoryEntry,
} from "./task-history.repository.js";
import { assignmentSnapshot, taskSnapshot } from "./task-snapshots.js";

export type TaskRow = typeof tasks.$inferSelect;
export type TaskAssignmentRow = typeof taskAssignments.$inferSelect;

export interface TaskAssignmentEmployee {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
}

export interface TaskAssignmentView {
  id: string;
  taskId: string;
  employeeId: string;
  assignedBy: string;
  responsibilityTitle: string | null;
  responsibilityDescription: string | null;
  assignmentType: AssignmentType;
  status: AssignmentStatus;
  progressPercent: number;
  assignedAt: Date;
  startedAt: Date | null;
  completedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  employee: TaskAssignmentEmployee;
}

export type TaskWithAssignments = TaskRow & {
  assignments: TaskAssignmentView[];
};

export type TaskViewScope =
  | { type: "all" }
  | { type: "managed"; userId: string }
  | { type: "assigned"; userId: string };

export interface ListTasksFilters {
  scope: TaskViewScope;
  status?: TaskStatus;
  priority?: TaskPriority;
  search?: string;
  page: number;
  limit: number;
}

export interface CreateTaskRecord {
  title: string;
  description: string;
  createdBy: string;
  priority: TaskPriority;
  responsibilityMode: ResponsibilityMode;
  originalDeadline: Date;
  currentDeadline: Date;
  clientReference: string | null;
  shipmentReference: string | null;
  containerNumber: string | null;
  warehouseReference: string | null;
}

export interface CreateTaskAssignmentRecord {
  employeeId: string;
  assignedBy: string;
  responsibilityTitle: string | null;
  responsibilityDescription: string | null;
  assignmentType: AssignmentType;
}

export interface CreateTaskWithAssignmentsInput {
  task: CreateTaskRecord;
  assignments: CreateTaskAssignmentRecord[];
}

export type UpdateTaskRecord = Partial<
  Pick<
    TaskRow,
    | "title"
    | "description"
    | "priority"
    | "currentDeadline"
    | "clientReference"
    | "shipmentReference"
    | "containerNumber"
    | "warehouseReference"
  >
>;

export interface UpdateTaskInput {
  changes: UpdateTaskRecord;
  history: TaskHistoryEntry[];
}

const taskAssignmentViewSelection = {
  id: taskAssignments.id,
  taskId: taskAssignments.taskId,
  employeeId: taskAssignments.employeeId,
  assignedBy: taskAssignments.assignedBy,
  responsibilityTitle: taskAssignments.responsibilityTitle,
  responsibilityDescription: taskAssignments.responsibilityDescription,
  assignmentType: taskAssignments.assignmentType,
  status: taskAssignments.status,
  progressPercent: taskAssignments.progressPercent,
  assignedAt: taskAssignments.assignedAt,
  startedAt: taskAssignments.startedAt,
  completedAt: taskAssignments.completedAt,
  createdAt: taskAssignments.createdAt,
  updatedAt: taskAssignments.updatedAt,
  employee: {
    id: users.id,
    firstName: users.firstName,
    lastName: users.lastName,
    email: users.email,
  },
} as const;

function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, "\\$&");
}

export function toAssignmentView(
  assignment: TaskAssignmentRow,
  employee: TaskAssignmentEmployee,
): TaskAssignmentView {
  return {
    ...assignment,
    employee: {
      id: employee.id,
      firstName: employee.firstName,
      lastName: employee.lastName,
      email: employee.email,
    },
  };
}

export async function listTasks(
  filters: ListTasksFilters,
): Promise<{ tasks: TaskRow[]; total: number }> {
  const conditions: SQL[] = [];

  if (filters.scope.type === "managed") {
    conditions.push(eq(tasks.createdBy, filters.scope.userId));
  } else if (filters.scope.type === "assigned") {
    conditions.push(
      inArray(
        tasks.id,
        db
          .select({ taskId: taskAssignments.taskId })
          .from(taskAssignments)
          .where(eq(taskAssignments.employeeId, filters.scope.userId)),
      ),
    );
  }

  if (filters.status !== undefined) {
    conditions.push(eq(tasks.status, filters.status));
  }

  if (filters.priority !== undefined) {
    conditions.push(eq(tasks.priority, filters.priority));
  }

  if (filters.search !== undefined) {
    const pattern = `%${escapeLike(filters.search)}%`;
    const searchCondition = or(
      ilike(tasks.title, pattern),
      ilike(tasks.description, pattern),
    );
    if (searchCondition) {
      conditions.push(searchCondition);
    }
  }

  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

  const [countRow] = await db
    .select({ total: sql<number>`cast(count(*) as int)` })
    .from(tasks)
    .where(whereClause);

  const rows = await db
    .select()
    .from(tasks)
    .where(whereClause)
    .orderBy(desc(tasks.createdAt), desc(tasks.id))
    .limit(filters.limit)
    .offset((filters.page - 1) * filters.limit);

  return { tasks: rows, total: countRow?.total ?? 0 };
}

export async function findTaskById(id: string): Promise<TaskRow | undefined> {
  const rows = await db.select().from(tasks).where(eq(tasks.id, id)).limit(1);
  return rows[0];
}

export async function findAssignmentsByTaskIds(
  taskIds: string[],
): Promise<TaskAssignmentView[]> {
  if (taskIds.length === 0) {
    return [];
  }

  return db
    .select(taskAssignmentViewSelection)
    .from(taskAssignments)
    .innerJoin(users, eq(taskAssignments.employeeId, users.id))
    .where(inArray(taskAssignments.taskId, taskIds))
    .orderBy(asc(taskAssignments.createdAt), asc(taskAssignments.id));
}

export async function findAssignmentsByTaskId(
  taskId: string,
): Promise<TaskAssignmentView[]> {
  return findAssignmentsByTaskIds([taskId]);
}

export async function findAssignmentById(
  id: string,
): Promise<TaskAssignmentRow | undefined> {
  const rows = await db
    .select()
    .from(taskAssignments)
    .where(eq(taskAssignments.id, id))
    .limit(1);
  return rows[0];
}

export async function findAssignmentViewById(
  id: string,
): Promise<TaskAssignmentView | undefined> {
  const rows = await db
    .select(taskAssignmentViewSelection)
    .from(taskAssignments)
    .innerJoin(users, eq(taskAssignments.employeeId, users.id))
    .where(eq(taskAssignments.id, id))
    .limit(1);
  return rows[0];
}

export async function createTaskWithAssignments(
  input: CreateTaskWithAssignmentsInput,
): Promise<{ task: TaskRow; assignments: TaskAssignmentRow[] }> {
  return db.transaction(async (tx) => {
    const [task] = await tx
      .insert(tasks)
      .values({
        ...input.task,
        status: "active",
      })
      .returning();

    if (!task) {
      throw new Error("Failed to create task");
    }

    const assignments = await tx
      .insert(taskAssignments)
      .values(
        input.assignments.map((assignment) => ({
          ...assignment,
          taskId: task.id,
          status: "assigned" as const,
        })),
      )
      .returning();

    const history: TaskHistoryEntry[] = [
      {
        taskId: task.id,
        assignmentId: null,
        actorId: task.createdBy,
        action: "task_created",
        previousValues: null,
        newValues: taskSnapshot(task),
        reason: null,
      },
      ...assignments.map((assignment) => ({
        taskId: task.id,
        assignmentId: assignment.id,
        actorId: task.createdBy,
        action: "employee_assigned",
        previousValues: null,
        newValues: assignmentSnapshot(assignment),
        reason: null,
      })),
    ];

    await insertTaskHistory(tx, history);

    for (const assignment of assignments) {
      await notifyTaskAssigned(tx, {
        assignmentId: assignment.id,
        employeeId: assignment.employeeId,
        taskTitle: task.title,
      });
    }

    return { task, assignments };
  });
}

export async function updateTask(
  id: string,
  input: UpdateTaskInput,
): Promise<TaskRow | undefined> {
  return db.transaction(async (tx) => {
    const [updated] = await tx
      .update(tasks)
      .set({ ...input.changes, updatedAt: new Date() })
      .where(and(eq(tasks.id, id), eq(tasks.status, "active")))
      .returning();

    if (!updated) {
      return undefined;
    }

    await insertTaskHistory(tx, input.history);

    if (input.history.some((entry) => entry.action === "deadline_extended")) {
      const activeAssignments = await tx
        .select({
          id: taskAssignments.id,
          employeeId: taskAssignments.employeeId,
        })
        .from(taskAssignments)
        .where(
          and(
            eq(taskAssignments.taskId, updated.id),
            inArray(taskAssignments.status, [...ACTIVE_ASSIGNMENT_STATUSES]),
          ),
        );

      for (const assignment of activeAssignments) {
        await notifyTaskDeadlineChanged(tx, {
          assignmentId: assignment.id,
          employeeId: assignment.employeeId,
          taskTitle: updated.title,
          deadline: updated.currentDeadline,
        });
      }
    }

    return updated;
  });
}

export async function cancelTask(
  id: string,
  actorId: string,
  reason: string,
): Promise<TaskRow | null> {
  return db.transaction(async (tx) => {
    const now = new Date();

    const [updated] = await tx
      .update(tasks)
      .set({
        status: "cancelled",
        cancelledAt: now,
        cancellationReason: reason,
        updatedAt: now,
      })
      .where(and(eq(tasks.id, id), eq(tasks.status, "active")))
      .returning();

    if (!updated) {
      return null;
    }

    const activeAssignments = await tx
      .select()
      .from(taskAssignments)
      .where(
        and(
          eq(taskAssignments.taskId, id),
          inArray(taskAssignments.status, [...ACTIVE_ASSIGNMENT_STATUSES]),
        ),
      );

    if (activeAssignments.length > 0) {
      await closeOpenTimersForAssignments(
        tx,
        activeAssignments.map((assignment) => assignment.id),
        now,
      );

      await tx
        .update(taskAssignments)
        .set({ status: "cancelled", updatedAt: now })
        .where(
          inArray(
            taskAssignments.id,
            activeAssignments.map((assignment) => assignment.id),
          ),
        );
    }

    const history: TaskHistoryEntry[] = [
      {
        taskId: updated.id,
        assignmentId: null,
        actorId,
        action: "task_cancelled",
        previousValues: { status: "active" },
        newValues: {
          status: "cancelled",
          cancelledAt: now.toISOString(),
          cancellationReason: reason,
        },
        reason,
      },
      ...activeAssignments.map((assignment) => ({
        taskId: updated.id,
        assignmentId: assignment.id,
        actorId,
        action: "assignment_cancelled",
        previousValues: assignmentSnapshot(assignment),
        newValues: {
          ...assignmentSnapshot({ ...assignment, status: "cancelled" }),
          status: "cancelled",
        },
        reason,
      })),
    ];

    await insertTaskHistory(tx, history);

    for (const assignment of activeAssignments) {
      await notifyAssignmentCancelled(tx, {
        assignmentId: assignment.id,
        employeeId: assignment.employeeId,
        taskTitle: updated.title,
        reason,
        taskCancelled: true,
      });
    }

    return updated;
  });
}
