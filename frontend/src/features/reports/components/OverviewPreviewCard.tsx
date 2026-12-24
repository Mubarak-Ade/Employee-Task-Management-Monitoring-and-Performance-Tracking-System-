import { Link } from "react-router";
import {
  ArrowRight,
  CheckCircle2,
  ClipboardList,
  FilePlus2,
} from "lucide-react";
import { EmptyState, ErrorState } from "@/components/shared/page";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { DailyReportListItem } from "@/lib/api/types";
import { errorMessage, formatDate, formatDateTime, fullName } from "@/lib/utils";

interface OverviewPreviewCardProps {
  canReview: boolean;
  canSubmit: boolean;
  reports: DailyReportListItem[];
  isLoading: boolean;
  isError: boolean;
  error: unknown;
  onRetry: () => void;
}

export function OverviewPreviewCard({
  canReview,
  canSubmit,
  reports,
  isLoading,
  isError,
  error,
  onRetry,
}: OverviewPreviewCardProps) {
  return (
    <Card className="lg:col-span-2">
      <CardHeader className="flex flex-row items-center justify-between gap-2">
        <CardTitle>{canReview ? "Awaiting Review" : "Your Drafts"}</CardTitle>
        <Button asChild variant="ghost" size="sm">
          <Link to={canReview ? "/reports/pending" : "/reports/my"}>
            View all
            <ArrowRight aria-hidden="true" />
          </Link>
        </Button>
      </CardHeader>
      <CardContent>
        {!canReview && !canSubmit ? (
          <p className="font-body text-body-sm text-muted-foreground">
            No report actions are available for your role.
          </p>
        ) : isLoading ? (
          <div className="flex flex-col gap-2">
            {Array.from({ length: 3 }).map((_, index) => (
              <div key={index} className="h-14 animate-pulse rounded-sm bg-surface-secondary" />
            ))}
          </div>
        ) : isError ? (
          <ErrorState
            title="Unable to load reports"
            message={errorMessage(error, "Reports could not be loaded.")}
            onRetry={onRetry}
          />
        ) : reports.length === 0 ? (
          <EmptyState
            title={canReview ? "No submitted reports awaiting review" : "No draft reports"}
            description={
              canReview
                ? "Submitted reports from your review scope will appear here."
                : "Start a daily report to record accomplishments and assignment activity."
            }
            icon={
              canReview ? (
                <CheckCircle2 className="size-5" aria-hidden="true" />
              ) : (
                <ClipboardList className="size-5" aria-hidden="true" />
              )
            }
            action={
              canSubmit && !canReview ? (
                <Button asChild size="sm">
                  <Link to="/reports/new">
                    <FilePlus2 aria-hidden="true" />
                    New Daily Report
                  </Link>
                </Button>
              ) : null
            }
          />
        ) : (
          <ul className="flex flex-col gap-2">
            {reports.map((report) => (
              <li key={report.id}>
                <Link
                  to={`/reports/${report.id}`}
                  className="flex flex-col gap-1 rounded-sm border border-border bg-surface-secondary/40 px-3 py-2.5 transition-colors hover:border-primary/40 hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:flex-row sm:items-center sm:justify-between"
                >
                  <span className="flex min-w-0 flex-col">
                    <span className="truncate font-label text-label-md text-foreground">
                      {fullName(report.employee)} · {formatDate(report.reportDate)}
                    </span>
                    <span className="truncate font-body text-label-sm text-muted-foreground">
                      Updated {formatDateTime(report.updatedAt)}
                      {report.latestVersion
                        ? ` · Version ${report.latestVersion.version}`
                        : ""}
                    </span>
                  </span>
                  <span className="flex shrink-0 items-center gap-2">
                    <StatusBadge kind="daily_report" value={report.status} />
                    <ArrowRight className="size-4 text-muted-foreground" aria-hidden="true" />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
