import { AppError } from "../../shared/errors/app-error.js";

export function notificationNotFound(): AppError {
  return new AppError(404, "NOTIFICATION_NOT_FOUND", "Notification not found");
}
