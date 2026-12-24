import type {
  AssignmentStatus,
  DailyReportDetail,
  DailyReportListItem,
  DailyReportStatus,
  DailyReportVersion,
  ReviewDecision,
  TaskStatus,
} from "@/lib/api/types";
import { formatDate, fullName } from "@/lib/utils";

export const DAILY_REPORT_STATUS_OPTIONS: Array<{ value: DailyReportStatus; label: string }> = [
  { value: "draft", label: "Draft" },
  { value: "submitted", label: "Pending Review" },
  { value: "approved", label: "Approved" },
  { value: "changes_requested", label: "Changes Requested" },
  { value: "rejected", label: "Rejected" },
];

export function dailyReportStatusLabel(status: DailyReportStatus): string {
  return (
    DAILY_REPORT_STATUS_OPTIONS.find((option) => option.value === status)?.label ?? status
  );
}

export function latestVersion(report: DailyReportDetail | undefined): DailyReportVersion | null {
  if (!report || report.versions.length === 0) return null;
  return report.versions[report.versions.length - 1] ?? null;
}

export function draftVersion(report: DailyReportDetail | undefined): DailyReportVersion | null {
  if (!report) return null;
  return report.versions.find((version) => version.reviewState === "draft") ?? null;
}

export interface AssignmentOption {
  assignmentId: string;
  taskId: string;
  taskTitle: string;
  taskStatus: TaskStatus;
  assignmentStatus: AssignmentStatus;
  employeeId: string;
  responsibilityTitle: string | null;
}

export interface AssignmentLabel {
  taskTitle: string;
  responsibilityTitle: string | null;
}

export type VersionReviewWithNumber = DailyReportVersion["reviews"][number] & {
  version: number;
};

export function reportSummaryText(report: DailyReportListItem): string {
  return report.latestVersion?.accomplishments?.trim() || "";
}

export function reportVersionLabel(report: DailyReportListItem): string {
  return report.latestVersion
    ? `Version ${report.latestVersion.version}`
    : "Daily report";
}

export function reviewerSummary(report: DailyReportListItem): {
  primary: string;
  secondary: string | null;
  tone: "default" | "warning" | "muted";
} {
  if (report.latestReview) {
    return {
      primary: fullName(report.latestReview.reviewer),
      secondary: formatDate(report.latestReview.reviewedAt, "MMM d, yyyy"),
      tone: "default",
    };
  }
  if (report.status === "submitted") {
    return { primary: "Awaiting review", secondary: null, tone: "warning" };
  }
  if (report.status === "draft") {
    return { primary: "Not yet submitted", secondary: null, tone: "muted" };
  }
  return { primary: "—", secondary: null, tone: "muted" };
}

export function reviewerFeedback(report: DailyReportListItem): {
  text: string;
  hasReview: boolean;
} {
  if (report.latestReview) {
    const reviewer = fullName(report.latestReview.reviewer);
    const feedback = report.latestReview.feedback?.trim();
    return {
      text: feedback
        ? `${reviewer}: ${feedback}`
        : `${reviewer}: ${dailyReportStatusLabel(report.latestReview.decision)}`,
      hasReview: true,
    };
  }
  if (report.status === "submitted") {
    return { text: "Awaiting review", hasReview: false };
  }
  if (report.status === "draft") {
    return { text: "Not yet submitted", hasReview: false };
  }
  return { text: "No reviewer feedback", hasReview: false };
}

export function reviewActionLabel(decision: ReviewDecision): string {
  switch (decision) {
    case "approved":
      return "Approved";
    case "rejected":
      return "Rejected";
    default:
      return "Changes Requested";
  }
}
