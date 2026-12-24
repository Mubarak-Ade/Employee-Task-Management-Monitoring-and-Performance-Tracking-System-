import type {
  ReassignmentRequestView,
  ReassignmentStatus,
} from "@/lib/api/types";
import {
  PERMISSIONS,
  hasPermission,
  type PermissionHolder,
} from "@/lib/permissions";

export const STATUS_OPTIONS: Array<{ value: ReassignmentStatus; label: string }> =
  [
    { value: "pending", label: "Pending" },
    { value: "approved", label: "Approved" },
    { value: "rejected", label: "Rejected" },
    { value: "withdrawn", label: "Withdrawn" },
  ];

export function canOpenRequestTask(
  holder: PermissionHolder,
  request: ReassignmentRequestView,
): boolean {
  if (hasPermission(holder, PERMISSIONS.TASKS_VIEW_ALL)) return true;
  if (
    hasPermission(holder, PERMISSIONS.TASKS_VIEW_MANAGED) &&
    request.assignment.task.createdBy === holder.id
  ) {
    return true;
  }
  if (
    hasPermission(holder, PERMISSIONS.TASKS_VIEW_ASSIGNED) &&
    request.assignment.employeeId === holder.id
  ) {
    return true;
  }
  return false;
}
