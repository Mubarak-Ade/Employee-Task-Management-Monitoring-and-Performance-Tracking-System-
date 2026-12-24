import { CheckCircle2 } from "lucide-react";
import { ErrorState } from "@/components/shared/page";
import { StatusBadge } from "@/components/shared/status-badge";
import { Avatar } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import type { DailyReportListItem } from "@/lib/api/types";
import {
  cn,
  errorMessage,
  formatDate,
  formatDateTime,
  fullName,
  initials,
} from "@/lib/utils";

interface PendingReviewQueueCardProps {
  queue: DailyReportListItem[];
  queueError: boolean;
  queueErrorValue: unknown;
  queueLoading: boolean;
  queueTotal: number | null;
  queueTotalPages: number;
  selectedId: string;
  page: number;
  showQueuePagination: boolean;
  onRetry: () => void;
  onSelectReport: (reportId: string) => void;
  onChangePage: (nextPage: number) => void;
}

export function PendingReviewQueueCard({
  queue,
  queueError,
  queueErrorValue,
  queueLoading,
  queueTotal,
  queueTotalPages,
  selectedId,
  page,
  showQueuePagination,
  onRetry,
  onSelectReport,
  onChangePage,
}: PendingReviewQueueCardProps) {
  return (
    <article className="flex flex-col gap-4 rounded-md border border-border bg-card p-5 shadow-sm">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-headline text-headline-md text-foreground">
          Review Queue
        </h2>
        {queueTotal !== null && !queueError ? (
          <span className="font-body text-body-sm tabular-nums text-muted-foreground">
            {queueTotal} pending
          </span>
        ) : null}
      </div>

      {queueError ? (
        <ErrorState
          title="Unable to load review queue"
          message={errorMessage(
            queueErrorValue,
            "Submitted daily reports could not be loaded.",
          )}
          onRetry={onRetry}
          className="px-4 py-8"
        />
      ) : queueLoading ? (
        <div
          role="status"
          aria-label="Loading review queue"
          className="flex flex-col gap-3"
        >
          <span className="sr-only">Loading review queue...</span>
          {Array.from({ length: 3 }).map((_, index) => (
            <div
              key={index}
              className="h-28 animate-pulse rounded border border-border bg-background"
            />
          ))}
        </div>
      ) : queue.length === 0 ? (
        <div className="flex flex-col items-center gap-2 px-4 py-8 text-center">
          <span className="flex size-10 items-center justify-center rounded-full bg-success-tint text-success">
            <CheckCircle2 className="size-5" aria-hidden="true" />
          </span>
          <h3 className="font-headline text-headline-sm text-foreground">
            No reports awaiting review
          </h3>
          <p className="max-w-sm font-body text-body-sm text-secondary-foreground">
            All pending activity reports in your review scope have been
            reviewed.
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {queue.map((report) => {
            const isSelected = report.id === selectedId;
            const summary =
              report.latestVersion?.accomplishments?.trim() ||
              "No accomplishments recorded.";
            return (
              <button
                key={report.id}
                type="button"
                aria-pressed={isSelected}
                onClick={() => onSelectReport(report.id)}
                className={cn(
                  "flex w-full flex-col gap-2 rounded border p-4 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  isSelected
                    ? "border-primary bg-primary-tint"
                    : "border-border bg-background hover:bg-surface-hover",
                )}
              >
                <span className="flex items-center justify-between gap-2">
                  <span className="flex min-w-0 items-center gap-2">
                    <Avatar
                      initials={initials(
                        report.employee.firstName,
                        report.employee.lastName,
                      )}
                      size="sm"
                    />
                    <span className="truncate font-label text-label-md text-foreground">
                      {fullName(report.employee)}
                    </span>
                  </span>
                  <StatusBadge
                    kind="daily_report"
                    value={report.status}
                    className="shrink-0"
                  />
                </span>
                <span className="truncate font-label text-label-md text-foreground">
                  Daily report ·{" "}
                  {formatDate(report.reportDate, "MMM d, yyyy")}
                </span>
                <span className="truncate font-body text-body-sm tabular-nums text-secondary-foreground">
                  {report.latestVersion
                    ? `Version ${report.latestVersion.version} · `
                    : ""}
                  Submitted{" "}
                  {formatDateTime(
                    report.latestVersion?.submittedAt ??
                      report.updatedAt,
                  )}
                </span>
                <span className="line-clamp-2 font-body text-body-sm text-secondary-foreground">
                  {summary}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {showQueuePagination && !queueError ? (
        <nav
          aria-label="Review queue pagination"
          className="flex items-center justify-between gap-3 border-t border-border pt-3"
        >
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={queueLoading || page <= 1}
            onClick={() => onChangePage(page - 1)}
          >
            Previous
          </Button>
          <span className="font-label text-label-md tabular-nums text-secondary-foreground">
            Page {page} of {Math.max(1, queueTotalPages)}
          </span>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={queueLoading || page >= Math.max(1, queueTotalPages)}
            onClick={() => onChangePage(page + 1)}
          >
            Next
          </Button>
        </nav>
      ) : null}
    </article>
  );
}
