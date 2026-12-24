import {
  and,
  asc,
  desc,
  eq,
  inArray,
  ne,
  sql,
} from "drizzle-orm";
import { db } from "../../db/index.js";
import type { AssignmentStatus, ReviewDecision } from "../../db/schema/enums.js";
import {
  attachments,
  reportReviews,
  taskAssignments,
  taskReports,
  tasks,
  users,
} from "../../db/schema/index.js";
import { getUniqueViolationConstraint } from "../../shared/utils/postgres-errors.js";
import {
  toAttachmentMetadata,
  linkAttachmentsToTaskReport,
  type AttachmentMetadata,
  type AttachmentRow,
} from "../attachments/attachments.repository.js";
import { isActiveAssignmentStatus } from "../task-assignments/task-assignment-rules.js";
import {
  insertTaskHistory,
  type TaskHistoryEntry,
} from "../tasks/task-history.repository.js";
import {
  assignmentSnapshot,
  taskReportSnapshot,
  toIso,
} from "../tasks/task-snapshots.js";
import { closeOpenTimersForAssignments } from "../time-tracking/open-timer-lifecycle.js";
import {
  notifyTaskReportReviewed,
  notifyTaskReportSubmitted,
} from "../notifications/notification-events.js";
import type { TaskAssignmentRow, TaskRow } from "../tasks/tasks.repository.js";

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];
export type TaskReportRow = typeof taskReports.$inferSelect;
type ReportReviewRow = typeof reportReviews.$inferSelect;

export interface TaskReportReviewView {
  id: string;
  reviewerId: string;
  reviewer: {
    id: string;
    firstName: string;
    lastName: string;
    email: string;
  };
  decision: ReviewDecision;
  feedback: string | null;
  reviewedAt: Date;
}

export interface TaskReportView {
  id: string;
  assignmentId: string;
  submittedBy: string;
  version: number;
  workPerformed: string;
  challenges: string | null;
  accomplishments: string | null;
  remarks: string | null;
  submittedAt: Date;
  status: "pending_review" | ReviewDecision;
  reviewState: "pending" | ReviewDecision;
  reviews: TaskReportReviewView[];
  attachments: AttachmentMetadata[];
}

export async function hasPendingTaskReport(
  tx: Transaction,
  assignmentId: string,
): Promise<boolean> {
  const [latest] = await tx
    .select({
      reportId: taskReports.id,
      reviewId: reportReviews.id,
    })
    .from(taskReports)
    .leftJoin(reportReviews, eq(reportReviews.taskReportId, taskReports.id))
    .where(eq(taskReports.assignmentId, assignmentId))
    .orderBy(desc(taskReports.version))
    .limit(1);

  return Boolean(latest && latest.reviewId === null);
}

export async function findTaskReportById(
  id: string,
): Promise<TaskReportRow | undefined> {
  const [report] = await db
    .select()
    .from(taskReports)
    .where(eq(taskReports.id, id))
    .limit(1);
  return report;
}

export interface SubmitTaskReportInput {
  assignmentId: string;
  actorId: string;
  workPerformed: string;
  challenges: string | null;
  accomplishments: string | null;
  remarks: string | null;
  attachmentIds: string[];
}

export type SubmitTaskReportOutcome =
  | { type: "ok"; reportId: string }
  | { type: "not_found" }
  | { type: "task_not_active" }
  | { type: "assignment_not_active" }
  | { type: "invalid_transition"; actualStatus: AssignmentStatus }
  | { type: "report_pending" };

export async function submitTaskReport(
  input: SubmitTaskReportInput,
): Promise<SubmitTaskReportOutcome> {
  return db.transaction(async (tx): Promise<SubmitTaskReportOutcome> => {
    const [reference] = await tx
      .select({ taskId: taskAssignments.taskId })
      .from(taskAssignments)
      .where(eq(taskAssignments.id, input.assignmentId))
      .limit(1);

    if (!reference) {
      return { type: "not_found" };
    }

    // Lock order: task -> assignment matches execution, timer and reassign paths.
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

    if (assignment.status === "completed" || assignment.status === "cancelled") {
      return { type: "assignment_not_active" };
    }

    if (assignment.status !== "in_progress") {
      return {
        type: "invalid_transition",
        actualStatus: assignment.status,
      };
    }

    if (await hasPendingTaskReport(tx, assignment.id)) {
      return { type: "report_pending" };
    }

    const now = new Date();

    await closeOpenTimersForAssignments(tx, [assignment.id], now);

    const [versionRow] = await tx
      .select({
        maxVersion: sql<number>`coalesce(max(${taskReports.version}), 0)`,
      })
      .from(taskReports)
      .where(eq(taskReports.assignmentId, assignment.id));
    const version = Number(versionRow?.maxVersion ?? 0) + 1;

    const [report] = await tx
      .insert(taskReports)
      .values({
        assignmentId: assignment.id,
        submittedBy: input.actorId,
        version,
        workPerformed: input.workPerformed,
        challenges: input.challenges,
        accomplishments: input.accomplishments,
        remarks: input.remarks,
        submittedAt: now,
      })
      .returning();

    if (!report) {
      throw new Error("Failed to create task report");
    }

    await linkAttachmentsToTaskReport(
      tx,
      report.id,
      input.actorId,
      input.attachmentIds,
    );

    const history: TaskHistoryEntry = {
      taskId: task.id,
      assignmentId: assignment.id,
      actorId: input.actorId,
      action: "task_report_submitted",
      previousValues: null,
      newValues: taskReportSnapshot(report),
      reason: null,
    };
    await insertTaskHistory(tx, [history]);

    await notifyTaskReportSubmitted(tx, {
      reportId: report.id,
      reviewerId: task.createdBy,
      actorId: input.actorId,
      taskTitle: task.title,
    });

    return { type: "ok", reportId: report.id };
  });
}

export interface ReviewTaskReportInput {
  reportId: string;
  actorId: string;
  decision: ReviewDecision;
  feedback: string | null;
}

export type ReviewTaskReportOutcome =
  | {
      type: "ok";
      reportId: string;
      assignment: TaskAssignmentRow;
      task: TaskRow;
    }
  | { type: "report_not_found" }
  | { type: "task_not_active" }
  | { type: "assignment_not_active" }
  | { type: "not_current" }
  | { type: "already_reviewed" };

export async function reviewTaskReport(
  input: ReviewTaskReportInput,
): Promise<ReviewTaskReportOutcome> {
  try {
    return await db.transaction(
      async (tx): Promise<ReviewTaskReportOutcome> => {
        const [reference] = await tx
          .select({ assignmentId: taskReports.assignmentId })
          .from(taskReports)
          .where(eq(taskReports.id, input.reportId))
          .limit(1);

        if (!reference) {
          return { type: "report_not_found" };
        }

        const [assignmentRef] = await tx
          .select({ taskId: taskAssignments.taskId })
          .from(taskAssignments)
          .where(eq(taskAssignments.id, reference.assignmentId))
          .limit(1);

        if (!assignmentRef) {
          return { type: "report_not_found" };
        }

        const [task] = await tx
          .select()
          .from(tasks)
          .where(eq(tasks.id, assignmentRef.taskId))
          .for("update")
          .limit(1);

        if (!task) {
          return { type: "report_not_found" };
        }

        const [assignment] = await tx
          .select()
          .from(taskAssignments)
          .where(eq(taskAssignments.id, reference.assignmentId))
          .for("update")
          .limit(1);

        if (!assignment) {
          return { type: "report_not_found" };
        }

        const [report] = await tx
          .select()
          .from(taskReports)
          .where(eq(taskReports.id, input.reportId))
          .for("update")
          .limit(1);

        if (!report) {
          return { type: "report_not_found" };
        }

        const [latest] = await tx
          .select({ id: taskReports.id })
          .from(taskReports)
          .where(eq(taskReports.assignmentId, assignment.id))
          .orderBy(desc(taskReports.version))
          .limit(1);

        if (!latest || latest.id !== report.id) {
          return { type: "not_current" };
        }

        const [existingReview] = await tx
          .select({ id: reportReviews.id })
          .from(reportReviews)
          .where(eq(reportReviews.taskReportId, report.id))
          .limit(1);

        if (existingReview) {
          return { type: "already_reviewed" };
        }

        if (task.status !== "active") {
          return { type: "task_not_active" };
        }

        if (!isActiveAssignmentStatus(assignment.status)) {
          return { type: "assignment_not_active" };
        }

        const now = new Date();

        const [review] = await tx
          .insert(reportReviews)
          .values({
            taskReportId: report.id,
            dailyReportVersionId: null,
            reviewerId: input.actorId,
            decision: input.decision,
            feedback: input.feedback,
            reviewedAt: now,
          })
          .returning();

        if (!review) {
          throw new Error("Failed to create task report review");
        }

        const history: TaskHistoryEntry[] = [];
        let updatedAssignment = assignment;
        let updatedTask = task;

        if (input.decision === "approved") {
          const [completedAssignment] = await tx
            .update(taskAssignments)
            .set({
              status: "completed",
              completedAt: now,
              progressPercent: 100,
              updatedAt: now,
            })
            .where(eq(taskAssignments.id, assignment.id))
            .returning();

          if (!completedAssignment) {
            throw new Error("Failed to complete assignment after report approval");
          }
          updatedAssignment = completedAssignment;

          history.push(
            {
              taskId: task.id,
              assignmentId: assignment.id,
              actorId: input.actorId,
              action: "task_report_approved",
              previousValues: null,
              newValues: {
                reportId: report.id,
                reportVersion: report.version,
                decision: input.decision,
                feedback: input.feedback,
              },
              reason: null,
            },
            {
              taskId: task.id,
              assignmentId: assignment.id,
              actorId: input.actorId,
              action: "assignment_completed",
              previousValues: assignmentSnapshot(assignment),
              newValues: {
                ...assignmentSnapshot(completedAssignment),
                reportId: report.id,
                reportVersion: report.version,
              },
              reason: null,
            },
          );

          const siblings = await tx
            .select({
              id: taskAssignments.id,
              status: taskAssignments.status,
            })
            .from(taskAssignments)
            .where(
              and(
                eq(taskAssignments.taskId, task.id),
                ne(taskAssignments.status, "cancelled"),
              ),
            );

          if (
            siblings.length > 0 &&
            siblings.every((sibling) => sibling.status === "completed")
          ) {
            const [completedTask] = await tx
              .update(tasks)
              .set({
                status: "completed",
                completedAt: now,
                updatedAt: now,
              })
              .where(and(eq(tasks.id, task.id), eq(tasks.status, "active")))
              .returning();

            if (completedTask) {
              updatedTask = completedTask;
              history.push({
                taskId: task.id,
                assignmentId: null,
                actorId: input.actorId,
                action: "task_completed",
                previousValues: {
                  status: task.status,
                  completedAt: toIso(task.completedAt),
                },
                newValues: {
                  status: completedTask.status,
                  completedAt: toIso(completedTask.completedAt),
                },
                reason: null,
              });
            }
          }
        } else {
          history.push({
            taskId: task.id,
            assignmentId: assignment.id,
            actorId: input.actorId,
            action:
              input.decision === "rejected"
                ? "task_report_rejected"
                : "task_report_changes_requested",
            previousValues: null,
            newValues: {
              reportId: report.id,
              reportVersion: report.version,
              decision: input.decision,
              feedback: input.feedback,
            },
            reason: input.feedback,
          });
        }

        await insertTaskHistory(tx, history);

        await notifyTaskReportReviewed(tx, {
          reportId: report.id,
          employeeId: report.submittedBy,
          taskTitle: task.title,
          decision: input.decision,
          feedback: input.feedback,
        });

        return {
          type: "ok",
          reportId: report.id,
          assignment: updatedAssignment,
          task: updatedTask,
        };
      },
    );
  } catch (err) {
    if (
      getUniqueViolationConstraint(err) === "report_reviews_task_report_idx"
    ) {
      return { type: "already_reviewed" };
    }
    throw err;
  }
}

function toTaskReportReviewView(
  review: ReportReviewRow,
  reviewer: TaskReportReviewView["reviewer"],
): TaskReportReviewView {
  return {
    id: review.id,
    reviewerId: review.reviewerId,
    reviewer,
    decision: review.decision,
    feedback: review.feedback,
    reviewedAt: review.reviewedAt,
  };
}

async function loadReviewsByReportIds(
  reportIds: string[],
): Promise<Map<string, TaskReportReviewView[]>> {
  const reviewsByReport = new Map<string, TaskReportReviewView[]>();
  if (reportIds.length === 0) {
    return reviewsByReport;
  }

  const rows = await db
    .select({
      id: reportReviews.id,
      taskReportId: reportReviews.taskReportId,
      reviewerId: reportReviews.reviewerId,
      decision: reportReviews.decision,
      feedback: reportReviews.feedback,
      reviewedAt: reportReviews.reviewedAt,
      reviewer: {
        id: users.id,
        firstName: users.firstName,
        lastName: users.lastName,
        email: users.email,
      },
    })
    .from(reportReviews)
    .innerJoin(users, eq(reportReviews.reviewerId, users.id))
    .where(inArray(reportReviews.taskReportId, reportIds))
    .orderBy(asc(reportReviews.reviewedAt));

  for (const row of rows) {
    if (!row.taskReportId) {
      continue;
    }
    const review = toTaskReportReviewView(
      {
        id: row.id,
        taskReportId: row.taskReportId,
        dailyReportVersionId: null,
        reviewerId: row.reviewerId,
        decision: row.decision,
        feedback: row.feedback,
        reviewedAt: row.reviewedAt,
      },
      row.reviewer,
    );
    const existing = reviewsByReport.get(row.taskReportId);
    if (existing) {
      existing.push(review);
    } else {
      reviewsByReport.set(row.taskReportId, [review]);
    }
  }

  return reviewsByReport;
}

async function loadAttachmentsByReportIds(
  reportIds: string[],
): Promise<Map<string, AttachmentMetadata[]>> {
  const attachmentsByReport = new Map<string, AttachmentMetadata[]>();
  if (reportIds.length === 0) {
    return attachmentsByReport;
  }

  const rows: AttachmentRow[] = await db
    .select()
    .from(attachments)
    .where(inArray(attachments.taskReportId, reportIds))
    .orderBy(asc(attachments.createdAt), asc(attachments.id));

  for (const row of rows) {
    if (!row.taskReportId) {
      continue;
    }
    const metadata = toAttachmentMetadata(row);
    const existing = attachmentsByReport.get(row.taskReportId);
    if (existing) {
      existing.push(metadata);
    } else {
      attachmentsByReport.set(row.taskReportId, [metadata]);
    }
  }

  return attachmentsByReport;
}

async function buildTaskReportViews(
  reports: TaskReportRow[],
): Promise<TaskReportView[]> {
  const reportIds = reports.map((report) => report.id);
  const [reviewsByReport, attachmentsByReport] = await Promise.all([
    loadReviewsByReportIds(reportIds),
    loadAttachmentsByReportIds(reportIds),
  ]);

  return reports.map((report) => {
    const reviews = reviewsByReport.get(report.id) ?? [];
    const review = reviews[0];
    return {
      id: report.id,
      assignmentId: report.assignmentId,
      submittedBy: report.submittedBy,
      version: report.version,
      workPerformed: report.workPerformed,
      challenges: report.challenges,
      accomplishments: report.accomplishments,
      remarks: report.remarks,
      submittedAt: report.submittedAt,
      status: review ? review.decision : "pending_review",
      reviewState: review ? review.decision : "pending",
      reviews,
      attachments: attachmentsByReport.get(report.id) ?? [],
    };
  });
}

export async function findTaskReportViewById(
  id: string,
): Promise<TaskReportView | undefined> {
  const [report] = await db
    .select()
    .from(taskReports)
    .where(eq(taskReports.id, id))
    .limit(1);

  if (!report) {
    return undefined;
  }

  const [view] = await buildTaskReportViews([report]);
  return view;
}

export async function listTaskReportViewsByAssignment(
  assignmentId: string,
): Promise<TaskReportView[]> {
  const reports = await db
    .select()
    .from(taskReports)
    .where(eq(taskReports.assignmentId, assignmentId))
    .orderBy(asc(taskReports.version));

  return buildTaskReportViews(reports);
}

export async function listTaskReportReviews(
  reportId: string,
): Promise<TaskReportReviewView[]> {
  const map = await loadReviewsByReportIds([reportId]);
  return map.get(reportId) ?? [];
}
