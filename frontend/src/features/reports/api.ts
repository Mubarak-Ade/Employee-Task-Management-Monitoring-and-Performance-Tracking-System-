import { apiList, apiRequest, type QueryParams } from "@/lib/api/client";
import type {
  DailyReportDetail,
  DailyReportListItem,
  DailyReportStatus,
  PaginatedResult,
  ReviewDecision,
} from "@/lib/api/types";

export interface ListDailyReportsParams {
  page?: number;
  limit?: number;
  reportDateFrom?: string;
  reportDateTo?: string;
  employeeId?: string;
  status?: DailyReportStatus;
}

export interface DailyReportEntryInput {
  assignmentId: string;
  activitySummary: string;
}

export interface CreateDailyReportBody {
  reportDate: string;
  accomplishments?: string | null;
  challenges?: string | null;
  outstandingActivities?: string | null;
  remarks?: string | null;
  entries?: DailyReportEntryInput[];
  attachmentIds?: string[];
}

export interface UpdateDailyReportBody {
  accomplishments?: string | null;
  challenges?: string | null;
  outstandingActivities?: string | null;
  remarks?: string | null;
  entries?: DailyReportEntryInput[];
  attachmentIds?: string[];
}

export interface ReviewDailyReportBody {
  decision: ReviewDecision;
  feedback?: string;
}

export function listDailyReports(
  params: ListDailyReportsParams = {},
): Promise<PaginatedResult<DailyReportListItem>> {
  return apiList<DailyReportListItem>("/daily-reports", params as QueryParams);
}

export function getDailyReport(id: string): Promise<DailyReportDetail> {
  return apiRequest<DailyReportDetail>(`/daily-reports/${id}`);
}

export function createDailyReport(
  body: CreateDailyReportBody,
): Promise<DailyReportDetail> {
  return apiRequest<DailyReportDetail>("/daily-reports", { method: "POST", body });
}

export function updateDailyReport(
  id: string,
  body: UpdateDailyReportBody,
): Promise<DailyReportDetail> {
  return apiRequest<DailyReportDetail>(`/daily-reports/${id}`, {
    method: "PATCH",
    body,
  });
}

export function submitDailyReport(id: string): Promise<DailyReportDetail> {
  return apiRequest<DailyReportDetail>(`/daily-reports/${id}/submit`, {
    method: "POST",
  });
}

export function reviewDailyReport(
  id: string,
  body: ReviewDailyReportBody,
): Promise<DailyReportDetail> {
  return apiRequest<DailyReportDetail>(`/daily-reports/${id}/reviews`, {
    method: "POST",
    body,
  });
}
