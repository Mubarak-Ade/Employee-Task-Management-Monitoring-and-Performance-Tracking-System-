import { env } from "../../app/config/env.js";
import { AppError } from "../../shared/errors/app-error.js";
import type { PaginationMeta } from "../../shared/http/api-response.js";
import { PERMISSIONS, roleHasPermission } from "../auth/auth.permissions.js";
import {
  canReviewDailyReport,
  canViewDailyReport,
} from "../auth/auth.policies.js";
import type { AuthenticatedUser } from "../auth/auth.types.js";
import {
  dailyReportAlreadyApproved,
  dailyReportDraftExists,
  dailyReportFutureDate,
  dailyReportNotDraft,
  dailyReportNotFound,
  forbidden,
  reportFeedbackRequired,
  reportNotSubmitted,
  reportPendingReview,
} from "../tasks/task-errors.js";
import { isFutureDateInTimeZone } from "./daily-report-dates.js";
import * as dailyReportsRepository from "./daily-reports.repository.js";
import type {
  CreateDailyReportBody,
  ListDailyReportsQuery,
  ReviewDailyReportBody,
  UpdateDailyReportBody,
} from "./daily-reports.schemas.js";

export interface PaginatedDailyReports {
  reports: dailyReportsRepository.DailyReportListItem[];
  pagination: PaginationMeta;
}

function normalizeAccomplishments(
  value: string | null | undefined,
): string | undefined {
  if (value === undefined) {
    return undefined;
  }
  if (value === null) {
    return "";
  }
  return value.trim();
}

function normalizeOptionalText(
  value: string | null | undefined,
): string | null | undefined {
  if (value === undefined) {
    return undefined;
  }
  if (value === null) {
    return null;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function normalizeEntries(
  entries: CreateDailyReportBody["entries"],
): dailyReportsRepository.DailyReportEntryInput[] | undefined {
  if (entries === undefined) {
    return undefined;
  }
  return entries.map((entry) => ({
    assignmentId: entry.assignmentId,
    activitySummary: entry.activitySummary.trim(),
  }));
}

async function loadDetailOrThrow(
  id: string,
): Promise<dailyReportsRepository.DailyReportDetailView> {
  const detail =
    await dailyReportsRepository.getDailyReportDetailView(id);
  if (!detail) {
    throw dailyReportNotFound();
  }
  return detail;
}

export async function createDailyReport(
  actor: AuthenticatedUser,
  input: CreateDailyReportBody,
): Promise<dailyReportsRepository.DailyReportDetailView> {
  if (!roleHasPermission(actor.role, PERMISSIONS.DAILY_REPORTS_SUBMIT)) {
    throw forbidden();
  }

  if (isFutureDateInTimeZone(input.reportDate, env.APP_TIMEZONE)) {
    throw dailyReportFutureDate();
  }

  const outcome = await dailyReportsRepository.createDailyReport({
    actorId: actor.id,
    reportDate: input.reportDate,
    accomplishments: normalizeAccomplishments(input.accomplishments),
    challenges: normalizeOptionalText(input.challenges),
    outstandingActivities: normalizeOptionalText(input.outstandingActivities),
    remarks: normalizeOptionalText(input.remarks),
    entries: normalizeEntries(input.entries),
    attachmentIds: input.attachmentIds ?? [],
  });

  if (outcome.type === "draft_exists") {
    throw dailyReportDraftExists();
  }
  if (outcome.type === "report_pending") {
    throw reportPendingReview("The latest daily report is pending review");
  }
  if (outcome.type === "already_approved") {
    throw dailyReportAlreadyApproved();
  }

  return loadDetailOrThrow(outcome.reportId);
}

export async function updateDailyReport(
  actor: AuthenticatedUser,
  reportId: string,
  input: UpdateDailyReportBody,
): Promise<dailyReportsRepository.DailyReportDetailView> {
  if (!roleHasPermission(actor.role, PERMISSIONS.DAILY_REPORTS_SUBMIT)) {
    throw forbidden();
  }

  const outcome = await dailyReportsRepository.updateDailyReport({
    reportId,
    actorId: actor.id,
    accomplishments: normalizeAccomplishments(input.accomplishments),
    challenges: normalizeOptionalText(input.challenges),
    outstandingActivities: normalizeOptionalText(input.outstandingActivities),
    remarks: normalizeOptionalText(input.remarks),
    entries: normalizeEntries(input.entries),
    attachmentIds: input.attachmentIds,
  });

  if (outcome.type === "not_found") {
    throw dailyReportNotFound();
  }
  if (outcome.type === "forbidden") {
    throw forbidden("Only the owning employee can update this daily report");
  }
  if (outcome.type === "not_draft") {
    throw dailyReportNotDraft();
  }

  return loadDetailOrThrow(reportId);
}

export async function submitDailyReport(
  actor: AuthenticatedUser,
  reportId: string,
): Promise<dailyReportsRepository.DailyReportDetailView> {
  if (!roleHasPermission(actor.role, PERMISSIONS.DAILY_REPORTS_SUBMIT)) {
    throw forbidden();
  }

  const outcome = await dailyReportsRepository.submitDailyReport({
    reportId,
    actorId: actor.id,
  });

  if (outcome.type === "not_found") {
    throw dailyReportNotFound();
  }
  if (outcome.type === "forbidden") {
    throw forbidden("Only the owning employee can submit this daily report");
  }
  if (outcome.type === "not_draft") {
    throw dailyReportNotDraft();
  }
  if (outcome.type === "pending_review") {
    throw reportPendingReview("The latest daily report is pending review");
  }
  if (outcome.type === "already_approved") {
    throw dailyReportAlreadyApproved();
  }
  if (outcome.type === "accomplishments_required") {
    throw new AppError(
      400,
      "VALIDATION_ERROR",
      "Accomplishments are required to submit a daily report",
    );
  }

  return loadDetailOrThrow(reportId);
}

export async function listDailyReports(
  actor: AuthenticatedUser,
  query: ListDailyReportsQuery,
): Promise<PaginatedDailyReports> {
  let scope: dailyReportsRepository.DailyReportScope;

  if (roleHasPermission(actor.role, PERMISSIONS.DAILY_REPORTS_OVERSIGHT)) {
    scope = { type: "all" };
  } else if (
    roleHasPermission(actor.role, PERMISSIONS.DAILY_REPORTS_REVIEW_DEPARTMENT)
  ) {
    scope = { type: "department_manager", managerId: actor.id };
  } else if (
    roleHasPermission(actor.role, PERMISSIONS.DAILY_REPORTS_SUBMIT)
  ) {
    scope = { type: "own", employeeId: actor.id };
  } else {
    throw forbidden();
  }

  if (
    scope.type === "own" &&
    query.employeeId !== undefined &&
    query.employeeId !== actor.id
  ) {
    throw forbidden("Staff can only view their own daily reports");
  }

  const { items, total } = await dailyReportsRepository.listDailyReports({
    scope,
    reportDateFrom: query.reportDateFrom,
    reportDateTo: query.reportDateTo,
    employeeId: query.employeeId,
    status: query.status,
    page: query.page,
    limit: query.limit,
  });

  return {
    reports: items,
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.ceil(total / query.limit),
    },
  };
}

export async function getDailyReportDetail(
  actor: AuthenticatedUser,
  reportId: string,
): Promise<dailyReportsRepository.DailyReportDetailView> {
  if (!roleHasPermission(actor.role, PERMISSIONS.DAILY_REPORTS_VIEW)) {
    throw forbidden();
  }

  const context =
    await dailyReportsRepository.findDailyReportContextById(reportId);
  if (!context) {
    throw dailyReportNotFound();
  }

  if (!canViewDailyReport(actor, context)) {
    throw forbidden("You do not have permission to view this daily report");
  }

  return loadDetailOrThrow(reportId);
}

export async function reviewDailyReport(
  actor: AuthenticatedUser,
  reportId: string,
  input: ReviewDailyReportBody,
): Promise<dailyReportsRepository.DailyReportDetailView> {
  if (
    !roleHasPermission(
      actor.role,
      PERMISSIONS.DAILY_REPORTS_REVIEW_DEPARTMENT,
    ) &&
    !roleHasPermission(actor.role, PERMISSIONS.DAILY_REPORTS_OVERSIGHT)
  ) {
    throw forbidden();
  }

  const context =
    await dailyReportsRepository.findDailyReportContextById(reportId);
  if (!context) {
    throw dailyReportNotFound();
  }

  if (!canReviewDailyReport(actor, context)) {
    throw forbidden("You do not have permission to review this daily report");
  }

  const feedback =
    input.feedback === undefined ? null : normalizeOptionalText(input.feedback) ?? null;
  if (input.decision !== "approved" && feedback === null) {
    throw reportFeedbackRequired();
  }

  const outcome = await dailyReportsRepository.reviewDailyReport({
    reportId,
    actorId: actor.id,
    decision: input.decision,
    feedback,
  });

  if (outcome.type === "not_found") {
    throw dailyReportNotFound();
  }
  if (outcome.type === "not_submitted") {
    throw reportNotSubmitted();
  }
  if (outcome.type === "already_reviewed") {
    throw reportNotSubmitted();
  }
  if (outcome.type === "already_approved") {
    throw dailyReportAlreadyApproved();
  }

  return loadDetailOrThrow(reportId);
}

export async function getDailyReportReviews(
  actor: AuthenticatedUser,
  reportId: string,
): Promise<dailyReportsRepository.DailyReportReviewView[]> {
  if (!roleHasPermission(actor.role, PERMISSIONS.DAILY_REPORTS_VIEW)) {
    throw forbidden();
  }

  const context =
    await dailyReportsRepository.findDailyReportContextById(reportId);
  if (!context) {
    throw dailyReportNotFound();
  }

  if (!canViewDailyReport(actor, context)) {
    throw forbidden("You do not have permission to view this daily report");
  }

  return dailyReportsRepository.listDailyReportReviews(reportId);
}
