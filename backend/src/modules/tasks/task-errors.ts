import { AppError } from "../../shared/errors/app-error.js";

export function forbidden(
  message = "You do not have permission to perform this action",
): AppError {
  return new AppError(403, "FORBIDDEN", message);
}

export function taskNotFound(): AppError {
  return new AppError(404, "TASK_NOT_FOUND", "Task not found");
}

export function assignmentNotFound(): AppError {
  return new AppError(404, "ASSIGNMENT_NOT_FOUND", "Task assignment not found");
}

export function invalidAssignee(message: string): AppError {
  return new AppError(400, "INVALID_ASSIGNEE", message);
}

export function invalidAssignment(message: string): AppError {
  return new AppError(400, "INVALID_ASSIGNMENT", message);
}

export function duplicateAssignee(): AppError {
  return new AppError(
    400,
    "DUPLICATE_ASSIGNEE",
    "Each employee may have only one active assignment per task",
  );
}

export function taskNotActive(): AppError {
  return new AppError(
    409,
    "TASK_NOT_ACTIVE",
    "Only active tasks can be changed or cancelled",
  );
}

export function assignmentNotActive(): AppError {
  return new AppError(
    409,
    "ASSIGNMENT_NOT_ACTIVE",
    "Only active assignments can be changed, cancelled or reassigned",
  );
}

export function reassignmentRequestNotFound(): AppError {
  return new AppError(
    404,
    "REASSIGNMENT_REQUEST_NOT_FOUND",
    "Reassignment request not found",
  );
}

export function reassignmentRequestExists(): AppError {
  return new AppError(
    409,
    "REASSIGNMENT_REQUEST_EXISTS",
    "A pending reassignment request already exists for this assignment",
  );
}

export function reassignmentRequestNotPending(): AppError {
  return new AppError(
    409,
    "REASSIGNMENT_REQUEST_NOT_PENDING",
    "Only pending reassignment requests can be decided",
  );
}

export function invalidAssignmentTransition(
  message = "This assignment status transition is not allowed",
): AppError {
  return new AppError(409, "INVALID_ASSIGNMENT_TRANSITION", message);
}

export function activeTimerExists(): AppError {
  return new AppError(
    409,
    "ACTIVE_TIMER_EXISTS",
    "An active timer already exists for this employee",
  );
}

export function reportPendingReview(
  message = "The latest task report is pending review",
): AppError {
  return new AppError(409, "REPORT_PENDING_REVIEW", message);
}

export function timeEntryNotFound(): AppError {
  return new AppError(404, "TIME_ENTRY_NOT_FOUND", "Time entry not found");
}

export function invalidTimeEntryInterval(
  message = "Time entry interval is invalid",
): AppError {
  return new AppError(400, "TIME_ENTRY_INVALID_INTERVAL", message);
}

export function timeEntryOverlap(): AppError {
  return new AppError(
    409,
    "TIME_ENTRY_OVERLAP",
    "The time interval overlaps an existing time entry for this employee",
  );
}

export function timeEntryOpen(): AppError {
  return new AppError(
    409,
    "TIME_ENTRY_OPEN",
    "Open time entries cannot be adjusted",
  );
}

export function timeAdjustmentNotFound(): AppError {
  return new AppError(
    404,
    "TIME_ADJUSTMENT_NOT_FOUND",
    "Time adjustment not found",
  );
}

export function timeAdjustmentNotPending(): AppError {
  return new AppError(
    409,
    "TIME_ADJUSTMENT_NOT_PENDING",
    "Only pending time adjustments can be decided",
  );
}

export function timeAdjustmentExists(): AppError {
  return new AppError(
    409,
    "TIME_ADJUSTMENT_EXISTS",
    "A pending adjustment already exists for this time entry",
  );
}

export function timeAdjustmentStale(): AppError {
  return new AppError(
    409,
    "TIME_ADJUSTMENT_STALE",
    "The time entry changed after this adjustment was requested",
  );
}

export function taskReportNotFound(): AppError {
  return new AppError(404, "TASK_REPORT_NOT_FOUND", "Task report not found");
}

export function taskReportNotCurrent(): AppError {
  return new AppError(
    409,
    "TASK_REPORT_NOT_CURRENT",
    "Only the latest task report version can be reviewed",
  );
}

export function taskReportAlreadyReviewed(): AppError {
  return new AppError(
    409,
    "TASK_REPORT_ALREADY_REVIEWED",
    "This task report has already been reviewed",
  );
}

export function reportFeedbackRequired(): AppError {
  return new AppError(
    400,
    "REPORT_FEEDBACK_REQUIRED",
    "Feedback is required when rejecting a report or requesting changes",
  );
}

export function reportNotSubmitted(): AppError {
  return new AppError(
    409,
    "REPORT_NOT_SUBMITTED",
    "The latest report version is not awaiting review",
  );
}

export function dailyReportNotFound(): AppError {
  return new AppError(404, "DAILY_REPORT_NOT_FOUND", "Daily report not found");
}

export function dailyReportDraftExists(): AppError {
  return new AppError(
    409,
    "DAILY_REPORT_DRAFT_EXISTS",
    "A draft already exists for this date; update the existing draft instead",
  );
}

export function dailyReportNotDraft(): AppError {
  return new AppError(
    400,
    "DAILY_REPORT_NOT_DRAFT",
    "This daily report does not have an editable draft",
  );
}

export function dailyReportAlreadyApproved(): AppError {
  return new AppError(
    409,
    "DAILY_REPORT_ALREADY_APPROVED",
    "An approved daily report cannot be changed",
  );
}

export function dailyReportFutureDate(): AppError {
  return new AppError(
    400,
    "DAILY_REPORT_FUTURE_DATE",
    "Daily report date cannot be in the future",
  );
}

export function invalidDailyReportAssignment(): AppError {
  return new AppError(
    400,
    "INVALID_DAILY_REPORT_ASSIGNMENT",
    "Daily report entries must reference your own non-cancelled assignments",
  );
}

export function attachmentNotFound(): AppError {
  return new AppError(404, "ATTACHMENT_NOT_FOUND", "Attachment not found");
}

export function attachmentNotOwned(): AppError {
  return new AppError(
    403,
    "ATTACHMENT_NOT_OWNED",
    "You do not own this attachment",
  );
}

export function attachmentAlreadyLinked(): AppError {
  return new AppError(
    409,
    "ATTACHMENT_ALREADY_LINKED",
    "Attachment is already linked to a report",
  );
}

export function attachmentUnsupportedType(): AppError {
  return new AppError(
    400,
    "ATTACHMENT_UNSUPPORTED_TYPE",
    "Attachment file type is not allowed",
  );
}

export function attachmentTooLarge(): AppError {
  return new AppError(
    413,
    "ATTACHMENT_TOO_LARGE",
    "Attachment exceeds the maximum allowed size",
  );
}

export function attachmentFileRequired(): AppError {
  return new AppError(
    400,
    "ATTACHMENT_FILE_REQUIRED",
    "An attachment file is required",
  );
}
