import { Inbox } from "lucide-react";
import { ErrorState } from "@/components/shared/page";
import { Alert } from "@/components/ui/alert";
import { PendingReviewReportPreview } from "@/features/reports/components/PendingReviewReportPreview";
import type {
  DailyReportDetail,
  DailyReportVersion,
  ReviewDecision,
} from "@/lib/api/types";
import { errorMessage } from "@/lib/utils";

interface PendingReviewPreviewCardProps {
  selectedId: string;
  isError: boolean;
  error: unknown;
  isLoading: boolean;
  detail: DailyReportDetail | undefined;
  version: DailyReportVersion | null;
  queueLoading: boolean;
  queueLength: number;
  queueError: boolean;
  canDecide: boolean;
  feedback: string;
  feedbackError: string;
  reviewBusy: boolean;
  pendingDecision: ReviewDecision | null;
  onRetry: () => void;
  onFeedbackChange: (value: string) => void;
  onSubmitDecision: (decision: ReviewDecision) => void;
}

export function PendingReviewPreviewCard({
  selectedId,
  isError,
  error,
  isLoading,
  detail,
  version,
  queueLoading,
  queueLength,
  queueError,
  canDecide,
  feedback,
  feedbackError,
  reviewBusy,
  pendingDecision,
  onRetry,
  onFeedbackChange,
  onSubmitDecision,
}: PendingReviewPreviewCardProps) {
  if (!selectedId) {
    return (
      <article className="flex flex-col items-center gap-3 rounded-md border border-border bg-card p-8 text-center shadow-sm">
        <span className="flex size-11 items-center justify-center rounded-md bg-surface-secondary text-muted-foreground">
          <Inbox className="size-5" aria-hidden="true" />
        </span>
        <h2 className="font-headline text-headline-md text-foreground">
          No report selected
        </h2>
        <p className="max-w-md font-body text-body-sm text-secondary-foreground">
          {queueLoading
            ? "Loading reports awaiting review."
            : queueLength === 0 && !queueError
              ? "There are no submitted daily reports waiting for your review right now."
              : "Choose a report from the review queue to inspect its contents and record a decision."}
        </p>
      </article>
    );
  }

  if (isError) {
    return (
      <ErrorState
        title="Unable to load report preview"
        message={errorMessage(
          error,
          "The selected daily report could not be loaded.",
        )}
        onRetry={onRetry}
      />
    );
  }

  if (isLoading || !detail) {
    return (
      <article
        role="status"
        aria-label="Loading report preview"
        className="flex flex-col gap-4 rounded-md border border-border bg-card p-5 shadow-sm sm:p-6"
      >
        <span className="sr-only">Loading report preview...</span>
        <div className="h-12 w-52 animate-pulse rounded bg-surface-secondary" />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {Array.from({ length: 3 }).map((_, index) => (
            <div
              key={index}
              className="h-20 animate-pulse rounded border border-border bg-background"
            />
          ))}
        </div>
        <div className="h-40 animate-pulse rounded border border-border bg-background" />
      </article>
    );
  }

  if (!version) {
    return (
      <Alert variant="warning" title="No submitted version available">
        This daily report has no submitted version to preview. Open the
        full report to inspect its current status.
      </Alert>
    );
  }

  return (
    <PendingReviewReportPreview
      detail={detail}
      version={version}
      canDecide={canDecide}
      feedback={feedback}
      feedbackError={feedbackError}
      reviewBusy={reviewBusy}
      pendingDecision={pendingDecision}
      onFeedbackChange={onFeedbackChange}
      onSubmitDecision={onSubmitDecision}
    />
  );
}
