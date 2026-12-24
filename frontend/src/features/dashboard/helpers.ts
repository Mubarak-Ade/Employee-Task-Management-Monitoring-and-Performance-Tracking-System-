import type { TaskRecord } from "@/lib/api/types";
import { formatDate, fullName, toDate } from "@/lib/utils";

export function pluralize(count: number, singular: string): string {
  return `${count} ${singular}${count === 1 ? "" : "s"}`;
}

export function notificationDotClass(type: string): string {
  switch (type) {
    case "deadline_overdue":
    case "task_cancelled":
    case "assignment_cancelled":
      return "bg-danger";
    case "deadline_reminder":
    case "reassignment_requested":
    case "time_adjustment_requested":
      return "bg-warning";
    default:
      return "bg-primary";
  }
}

export function assigneeSummary(task: TaskRecord): string {
  const names = task.assignments
    .filter((assignment) => assignment.status !== "cancelled")
    .map((assignment) => fullName(assignment.employee));
  if (names.length === 0) return "Unassigned";
  if (names.length <= 2) return names.join(" · ");
  return `${names.slice(0, 2).join(" · ")} +${names.length - 2}`;
}

export function deadlineMeta(deadline: string): {
  label: string;
  pillClass: string;
} {
  const date = toDate(deadline);
  if (!date) {
    return { label: "No deadline", pillClass: "border-border text-secondary-foreground" };
  }
  const now = new Date();
  if (date.getTime() < now.getTime()) {
    return {
      label: `Overdue · ${formatDate(date, "MMM d, HH:mm")}`,
      pillClass: "border-danger text-danger",
    };
  }
  const sameDay =
    formatDate(date, "yyyy-MM-dd") === formatDate(now, "yyyy-MM-dd");
  if (sameDay) {
    return {
      label: `Today · ${formatDate(date, "HH:mm")}`,
      pillClass: "border-warning text-warning",
    };
  }
  const withinDay = date.getTime() - now.getTime() <= 24 * 60 * 60 * 1000;
  return {
    label: `${formatDate(date, "MMM d")} · ${formatDate(date, "HH:mm")}`,
    pillClass: withinDay
      ? "border-warning text-warning"
      : "border-primary text-primary",
  };
}
