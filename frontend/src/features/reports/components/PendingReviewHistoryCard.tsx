import { Link } from "react-router";
import { RefreshCw } from "lucide-react";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { reviewActionLabel } from "@/features/reports/helpers";
import type { DailyReportListItem } from "@/lib/api/types";
import { formatDate, formatDateTime, fullName } from "@/lib/utils";

type ReviewedReport = DailyReportListItem & {
  latestReview: NonNullable<DailyReportListItem["latestReview"]>;
};

interface PendingReviewHistoryCardProps {
  historyItems: ReviewedReport[];
  historyLoading: boolean;
  historyError: boolean;
  onRetryHistory: () => void;
}

export function PendingReviewHistoryCard({
  historyItems,
  historyLoading,
  historyError,
  onRetryHistory,
}: PendingReviewHistoryCardProps) {
  return (
    <article className="flex flex-col gap-4 rounded-md border border-border bg-card p-5 shadow-sm sm:p-6">
      <h2 className="font-headline text-headline-md text-foreground">
        Review History
      </h2>

      {historyError ? (
        <div className="flex flex-col gap-2">
          <p className="font-body text-body-sm text-secondary-foreground">
            Review history could not be loaded.
          </p>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            className="self-start"
            onClick={onRetryHistory}
          >
            <RefreshCw aria-hidden="true" />
            Retry history
          </Button>
        </div>
      ) : historyLoading && historyItems.length === 0 ? (
        <div
          role="status"
          aria-label="Loading review history"
          className="flex flex-col gap-3"
        >
          <span className="sr-only">Loading review history...</span>
          {Array.from({ length: 2 }).map((_, index) => (
            <div
              key={index}
              className="h-12 animate-pulse rounded bg-surface-secondary"
            />
          ))}
        </div>
      ) : historyItems.length === 0 ? (
        <p className="font-body text-body-sm text-secondary-foreground">
          No reviewed reports yet. Decisions you record will appear here.
        </p>
      ) : (
        <ul className="divide-y divide-border">
          {historyItems.map((report) => {
            const review = report.latestReview;
            return (
              <li
                key={report.id}
                className="first:pt-0 last:pb-0"
              >
                <Link
                  to={`/reports/${report.id}`}
                  className="flex items-center justify-between gap-4 py-3 transition-colors hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <span className="flex min-w-0 flex-col">
                    <span className="truncate font-label text-label-md text-foreground">
                      {fullName(report.employee)} ·{" "}
                      {formatDate(report.reportDate, "MMM d, yyyy")}
                    </span>
                    <span className="break-words font-body text-body-sm text-muted-foreground sm:truncate">
                      {reviewActionLabel(review.decision)} by{" "}
                      {fullName(review.reviewer)} ·{" "}
                      {formatDateTime(review.reviewedAt)}
                    </span>
                  </span>
                  <StatusBadge
                    kind="review"
                    value={review.decision}
                    className="shrink-0"
                  />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </article>
  );
}
