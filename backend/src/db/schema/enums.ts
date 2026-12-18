import { pgEnum } from "drizzle-orm/pg-core";

export const userRoleEnum = pgEnum("user_role", [
  "super_admin",
  "supervisor",
  "staff",
]);

export const taskPriorityEnum = pgEnum("task_priority", [
  "low",
  "medium",
  "high",
  "critical",
]);
export const taskStatusEnum = pgEnum("task_status", [
  "active",
  "completed",
  "cancelled",
]);

export const responsibilityMode = pgEnum("responsibility_mode", [
  "shared",
  "individual",
  "mixed",
]);
export const assignmentType = pgEnum("assignment_type", [
  "shared",
  "individual",
]);

export const assignmentStatus = pgEnum("assignment_status", [
  "assigned",
  "in_progress",
  "paused",
  "submitted",
  "completed",
  "cancelled",
]);

export const reassignmentStatusEnum = pgEnum("reassignment_status", [
  "pending",
  "approved",
  "rejected",
  "withdrawn",
]);

export type UserRole = (typeof userRoleEnum.enumValues)[number];
export type TaskPriority = (typeof taskPriorityEnum.enumValues)[number];
export type TaskStatus = (typeof taskStatusEnum.enumValues)[number];
export type ResponsibilityMode = (typeof responsibilityMode.enumValues)[number];
export type AssignmentType = (typeof assignmentType.enumValues)[number];
export type AssignmentStatus = (typeof assignmentStatus.enumValues)[number];
export type ReassignmentStatus =
  (typeof reassignmentStatusEnum.enumValues)[number];
