import {
  and,
  desc,
  eq,
  sql,
  type SQL,
} from "drizzle-orm";
import { db } from "../../db/index.js";
import type {
  AssignmentStatus,
  AssignmentType,
  ReassignmentStatus,
  TaskStatus,
} from "../../db/schema/enums.js";
import {
  reassignmentRequests,
  taskAssignments,
  tasks,
} from "../../db/schema/index.js";
import {
  notifyReassignmentDecided,
  notifyReassignmentRequested,
} from "../notifications/notification-events.js";
import {
  insertTaskHistory,
  type TaskHistoryEntry,
} from "../tasks/task-history.repository.js";
import type { TaskAssignmentRow, TaskRow } from "../tasks/tasks.repository.js";

export type ReassignmentRequestRow = typeof reassignmentRequests.$inferSelect;

export interface ReassignmentRequestAssignmentView {
  id: string;
  taskId: string;
  employeeId: string;
  status: AssignmentStatus;
  assignmentType: AssignmentType;
  responsibilityTitle: string | null;
  responsibilityDescription: string | null;
  task: {
    id: string;
    title: string;
    status: TaskStatus;
    createdBy: string;
  };
}

export interface ReassignmentRequestView {
  id: string;
  assignmentId: string;
  requestedBy: string;
  reason: string;
  status: ReassignmentStatus;
  reviewedBy: string | null;
  reviewedAt: Date | null;
  decisionNote: string | null;
  createdAt: Date;
  assignment: ReassignmentRequestAssignmentView;
}

export type ReassignmentRequestScope =
  | { type: "all" }
  | { type: "managed"; userId: string }
  | { type: "own"; userId: string };

export interface ListReassignmentRequestsFilters {
  scope: ReassignmentRequestScope;
  status?: ReassignmentStatus;
  page: number;
  limit: number;
}

export function toReassignmentRequestView(
  request: ReassignmentRequestRow,
  assignment: Pick<
    TaskAssignmentRow,
    | "id"
    | "taskId"
    | "employeeId"
    | "status"
    | "assignmentType"
    | "responsibilityTitle"
    | "responsibilityDescription"
  >,
  task: Pick<TaskRow, "id" | "title" | "status" | "createdBy">,
): ReassignmentRequestView {
  return {
    ...request,
    assignment: {
      id: assignment.id,
      taskId: assignment.taskId,
      employeeId: assignment.employeeId,
      status: assignment.status,
      assignmentType: assignment.assignmentType,
      responsibilityTitle: assignment.responsibilityTitle,
      responsibilityDescription: assignment.responsibilityDescription,
      task: {
        id: task.id,
        title: task.title,
        status: task.status,
        createdBy: task.createdBy,
      },
    },
  };
}

const requestListSelection = {
  id: reassignmentRequests.id,
  assignmentId: reassignmentRequests.assignmentId,
  requestedBy: reassignmentRequests.requestedBy,
  reason: reassignmentRequests.reason,
  status: reassignmentRequests.status,
  reviewedBy: reassignmentRequests.reviewedBy,
  reviewedAt: reassignmentRequests.reviewedAt,
  decisionNote: reassignmentRequests.decisionNote,
  createdAt: reassignmentRequests.createdAt,
  assignmentStatus: taskAssignments.status,
  assignmentType: taskAssignments.assignmentType,
  assignmentEmployeeId: taskAssignments.employeeId,
  responsibilityTitle: taskAssignments.responsibilityTitle,
  responsibilityDescription: taskAssignments.responsibilityDescription,
  taskId: tasks.id,
  taskTitle: tasks.title,
  taskStatus: tasks.status,
  taskCreatedBy: tasks.createdBy,
} as const;

export async function createReassignmentRequest(input: {
  assignmentId: string;
  requestedBy: string;
  reason: string;
  taskId: string;
  taskTitle: string;
  taskCreatedBy: string;
}): Promise<ReassignmentRequestRow> {
  return db.transaction(async (tx) => {
    const [created] = await tx
      .insert(reassignmentRequests)
      .values({
        assignmentId: input.assignmentId,
        requestedBy: input.requestedBy,
        reason: input.reason,
        status: "pending",
      })
      .returning();

    if (!created) {
      throw new Error("Failed to create reassignment request");
    }

    await insertTaskHistory(tx, [
      {
        taskId: input.taskId,
        assignmentId: input.assignmentId,
        actorId: input.requestedBy,
        action: "reassignment_requested",
        previousValues: null,
        newValues: { requestId: created.id, status: "pending" },
        reason: input.reason,
      },
    ]);

    await notifyReassignmentRequested(tx, {
      requestId: created.id,
      taskCreatedBy: input.taskCreatedBy,
      requestedBy: input.requestedBy,
      taskTitle: input.taskTitle,
    });

    return created;
  });
}

export async function findReassignmentRequestById(
  id: string,
): Promise<ReassignmentRequestRow | undefined> {
  const rows = await db
    .select()
    .from(reassignmentRequests)
    .where(eq(reassignmentRequests.id, id))
    .limit(1);
  return rows[0];
}

export async function findPendingReassignmentRequestByAssignmentId(
  assignmentId: string,
): Promise<ReassignmentRequestRow | undefined> {
  const rows = await db
    .select()
    .from(reassignmentRequests)
    .where(
      and(
        eq(reassignmentRequests.assignmentId, assignmentId),
        eq(reassignmentRequests.status, "pending"),
      ),
    )
    .limit(1);
  return rows[0];
}

export async function listReassignmentRequests(
  filters: ListReassignmentRequestsFilters,
): Promise<{ requests: ReassignmentRequestView[]; total: number }> {
  const conditions: SQL[] = [];

  if (filters.scope.type === "managed") {
    conditions.push(eq(tasks.createdBy, filters.scope.userId));
  } else if (filters.scope.type === "own") {
    conditions.push(eq(reassignmentRequests.requestedBy, filters.scope.userId));
  }

  if (filters.status !== undefined) {
    conditions.push(eq(reassignmentRequests.status, filters.status));
  }

  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

  const [countRow] = await db
    .select({ total: sql<number>`cast(count(*) as int)` })
    .from(reassignmentRequests)
    .innerJoin(
      taskAssignments,
      eq(reassignmentRequests.assignmentId, taskAssignments.id),
    )
    .innerJoin(tasks, eq(taskAssignments.taskId, tasks.id))
    .where(whereClause);

  const rows = await db
    .select(requestListSelection)
    .from(reassignmentRequests)
    .innerJoin(
      taskAssignments,
      eq(reassignmentRequests.assignmentId, taskAssignments.id),
    )
    .innerJoin(tasks, eq(taskAssignments.taskId, tasks.id))
    .where(whereClause)
    .orderBy(desc(reassignmentRequests.createdAt), desc(reassignmentRequests.id))
    .limit(filters.limit)
    .offset((filters.page - 1) * filters.limit);

  return {
    requests: rows.map((row) => ({
      id: row.id,
      assignmentId: row.assignmentId,
      requestedBy: row.requestedBy,
      reason: row.reason,
      status: row.status,
      reviewedBy: row.reviewedBy,
      reviewedAt: row.reviewedAt,
      decisionNote: row.decisionNote,
      createdAt: row.createdAt,
      assignment: {
        id: row.assignmentId,
        taskId: row.taskId,
        employeeId: row.assignmentEmployeeId,
        status: row.assignmentStatus,
        assignmentType: row.assignmentType,
        responsibilityTitle: row.responsibilityTitle,
        responsibilityDescription: row.responsibilityDescription,
        task: {
          id: row.taskId,
          title: row.taskTitle,
          status: row.taskStatus,
          createdBy: row.taskCreatedBy,
        },
      },
    })),
    total: countRow?.total ?? 0,
  };
}

export interface DecideReassignmentRequestInput {
  id: string;
  status: Exclude<ReassignmentStatus, "pending">;
  reviewedBy: string | null;
  reviewedAt: Date | null;
  decisionNote: string | null;
  history: TaskHistoryEntry;
  actorId: string;
  requestedBy: string;
  taskTitle: string;
}

export async function decideReassignmentRequest(
  input: DecideReassignmentRequestInput,
): Promise<ReassignmentRequestRow | null> {
  return db.transaction(async (tx) => {
    const [updated] = await tx
      .update(reassignmentRequests)
      .set({
        status: input.status,
        reviewedBy: input.reviewedBy,
        reviewedAt: input.reviewedAt,
        decisionNote: input.decisionNote,
      })
      .where(
        and(
          eq(reassignmentRequests.id, input.id),
          eq(reassignmentRequests.status, "pending"),
        ),
      )
      .returning();

    if (!updated) {
      return null;
    }

    await insertTaskHistory(tx, [input.history]);

    await notifyReassignmentDecided(tx, {
      requestId: updated.id,
      requestedBy: input.requestedBy,
      actorId: input.actorId,
      taskTitle: input.taskTitle,
      status: input.status,
      decisionNote: input.decisionNote,
    });

    return updated;
  });
}
