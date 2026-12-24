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

export const timeEntrySource = pgEnum("time_entry_source", [
  "timer",
  "manual",
]);

export const adjustmentStatus = pgEnum("adjustment_status", [
  "pending",
  "approved",
  "rejected",
  "withdrawn",
]);

export const reviewDecision = pgEnum("review_decision", [
  "approved",
  "rejected",
  "changes_requested",
]);

export const dailyReportStatus = pgEnum("daily_report_status", [
  "draft",
  "submitted",
  "approved",
  "rejected",
  "changes_requested",
]);

export const emailStatusEnum = pgEnum("email_status", [
  "pending",
  "sent",
  "failed",
]);

export const accountTokenTypeEnum = pgEnum("account_token_type", [
  "invitation",
  "password_reset",
]);

export type UserRole = (typeof userRoleEnum.enumValues)[number];
export type TaskPriority = (typeof taskPriorityEnum.enumValues)[number];
export type TaskStatus = (typeof taskStatusEnum.enumValues)[number];
export type ResponsibilityMode = (typeof responsibilityMode.enumValues)[number];
export type AssignmentType = (typeof assignmentType.enumValues)[number];
export type AssignmentStatus = (typeof assignmentStatus.enumValues)[number];
export type ReassignmentStatus =
  (typeof reassignmentStatusEnum.enumValues)[number];
export type TimeEntrySource = (typeof timeEntrySource.enumValues)[number];
export type AdjustmentStatus = (typeof adjustmentStatus.enumValues)[number];
export type ReviewDecision = (typeof reviewDecision.enumValues)[number];
export type DailyReportStatus =
  (typeof dailyReportStatus.enumValues)[number];
export type EmailStatus = (typeof emailStatusEnum.enumValues)[number];
export type AccountTokenType =
  (typeof accountTokenTypeEnum.enumValues)[number];
