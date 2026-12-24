import { PERMISSIONS, roleHasPermission } from "../auth/auth.permissions.js";
import {
  canReviewTaskReport,
  canViewTaskReport,
} from "../auth/auth.policies.js";
import type { AuthenticatedUser } from "../auth/auth.types.js";
import {
  assignmentNotActive,
  assignmentNotFound,
  forbidden,
  invalidAssignmentTransition,
  reportFeedbackRequired,
  reportPendingReview,
  taskNotActive,
  taskNotFound,
  taskReportAlreadyReviewed,
  taskReportNotCurrent,
  taskReportNotFound,
} from "../tasks/task-errors.js";
import * as tasksRepository from "../tasks/tasks.repository.js";
import * as taskReportsRepository from "./task-reports.repository.js";
import type {
  ReviewTaskReportBody,
  SubmitTaskReportBody,
} from "./task-reports.schemas.js";

export interface TaskReportReviewResponse
  extends taskReportsRepository.TaskReportView {
  assignment: {
    id: string;
    status: string;
    progressPercent: number;
    completedAt: Date | null;
  };
  task: {
    id: string;
    status: string;
    completedAt: Date | null;
  };
}

function normalizeOptionalText(
  value: string | null | undefined,
): string | null {
  if (value === null || value === undefined) {
    return null;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

async function getAssignmentAndTaskOrThrow(assignmentId: string) {
  const assignment = await tasksRepository.findAssignmentById(assignmentId);
  if (!assignment) {
    throw assignmentNotFound();
  }
  const task = await tasksRepository.findTaskById(assignment.taskId);
  if (!task) {
    throw taskNotFound();
  }
  return { assignment, task };
}

export async function submitTaskReport(
  actor: AuthenticatedUser,
  assignmentId: string,
  input: SubmitTaskReportBody,
): Promise<taskReportsRepository.TaskReportView> {
  if (!roleHasPermission(actor.role, PERMISSIONS.TASK_REPORTS_SUBMIT)) {
    throw forbidden();
  }

  const { assignment } = await getAssignmentAndTaskOrThrow(assignmentId);

  if (actor.id !== assignment.employeeId) {
    throw forbidden("Only the assigned employee can submit a task report");
  }

  const outcome = await taskReportsRepository.submitTaskReport({
    assignmentId: assignment.id,
    actorId: actor.id,
    workPerformed: input.workPerformed,
    challenges: normalizeOptionalText(input.challenges),
    accomplishments: normalizeOptionalText(input.accomplishments),
    remarks: normalizeOptionalText(input.remarks),
    attachmentIds: input.attachmentIds ?? [],
  });

  if (outcome.type === "not_found") {
    throw assignmentNotFound();
  }
  if (outcome.type === "task_not_active") {
    throw taskNotActive();
  }
  if (outcome.type === "assignment_not_active") {
    throw assignmentNotActive();
  }
  if (outcome.type === "invalid_transition") {
    throw invalidAssignmentTransition(
      "Only in-progress assignments can submit a task report",
    );
  }
  if (outcome.type === "report_pending") {
    throw reportPendingReview();
  }

  const view = await taskReportsRepository.findTaskReportViewById(
    outcome.reportId,
  );
  if (!view) {
    throw taskReportNotFound();
  }
  return view;
}

export async function listTaskReports(
  actor: AuthenticatedUser,
  assignmentId: string,
): Promise<taskReportsRepository.TaskReportView[]> {
  if (!roleHasPermission(actor.role, PERMISSIONS.TASK_REPORTS_VIEW)) {
    throw forbidden();
  }

  const { assignment, task } = await getAssignmentAndTaskOrThrow(assignmentId);

  if (
    !canViewTaskReport(
      actor,
      {
        createdBy: task.createdBy,
        assigneeIds: [assignment.employeeId],
      },
      { employeeId: assignment.employeeId },
    )
  ) {
    throw forbidden("You do not have permission to view these task reports");
  }

  return taskReportsRepository.listTaskReportViewsByAssignment(assignment.id);
}

export async function reviewTaskReport(
  actor: AuthenticatedUser,
  reportId: string,
  input: ReviewTaskReportBody,
): Promise<TaskReportReviewResponse> {
  if (
    !roleHasPermission(actor.role, PERMISSIONS.TASK_REPORTS_REVIEW_ASSIGNED) &&
    !roleHasPermission(actor.role, PERMISSIONS.TASK_REPORTS_OVERSIGHT)
  ) {
    throw forbidden();
  }

  const report = await taskReportsRepository.findTaskReportById(reportId);
  if (!report) {
    throw taskReportNotFound();
  }

  const { assignment, task } = await getAssignmentAndTaskOrThrow(
    report.assignmentId,
  );

  if (!canReviewTaskReport(actor, { taskCreatedBy: task.createdBy })) {
    throw forbidden("You do not have permission to review this task report");
  }

  const feedback = normalizeOptionalText(input.feedback);
  if (input.decision !== "approved" && feedback === null) {
    throw reportFeedbackRequired();
  }

  const outcome = await taskReportsRepository.reviewTaskReport({
    reportId: report.id,
    actorId: actor.id,
    decision: input.decision,
    feedback,
  });

  if (outcome.type === "report_not_found") {
    throw taskReportNotFound();
  }
  if (outcome.type === "not_current") {
    throw taskReportNotCurrent();
  }
  if (outcome.type === "already_reviewed") {
    throw taskReportAlreadyReviewed();
  }
  if (outcome.type === "task_not_active") {
    throw taskNotActive();
  }
  if (outcome.type === "assignment_not_active") {
    throw assignmentNotActive();
  }

  const view = await taskReportsRepository.findTaskReportViewById(
    outcome.reportId,
  );
  if (!view) {
    throw taskReportNotFound();
  }

  return {
    ...view,
    assignment: {
      id: outcome.assignment.id,
      status: outcome.assignment.status,
      progressPercent: outcome.assignment.progressPercent,
      completedAt: outcome.assignment.completedAt,
    },
    task: {
      id: outcome.task.id,
      status: outcome.task.status,
      completedAt: outcome.task.completedAt,
    },
  };
}

export async function getTaskReportReviews(
  actor: AuthenticatedUser,
  reportId: string,
): Promise<taskReportsRepository.TaskReportReviewView[]> {
  if (!roleHasPermission(actor.role, PERMISSIONS.TASK_REPORTS_VIEW)) {
    throw forbidden();
  }

  const report = await taskReportsRepository.findTaskReportById(reportId);
  if (!report) {
    throw taskReportNotFound();
  }

  const { assignment, task } = await getAssignmentAndTaskOrThrow(
    report.assignmentId,
  );

  if (
    !canViewTaskReport(
      actor,
      {
        createdBy: task.createdBy,
        assigneeIds: [assignment.employeeId],
      },
      { employeeId: assignment.employeeId },
      { id: report.id },
    )
  ) {
    throw forbidden("You do not have permission to view this task report");
  }

  return taskReportsRepository.listTaskReportReviews(report.id);
}
