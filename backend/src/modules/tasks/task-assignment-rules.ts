import type {
  AssignmentStatus,
  AssignmentType,
  ResponsibilityMode,
} from "../../db/schema/enums.js";
import { AppError } from "../../shared/errors/app-error.js";

export const ACTIVE_ASSIGNMENT_STATUSES: readonly AssignmentStatus[] = [
  "assigned",
  "in_progress",
  "paused",
  "submitted",
];

export function isActiveAssignmentStatus(status: AssignmentStatus): boolean {
  return ACTIVE_ASSIGNMENT_STATUSES.includes(status);
}

export function resolveAssignmentTypeForMode(
  mode: ResponsibilityMode,
  requested: AssignmentType | undefined,
): AssignmentType {
  if (mode === "mixed") {
    if (!requested) {
      throw new AppError(
        400,
        "INVALID_ASSIGNMENT",
        "Each assignment must declare a type when responsibilityMode is mixed",
      );
    }
    return requested;
  }

  if (mode === "individual") {
    if (requested && requested !== "individual") {
      throw new AppError(
        400,
        "INVALID_ASSIGNMENT",
        "Individual tasks require individual assignments",
      );
    }
    return "individual";
  }

  if (requested && requested !== "shared") {
    throw new AppError(
      400,
      "INVALID_ASSIGNMENT",
      "Shared tasks require shared assignments",
    );
  }
  return "shared";
}
