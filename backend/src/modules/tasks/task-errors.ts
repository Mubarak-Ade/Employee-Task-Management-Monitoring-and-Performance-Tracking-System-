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
