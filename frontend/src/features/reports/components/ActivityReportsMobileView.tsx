import type { ReactNode } from "react";
import { Link } from "react-router";
import { Inbox } from "lucide-react";
import { EmptyState, Pagination } from "@/components/shared/page";
import { StatusBadge } from "@/components/shared/status-badge";
import { Avatar } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { reportSummaryText, reviewerSummary } from "@/features/reports/helpers";
import type { DailyReportListItem, PaginatedResult } from "@/lib/api/types";
import { canViewEmployee, type PermissionHolder } from "@/lib/permissions";
import {
  cn,
  formatDate,
  formatDateTime,
  fullName,
  initials,
} from "@/lib/utils";

interface ActivityReportsMobileViewProps {
  reports: DailyReportListItem[];
  isLoading: boolean;
  holder: PermissionHolder;
  currentUserId: string | undefined;
  emptyTitle: string;
  emptyDescription: string;
  emptyAction: ReactNode;
  pagination: PaginatedResult<DailyReportListItem>["pagination"] | undefined;
  onPageChange: (page: number) => void;
}

export function ActivityReportsMobileView({
  reports,
  isLoading,
  holder,
  currentUserId,
  emptyTitle,
  emptyDescription,
  emptyAction,
  pagination,
  onPageChange,
}: ActivityReportsMobileViewProps) {
  if (isLoading) {
    return (
      <div
        role="status"
        aria-label="Loading activity reports"
        className="flex flex-col gap-4"
      >
        <span className="sr-only">Loading activity reports...</span>
        {Array.from({ length: 3 }).map((_, index) => (
          <div
            key={index}
            className="h-52 animate-pulse rounded-md border border-border bg-card"
          />
        ))}
      </div>
    );
  }

  if (reports.length === 0) {
    return (
      <div className="rounded-md border border-border bg-card shadow-sm">
        <EmptyState
          title={emptyTitle}
          description={emptyDescription}
          icon={<Inbox className="size-5" aria-hidden="true" />}
          action={emptyAction}
        />
      </div>
    );
  }

  return (
    <>
      <section
        aria-label="Activity reports"
        className="flex flex-col gap-4"
      >
        {reports.map((report) => {
          const canOpenEmployee = canViewEmployee(holder, {
            id: report.employeeId,
            departmentId: report.employee.departmentId,
          });
          const reviewer = reviewerSummary(report);
          return (
            <article
              key={report.id}
              className="flex flex-col gap-4 rounded-md border border-border bg-card p-4 shadow-sm"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  <Avatar
                    initials={initials(
                      report.employee.firstName,
                      report.employee.lastName,
                    )}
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
                    <span className="block font-body text-label-sm text-muted-foreground">
                      {report.latestVersion
                        ? `Version ${report.latestVersion.version}`
                        : "No version recorded"}
                    </span>
                  </div>
                </div>
                <StatusBadge
                  kind="daily_report"
                  value={report.status}
                />
              </div>

              <p className="font-body text-body-sm text-foreground">
                {reportSummaryText(report) || "No accomplishments recorded."}
              </p>

              <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="flex flex-col gap-1">
                  <dt className="font-label text-label-sm uppercase tracking-wide text-muted-foreground">
                    Reporting Date
                  </dt>
                  <dd className="font-body text-body-sm tabular-nums text-secondary-foreground">
                    {formatDate(report.reportDate, "MMM d, yyyy")}
                  </dd>
                </div>
                <div className="flex flex-col gap-1">
                  <dt className="font-label text-label-sm uppercase tracking-wide text-muted-foreground">
                    Submitted
                  </dt>
                  <dd className="font-body text-body-sm tabular-nums text-secondary-foreground">
                    {report.latestVersion?.submittedAt
                      ? formatDateTime(report.latestVersion.submittedAt)
                      : "Not submitted"}
                  </dd>
                </div>
                <div className="flex flex-col gap-1 sm:col-span-2">
                  <dt className="font-label text-label-sm uppercase tracking-wide text-muted-foreground">
                    Reviewer
                  </dt>
                  <dd
                    className={cn(
                      "font-body text-body-sm",
                      reviewer.tone === "warning"
                        ? "text-warning"
                        : reviewer.tone === "muted"
                          ? "text-muted-foreground"
                          : "text-foreground",
                    )}
                  >
                    {reviewer.primary}
                    {reviewer.secondary
                      ? ` · ${reviewer.secondary}`
                      : ""}
                  </dd>
                </div>
              </dl>

              <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border pt-3">
                <Button asChild variant="secondary" size="md">
                  <Link
                    to={`/reports/${report.id}`}
                    aria-label={`Open details for ${fullName(report.employee)} report on ${formatDate(report.reportDate)}`}
                  >
                    Open Details
                  </Link>
                </Button>
              </div>
            </article>
          );
        })}
      </section>
      {pagination ? (
        <div className="overflow-hidden rounded-md border border-border bg-card shadow-sm [&>nav]:border-t-0">
          <Pagination
            pagination={pagination}
            itemLabel="activity reports"
            onPageChange={onPageChange}
          />
        </div>
      ) : null}
    </>
  );
}
