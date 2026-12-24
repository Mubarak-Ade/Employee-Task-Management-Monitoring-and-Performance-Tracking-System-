import { Link } from "react-router";
import type { DataTableColumn } from "@/components/shared/data-table";
import { StatusBadge } from "@/components/shared/status-badge";
import { Avatar } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { MyReportActions } from "@/features/reports/components/MyReportActions";
import { MyReportFeedback } from "@/features/reports/components/MyReportFeedback";
import {
  reportSummaryText,
  reportVersionLabel,
  reviewerFeedback,
  reviewerSummary,
} from "@/features/reports/helpers";
import type { DailyReportListItem } from "@/lib/api/types";
import { canViewEmployee, type PermissionHolder } from "@/lib/permissions";
import {
  cn,
  formatDate,
  formatDateTime,
  fullName,
  initials,
} from "@/lib/utils";

export interface AllActivityReportColumnOptions {
  holder: PermissionHolder;
  currentUserId: string | undefined;
}

export function getAllActivityReportColumns({
  holder,
  currentUserId,
}: AllActivityReportColumnOptions): DataTableColumn<DailyReportListItem>[] {
  return [
    {
      id: "employee",
      header: "Employee & Report",
      cell: (report) => {
        const canOpenEmployee = canViewEmployee(holder, {
          id: report.employeeId,
          departmentId: report.employee.departmentId,
        });
        const summary =
          reportSummaryText(report) || "No accomplishments recorded.";
        return (
          <div className="flex min-w-0 max-w-[340px] items-center gap-3">
            <Avatar
              initials={initials(report.employee.firstName, report.employee.lastName)}
              size="sm"
            />
            <div className="min-w-0">
              {canOpenEmployee && report.employeeId !== currentUserId ? (
                <Link
                  to={`/employees/${report.employeeId}`}
                  className="block truncate font-label text-label-md text-foreground hover:text-primary hover:underline"
                >
                  {fullName(report.employee)}
                </Link>
              ) : (
                <span className="block truncate font-label text-label-md text-foreground">
                  {fullName(report.employee)}
                </span>
              )}
              <span
                className="block truncate font-body text-label-sm text-muted-foreground"
                title={summary}
              >
                {report.latestVersion
                  ? `Version ${report.latestVersion.version} · `
                  : ""}
                {summary}
              </span>
            </div>
          </div>
        );
      },
      sortValue: (report) => fullName(report.employee),
    },
    {
      id: "reportDate",
      header: "Reporting Date",
      cell: (report) => (
        <span className="font-body text-body-sm tabular-nums text-foreground">
          {formatDate(report.reportDate, "MMM d, yyyy")}
        </span>
      ),
      sortValue: (report) => report.reportDate,
    },
    {
      id: "submittedAt",
      header: "Submitted",
      cell: (report) => (
        <span className="font-body text-body-sm tabular-nums text-secondary-foreground">
          {report.latestVersion?.submittedAt
            ? formatDateTime(report.latestVersion.submittedAt)
            : "Not submitted"}
        </span>
      ),
      sortValue: (report) =>
        report.latestVersion?.submittedAt
          ? new Date(report.latestVersion.submittedAt).getTime()
          : 0,
    },
    {
      id: "status",
      header: "Status",
      cell: (report) => (
        <StatusBadge kind="daily_report" value={report.status} />
      ),
      sortValue: (report) => report.status,
    },
    {
      id: "reviewer",
      header: "Reviewer",
      cell: (report) => {
        const reviewer = reviewerSummary(report);
        return (
          <div className="flex flex-col gap-0.5">
            <span
              className={cn(
                "font-label text-label-md",
                reviewer.tone === "warning"
                  ? "text-warning"
                  : reviewer.tone === "muted"
                    ? "text-muted-foreground"
                    : "text-foreground",
              )}
            >
              {reviewer.primary}
            </span>
            {reviewer.secondary ? (
              <span className="font-label text-label-sm tabular-nums text-muted-foreground">
                {reviewer.secondary}
              </span>
            ) : null}
          </div>
        );
      },
    },
    {
      id: "actions",
      header: "Actions",
      align: "right",
      cell: (report) => (
        <Button asChild variant="secondary" size="sm">
          <Link
            to={`/reports/${report.id}`}
            aria-label={`Open details for ${fullName(report.employee)} report on ${formatDate(report.reportDate)}`}
          >
            Open Details
          </Link>
        </Button>
      ),
    },
  ];
}

export interface MyReportColumnOptions {
  canSubmit: boolean;
  currentUserId: string | undefined;
}

export function getMyReportColumns({
  canSubmit,
  currentUserId,
}: MyReportColumnOptions): DataTableColumn<DailyReportListItem>[] {
  return [
    {
      id: "report",
      header: "Report & Summary",
      cell: (report) => {
        const summary = reportSummaryText(report);
        return (
          <div className="flex max-w-sm min-w-0 flex-col gap-0.5">
            <span className="font-label text-label-sm text-primary tabular-nums">
              {reportVersionLabel(report)}
            </span>
            <span
              className={cn(
                "font-body text-body-sm",
                summary ? "text-foreground" : "text-muted-foreground",
              )}
            >
              {summary || "No accomplishments recorded yet."}
            </span>
          </div>
        );
      },
      sortValue: (report) => reportSummaryText(report),
      cellClassName: "min-w-[15rem] py-4",
    },
    {
      id: "reportDate",
      header: "Reporting Date",
      cell: (report) => (
        <span className="whitespace-nowrap font-body text-body-sm tabular-nums text-secondary-foreground">
          {formatDate(report.reportDate)}
        </span>
      ),
      sortValue: (report) => report.reportDate,
      cellClassName: "py-4",
    },
    {
      id: "status",
      header: "Status",
      cell: (report) => (
        <StatusBadge kind="daily_report" value={report.status} />
      ),
      sortValue: (report) => report.status,
      cellClassName: "whitespace-nowrap py-4",
    },
    {
      id: "feedback",
      header: "Reviewer Feedback",
      cell: (report) => <MyReportFeedback report={report} />,
      sortValue: (report) => reviewerFeedback(report).text,
      cellClassName: "py-4",
    },
    {
      id: "actions",
      header: "Actions",
      align: "right",
      cell: (report) => (
        <MyReportActions
          report={report}
          canSubmit={canSubmit}
          currentUserId={currentUserId}
        />
      ),
      cellClassName: "whitespace-nowrap py-4",
    },
  ];
}
