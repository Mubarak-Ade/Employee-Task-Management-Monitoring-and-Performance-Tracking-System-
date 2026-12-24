import { useEffect, useState } from "react";
import { Navigate, useSearchParams } from "react-router";
import { Clock } from "lucide-react";
import { PageContainer, PageHeader } from "@/components/shared/page";
import { PendingReviewHistoryCard } from "@/features/reports/components/PendingReviewHistoryCard";
import { PendingReviewPreviewCard } from "@/features/reports/components/PendingReviewPreviewCard";
import { PendingReviewQueueCard } from "@/features/reports/components/PendingReviewQueueCard";
import { latestVersion } from "@/features/reports/helpers";
import {
  useDailyReportDetailQuery,
  usePendingReviewDecisionMutation,
  usePendingReviewHistoryQueries,
  usePendingReviewQueueQuery,
} from "@/features/reports/queries";
import { usePageTitle } from "@/hooks";
import type { DailyReportListItem, ReviewDecision } from "@/lib/api/types";
import { canReviewDailyReports } from "@/lib/permissions";
import { useAuthStore } from "@/stores/auth-store";

const HISTORY_LIMIT = 5;

export function PendingReportReviewsPage() {
  usePageTitle("Pending Report Reviews");
  const [searchParams, setSearchParams] = useSearchParams();
  const permissions = useAuthStore((state) => state.permissions);
  const canReview = canReviewDailyReports({ permissions });

  const page = Math.max(1, Number(searchParams.get("page") ?? "1") || 1);
  const reportParam = searchParams.get("report") ?? "";

  const [feedback, setFeedback] = useState("");
  const [feedbackError, setFeedbackError] = useState("");
  const [pendingDecision, setPendingDecision] =
    useState<ReviewDecision | null>(null);

  const queueQuery = usePendingReviewQueueQuery(page, canReview);
  const historyQueries = usePendingReviewHistoryQueries(canReview);

  const queue = queueQuery.data?.items ?? [];
  const queueTotal = queueQuery.data?.pagination.total ?? null;
  const queueTotalPages = queueQuery.data?.pagination.totalPages ?? 0;
  const selectedId = reportParam || queue[0]?.id || "";

  const detailQuery = useDailyReportDetailQuery(
    selectedId,
    canReview && Boolean(selectedId),
  );

  useEffect(() => {
    setFeedback("");
    setFeedbackError("");
  }, [selectedId]);

  const mutation = usePendingReviewDecisionMutation();

  if (!canReview) {
    return <Navigate to="/403" replace />;
  }

  const queueError = queueQuery.isError;
  const queueLoading = queueQuery.isLoading;

  const selectReport = (reportId: string) => {
    setSearchParams(
      (previous) => {
        const next = new URLSearchParams(previous);
        next.set("report", reportId);
        return next;
      },
      { replace: true },
    );
  };

  const changeQueuePage = (nextPage: number) => {
    setSearchParams(
      (previous) => {
        const next = new URLSearchParams(previous);
        if (nextPage > 1) next.set("page", String(nextPage));
        else next.delete("page");
        next.delete("report");
        return next;
      },
      { replace: true },
    );
  };

  const submitDecision = async (decision: ReviewDecision) => {
    if (!selectedId || !detailQuery.data) return;
    const trimmed = feedback.trim();
    if (decision !== "approved" && !trimmed) {
      setFeedbackError(
        decision === "rejected"
          ? "Feedback is required when rejecting a report."
          : "Feedback is required when requesting revisions.",
      );
      return;
    }
    setFeedbackError("");
    setPendingDecision(decision);
    const currentIndex = queue.findIndex((item) => item.id === selectedId);
    const nextReport =
      currentIndex >= 0
        ? queue.find((item) => item.id !== selectedId)
        : queue[0];
    try {
      await mutation.mutateAsync({
        reportId: selectedId,
        decision,
        note: trimmed || undefined,
      });
      setSearchParams(
        (previous) => {
          const next = new URLSearchParams(previous);
          if (nextReport) {
            next.set("report", nextReport.id);
          } else {
            next.delete("report");
            if (page > 1) {
              if (page > 2) next.set("page", String(page - 1));
              else next.delete("page");
            }
          }
          return next;
        },
        { replace: true },
      );
    } catch {
      // Error feedback is handled by the mutation hook.
    } finally {
      setPendingDecision(null);
    }
  };

  const historyItems = historyQueries
    .flatMap((result) => result.data?.items ?? [])
    .filter(
      (
        item,
      ): item is DailyReportListItem & {
        latestReview: NonNullable<DailyReportListItem["latestReview"]>;
      } => Boolean(item.latestReview),
    )
    .sort(
      (left, right) =>
        new Date(right.latestReview.reviewedAt).getTime() -
        new Date(left.latestReview.reviewedAt).getTime(),
    )
    .slice(0, HISTORY_LIMIT);
  const historyLoading = historyQueries.some((result) => result.isLoading);
  const historyError = historyQueries.some((result) => result.isError);

  const detail = detailQuery.data;
  const version = latestVersion(detail);
  const canDecide =
    detail?.status === "submitted" && version?.reviewState === "pending";
  const reviewBusy = mutation.isPending || pendingDecision !== null;

  const showQueuePagination = page > 1 || queueTotalPages > 1;

  return (
    <PageContainer>
      <PageHeader
        title="Pending Report Reviews"
        description="Inspect submitted activity reports, review progress updates, and approve, reject, or request revisions."
        breadcrumbs={[
          { label: "Activity Reports Overview", to: "/reports" },
          { label: "Pending Report Reviews" },
        ]}
        breadcrumbsBack
        actions={
          <span className="inline-flex items-center gap-2 whitespace-nowrap rounded-sm border border-warning bg-card px-3 py-2 text-warning">
            <Clock className="size-4" aria-hidden="true" />
            <span
              className="font-label text-label-md tabular-nums"
              aria-live="polite"
            >
              {queueError
                ? "Queue unavailable"
                : queueLoading || queueTotal === null
                  ? "Loading queue…"
                  : `${queueTotal} Awaiting Review`}
            </span>
          </span>
        }
      />

      <section
        aria-label="Pending report review workspace"
        className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12"
      >
        <div className="flex min-w-0 flex-col gap-4 lg:col-span-5">
          <PendingReviewQueueCard
            queue={queue}
            queueError={queueError}
            queueErrorValue={queueQuery.error}
            queueLoading={queueLoading}
            queueTotal={queueTotal}
            queueTotalPages={queueTotalPages}
            selectedId={selectedId}
            page={page}
            showQueuePagination={showQueuePagination}
            onRetry={() => void queueQuery.refetch()}
            onSelectReport={selectReport}
            onChangePage={changeQueuePage}
          />
        </div>

        <div className="flex min-w-0 flex-col gap-6 lg:col-span-7">
          <PendingReviewPreviewCard
            selectedId={selectedId}
            isError={detailQuery.isError}
            error={detailQuery.error}
            isLoading={detailQuery.isLoading}
            detail={detail}
            version={version}
            queueLoading={queueLoading}
            queueLength={queue.length}
            queueError={queueError}
            canDecide={canDecide}
            feedback={feedback}
            feedbackError={feedbackError}
            reviewBusy={reviewBusy}
            pendingDecision={pendingDecision}
            onRetry={() => void detailQuery.refetch()}
            onFeedbackChange={(value) => {
              setFeedback(value);
              if (feedbackError) setFeedbackError("");
            }}
            onSubmitDecision={(decision) => void submitDecision(decision)}
          />

          <PendingReviewHistoryCard
            historyItems={historyItems}
            historyLoading={historyLoading}
            historyError={historyError}
            onRetryHistory={() =>
              void Promise.all(historyQueries.map((result) => result.refetch()))
            }
          />
        </div>
      </section>
    </PageContainer>
  );
}
