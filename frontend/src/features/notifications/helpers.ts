import type { NotificationRecord } from "@/lib/api/types";

export const NOTIFICATION_TYPES = [
  "task_assigned",
  "assignment_reassigned",
  "task_cancelled",
  "assignment_cancelled",
  "task_deadline_changed",
  "task_report_submitted",
  "task_report_reviewed",
  "daily_report_submitted",
  "daily_report_reviewed",
  "reassignment_requested",
  "reassignment_decided",
  "time_adjustment_requested",
  "time_adjustment_decided",
  "deadline_reminder",
  "deadline_overdue",
] as const;

export function notificationTypeLabel(type: string): string {
  switch (type) {
    case "task_assigned":
      return "Task assigned";
    case "assignment_reassigned":
      return "Assignment reassigned";
    case "task_cancelled":
      return "Task cancelled";
    case "assignment_cancelled":
      return "Assignment cancelled";
    case "task_deadline_changed":
      return "Deadline changed";
    case "task_report_submitted":
      return "Task report submitted";
    case "task_report_reviewed":
      return "Task report reviewed";
    case "daily_report_submitted":
      return "Daily report submitted";
    case "daily_report_reviewed":
      return "Daily report reviewed";
    case "reassignment_requested":
      return "Reassignment requested";
    case "reassignment_decided":
      return "Reassignment decided";
    case "time_adjustment_requested":
      return "Time adjustment requested";
    case "time_adjustment_decided":
      return "Time adjustment decided";
    case "deadline_reminder":
      return "Deadline reminder";
    case "deadline_overdue":
      return "Deadline overdue";
    default:
      return type.replace(/_/g, " ").replace(/\b\w/g, (character) => character.toUpperCase());
  }
}

/** Maps notification resource targets to an in-app route when resolvable. */
export function notificationResourceLink(notification: NotificationRecord): string | null {
  const { resourceType, resourceId } = notification;
  if (!resourceId || !resourceType) return null;
  switch (resourceType) {
    case "task":
    case "task_report":
    case "assignment":
    case "time_adjustment":
      // Task-scoped resources do not expose a task id directly on the
      // notification; route to the notification detail which links onward.
      return null;
    case "daily_report":
      return `/reports/${resourceId}`;
    case "reassignment_request":
      return "/requests";
    default:
      return null;
  }
}

export function notificationResourceLinkLabel(notification: NotificationRecord): string | null {
  switch (notification.resourceType) {
    case "daily_report":
      return "Open Daily Report";
    case "reassignment_request":
      return "Open Reassignment Requests";
    default:
      return null;
  }
}
