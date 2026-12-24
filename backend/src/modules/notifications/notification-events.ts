import { and, eq, isNull } from "drizzle-orm";
import { db } from "../../db/index.js";
import {
  departments,
  users,
} from "../../db/schema/index.js";
import type { ReviewDecision } from "../../db/schema/enums.js";
import { createNotificationsForUsers } from "./notification-writer.js";

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

function decisionLabel(decision: ReviewDecision): string {
  if (decision === "changes_requested") {
    return "changes requested";
  }
  return decision;
}

function decisionTitle(resource: string, decision: ReviewDecision): string {
  if (decision === "changes_requested") {
    return `${resource} changes requested`;
  }
  return `${resource} ${decision}`;
}

function withFeedback(message: string, feedback: string | null): string {
  return feedback ? `${message} Feedback: ${feedback}` : message;
}

async function isActiveUser(
  tx: Transaction,
  userId: string,
): Promise<boolean> {
  const [row] = await tx
    .select({ id: users.id })
    .from(users)
    .where(
      and(
        eq(users.id, userId),
        eq(users.isActive, true),
        isNull(users.deletedAt),
      ),
    )
    .limit(1);
  return Boolean(row);
}

async function findActiveSuperAdminIds(tx: Transaction): Promise<string[]> {
  const rows = await tx
    .select({ id: users.id })
    .from(users)
    .where(
      and(
        eq(users.role, "super_admin"),
        eq(users.isActive, true),
        isNull(users.deletedAt),
      ),
    );
  return rows.map((row) => row.id);
}

async function resolveTaskReviewerIds(
  tx: Transaction,
  taskCreatedBy: string,
  actorId: string,
): Promise<string[]> {
  if (
    taskCreatedBy !== actorId &&
    (await isActiveUser(tx, taskCreatedBy))
  ) {
    return [taskCreatedBy];
  }

  const superAdmins = await findActiveSuperAdminIds(tx);
  return superAdmins.filter((id) => id !== actorId);
}

async function resolveDailyReportReviewerIds(
  tx: Transaction,
  employeeId: string,
  actorId: string,
): Promise<string[]> {
  const [employee] = await tx
    .select({ departmentId: users.departmentId })
    .from(users)
    .where(eq(users.id, employeeId))
    .limit(1);

  if (employee?.departmentId) {
    const [department] = await tx
      .select({ managerId: departments.managerId })
      .from(departments)
      .where(eq(departments.id, employee.departmentId))
      .limit(1);

    if (
      department?.managerId &&
      department.managerId !== actorId &&
      (await isActiveUser(tx, department.managerId))
    ) {
      return [department.managerId];
    }
  }

  const superAdmins = await findActiveSuperAdminIds(tx);
  return superAdmins.filter((id) => id !== actorId);
}

export async function notifyTaskAssigned(
  tx: Transaction,
  input: {
    assignmentId: string;
    employeeId: string;
    taskTitle: string;
    reassigned?: boolean;
  },
): Promise<void> {
  await createNotificationsForUsers(tx, {
    userIds: [input.employeeId],
    type: "task_assigned",
    title: input.reassigned ? "Task reassigned to you" : "New task assigned",
    message: input.reassigned
      ? `You have been assigned to "${input.taskTitle}" following a reassignment.`
      : `You have been assigned to "${input.taskTitle}".`,
    resourceType: "assignment",
    resourceId: input.assignmentId,
  });
}

export async function notifyAssignmentReassignedAway(
  tx: Transaction,
  input: {
    assignmentId: string;
    employeeId: string;
    taskTitle: string;
  },
): Promise<void> {
  await createNotificationsForUsers(tx, {
    userIds: [input.employeeId],
    type: "assignment_reassigned",
    title: "Assignment reassigned",
    message: `Your assignment for "${input.taskTitle}" was reassigned.`,
    resourceType: "assignment",
    resourceId: input.assignmentId,
  });
}

export async function notifyAssignmentCancelled(
  tx: Transaction,
  input: {
    assignmentId: string;
    employeeId: string;
    taskTitle: string;
    reason: string;
    taskCancelled?: boolean;
  },
): Promise<void> {
  await createNotificationsForUsers(tx, {
    userIds: [input.employeeId],
    type: input.taskCancelled ? "task_cancelled" : "assignment_cancelled",
    title: input.taskCancelled ? "Task cancelled" : "Assignment cancelled",
    message: input.taskCancelled
      ? `Task "${input.taskTitle}" has been cancelled. Reason: ${input.reason}`
      : `Your assignment for "${input.taskTitle}" was cancelled. Reason: ${input.reason}`,
    resourceType: "assignment",
    resourceId: input.assignmentId,
  });
}

export async function notifyTaskDeadlineChanged(
  tx: Transaction,
  input: {
    assignmentId: string;
    employeeId: string;
    taskTitle: string;
    deadline: Date;
  },
): Promise<void> {
  await createNotificationsForUsers(tx, {
    userIds: [input.employeeId],
    type: "task_deadline_changed",
    title: "Task deadline updated",
    message: `The deadline for "${input.taskTitle}" is now ${input.deadline.toISOString()}.`,
    resourceType: "assignment",
    resourceId: input.assignmentId,
  });
}

export async function notifyTaskReportSubmitted(
  tx: Transaction,
  input: {
    reportId: string;
    reviewerId: string;
    actorId: string;
    taskTitle: string;
  },
): Promise<void> {
  if (input.reviewerId === input.actorId) {
    return;
  }

  await createNotificationsForUsers(tx, {
    userIds: [input.reviewerId],
    type: "task_report_submitted",
    title: "Task report submitted",
    message: `A task report for "${input.taskTitle}" is awaiting review.`,
    resourceType: "task_report",
    resourceId: input.reportId,
  });
}

export async function notifyTaskReportReviewed(
  tx: Transaction,
  input: {
    reportId: string;
    employeeId: string;
    taskTitle: string;
    decision: ReviewDecision;
    feedback: string | null;
  },
): Promise<void> {
  const label = decisionLabel(input.decision);
  await createNotificationsForUsers(tx, {
    userIds: [input.employeeId],
    type: "task_report_reviewed",
    title: decisionTitle("Task report", input.decision),
    message: withFeedback(
      `Your task report for "${input.taskTitle}" was ${label}.`,
      input.feedback,
    ),
    resourceType: "task_report",
    resourceId: input.reportId,
  });
}

export async function notifyDailyReportSubmitted(
  tx: Transaction,
  input: {
    reportId: string;
    employeeId: string;
    actorId: string;
    reportDate: string;
  },
): Promise<void> {
  const reviewerIds = await resolveDailyReportReviewerIds(
    tx,
    input.employeeId,
    input.actorId,
  );

  await createNotificationsForUsers(tx, {
    userIds: reviewerIds,
    type: "daily_report_submitted",
    title: "Daily report submitted",
    message: `A daily report for ${input.reportDate} is awaiting review.`,
    resourceType: "daily_report",
    resourceId: input.reportId,
  });
}

export async function notifyDailyReportReviewed(
  tx: Transaction,
  input: {
    reportId: string;
    employeeId: string;
    reportDate: string;
    decision: ReviewDecision;
    feedback: string | null;
  },
): Promise<void> {
  const label = decisionLabel(input.decision);
  await createNotificationsForUsers(tx, {
    userIds: [input.employeeId],
    type: "daily_report_reviewed",
    title: decisionTitle("Daily report", input.decision),
    message: withFeedback(
      `Your daily report for ${input.reportDate} was ${label}.`,
      input.feedback,
    ),
    resourceType: "daily_report",
    resourceId: input.reportId,
  });
}

export async function notifyReassignmentRequested(
  tx: Transaction,
  input: {
    requestId: string;
    taskCreatedBy: string;
    requestedBy: string;
    taskTitle: string;
  },
): Promise<void> {
  const reviewerIds = await resolveTaskReviewerIds(
    tx,
    input.taskCreatedBy,
    input.requestedBy,
  );

  await createNotificationsForUsers(tx, {
    userIds: reviewerIds,
    type: "reassignment_requested",
    title: "Reassignment requested",
    message: `A reassignment was requested for task "${input.taskTitle}".`,
    resourceType: "reassignment_request",
    resourceId: input.requestId,
  });
}

export async function notifyReassignmentDecided(
  tx: Transaction,
  input: {
    requestId: string;
    requestedBy: string;
    actorId: string;
    taskTitle: string;
    status: "approved" | "rejected" | "withdrawn";
    decisionNote: string | null;
  },
): Promise<void> {
  if (input.status === "withdrawn" || input.requestedBy === input.actorId) {
    return;
  }

  await createNotificationsForUsers(tx, {
    userIds: [input.requestedBy],
    type: "reassignment_decided",
    title: `Reassignment request ${input.status}`,
    message: withFeedback(
      `Your reassignment request for task "${input.taskTitle}" was ${input.status}.`,
      input.decisionNote,
    ),
    resourceType: "reassignment_request",
    resourceId: input.requestId,
  });
}

export async function notifyTimeAdjustmentRequested(
  tx: Transaction,
  input: {
    adjustmentId: string;
    taskCreatedBy: string;
    requestedBy: string;
    taskTitle: string;
  },
): Promise<void> {
  const reviewerIds = await resolveTaskReviewerIds(
    tx,
    input.taskCreatedBy,
    input.requestedBy,
  );

  await createNotificationsForUsers(tx, {
    userIds: reviewerIds,
    type: "time_adjustment_requested",
    title: "Time adjustment requested",
    message: `A time adjustment was requested for task "${input.taskTitle}".`,
    resourceType: "time_adjustment",
    resourceId: input.adjustmentId,
  });
}

export async function notifyTimeAdjustmentDecided(
  tx: Transaction,
  input: {
    adjustmentId: string;
    recipientId: string;
    actorId: string;
    taskTitle: string;
    status: "approved" | "rejected" | "withdrawn";
    decisionNote: string | null;
    direct?: boolean;
  },
): Promise<void> {
  if (input.status === "withdrawn" || input.recipientId === input.actorId) {
    return;
  }

  await createNotificationsForUsers(tx, {
    userIds: [input.recipientId],
    type: "time_adjustment_decided",
    title: `Time adjustment ${input.status}`,
    message: input.direct
      ? `A time adjustment was applied to your time entry for task "${input.taskTitle}".`
      : withFeedback(
          `Your time adjustment request for task "${input.taskTitle}" was ${input.status}.`,
          input.decisionNote,
        ),
    resourceType: "time_adjustment",
    resourceId: input.adjustmentId,
  });
}

export async function notifyDeadlineReminder(
  tx: Transaction,
  input: {
    assignmentId: string;
    employeeId: string;
    taskTitle: string;
    deadline: Date;
    overdue: boolean;
    dedupeKey: string;
  },
): Promise<string[]> {
  return createNotificationsForUsers(tx, {
    userIds: [input.employeeId],
    type: input.overdue ? "deadline_overdue" : "deadline_reminder",
    title: input.overdue ? "Task overdue" : "Task deadline approaching",
    message: input.overdue
      ? `Task "${input.taskTitle}" passed its deadline at ${input.deadline.toISOString()}.`
      : `Task "${input.taskTitle}" is due at ${input.deadline.toISOString()}.`,
    resourceType: "assignment",
    resourceId: input.assignmentId,
    dedupeKey: input.dedupeKey,
  });
}
