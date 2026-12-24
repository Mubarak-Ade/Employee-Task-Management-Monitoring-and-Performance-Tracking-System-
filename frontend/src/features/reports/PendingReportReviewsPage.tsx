import { useEffect, useState } from "react";
import { Link, Navigate, useSearchParams } from "react-router";
import {
  useMutation,
  useQueries,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import {
  CheckCircle2,
  Clock,
  ExternalLink,
  Inbox,
  RefreshCw,
} from "lucide-react";
import { toast } from "sonner";
import {
  ErrorState,
  PageContainer,
  PageHeader,
} from "@/components/shared/page";
import { StatusBadge } from "@/components/shared/status-badge";
import { Alert } from "@/components/ui/alert";
import { Avatar } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label, Textarea } from "@/components/ui/input";
import {
  getDailyReport,
  listDailyReports,
  reviewDailyReport,
} from "@/features/reports/api";
import { latestVersion } from "@/features/reports/helpers";
import { usePageTitle } from "@/hooks";
import { queryKeys } from "@/lib/api/keys";
import type {
  DailyReportListItem,
  DailyReportStatus,
  ReviewDecision,
} from "@/lib/api/types";
import { canReviewDailyReports } from "@/lib/permissions";
import {
  cn,
  errorMessage,
  formatDate,
  formatDateTime,
  fullName,
  initials,
} from "@/lib/utils";
import { useAuthStore } from "@/stores/auth-store";

const QUEUE_LIMIT = 10;
const HISTORY_LIMIT = 5;

const HISTORY_STATUSES: readonly DailyReportStatus[] = [
  "approved",
  "changes_requested",
  "rejected",
];

function reviewActionLabel(decision: ReviewDecision): string {
  switch (decision) {
    case "approved":
      return "Approved";
    case "rejected":
      return "Rejected";
    default:
      return "Changes Requested";
  }
}

export function PendingReportReviewsPage() {
  usePageTitle("Pending Report Reviews");
  const [searchParams, setSearchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const permissions = useAuthStore((state) => state.permissions);
  const canReview = canReviewDailyReports({ permissions });

  const page = Math.max(1, Number(searchParams.get("page") ?? "1") || 1);
  const reportParam = searchParams.get("report") ?? "";

  const [feedback, setFeedback] = useState("");
  const [feedbackError, setFeedbackError] = useState("");
  const [pendingDecision, setPendingDecision] =
    useState<ReviewDecision | null>(null);

  const queueQuery = useQuery({
    queryKey: queryKeys.reports.list({
      scope: "pending-queue",
      page,
      limit: QUEUE_LIMIT,
      status: "submitted",
    }),
    queryFn: () =>
      listDailyReports({
        page,
        limit: QUEUE_LIMIT,
        status: "submitted",
      }),
    enabled: canReview,
  });

  const historyQueries = useQueries({
    queries: HISTORY_STATUSES.map((status) => ({
      queryKey: queryKeys.reports.list({
        scope: `pending-history-${status}`,
        page: 1,
        limit: HISTORY_LIMIT,
        status,
      }),
      queryFn: () =>
        listDailyReports({ page: 1, limit: HISTORY_LIMIT, status }),
      enabled: canReview,
    })),
  });

  const queue = queueQuery.data?.items ?? [];
  const queueTotal = queueQuery.data?.pagination.total ?? null;
  const queueTotalPages = queueQuery.data?.pagination.totalPages ?? 0;
  const selectedId = reportParam || queue[0]?.id || "";

  const detailQuery = useQuery({
    queryKey: queryKeys.reports.detail(selectedId),
    queryFn: () => getDailyReport(selectedId),
    enabled: canReview && Boolean(selectedId),
  });

  useEffect(() => {
    setFeedback("");
    setFeedbackError("");
  }, [selectedId]);

  const mutation = useMutation({
    mutationFn: ({
      reportId,
      decision,
      note,
    }: {
      reportId: string;
      decision: ReviewDecision;
      note?: string;
    }) =>
      reviewDailyReport(reportId, {
        decision,
        ...(note ? { feedback: note } : {}),
      }),
  });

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
      toast.success(
        decision === "approved"
          ? "Daily report approved"
          : decision === "rejected"
            ? "Daily report rejected"
            : "Changes requested on daily report",
      );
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
      await queryClient.invalidateQueries({ queryKey: queryKeys.reports.all });
    } catch (error) {
      toast.error(
        errorMessage(error, "Unable to record the review decision."),
      );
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
                  queueQuery.error,
                  "Submitted daily reports could not be loaded.",
                )}
                onRetry={() => void queueQuery.refetch()}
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
                      onClick={() => selectReport(report.id)}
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
                  onClick={() => changeQueuePage(page - 1)}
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
                  onClick={() => changeQueuePage(page + 1)}
                >
                  Next
                </Button>
              </nav>
            ) : null}
          </article>
        </div>

        <div className="flex min-w-0 flex-col gap-6 lg:col-span-7">
          {!selectedId ? (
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
                  : queue.length === 0 && !queueError
                    ? "There are no submitted daily reports waiting for your review right now."
                    : "Choose a report from the review queue to inspect its contents and record a decision."}
              </p>
            </article>
          ) : detailQuery.isError ? (
            <ErrorState
              title="Unable to load report preview"
              message={errorMessage(
                detailQuery.error,
                "The selected daily report could not be loaded.",
              )}
              onRetry={() => void detailQuery.refetch()}
            />
          ) : detailQuery.isLoading || !detail ? (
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
          ) : !version ? (
            <Alert variant="warning" title="No submitted version available">
              This daily report has no submitted version to preview. Open the
              full report to inspect its current status.
            </Alert>
          ) : (
            <article className="flex flex-col gap-5 rounded-md border border-border bg-card p-5 shadow-sm sm:p-6">
              <div className="flex flex-col gap-3 border-b border-border pb-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex min-w-0 items-center gap-3">
                  <Avatar
                    initials={initials(
                      detail.employee.firstName,
                      detail.employee.lastName,
                    )}
                    size="md"
                  />
                  <div className="flex min-w-0 flex-col">
                    <h2 className="truncate font-headline text-headline-md text-foreground">
                      {fullName(detail.employee)}
                    </h2>
                    <span className="truncate font-body text-body-sm tabular-nums text-secondary-foreground">
                      Daily report ·{" "}
                      {formatDate(detail.reportDate, "MMM d, yyyy")} · Version{" "}
                      {version.version}
                    </span>
                  </div>
                </div>
                <Button
                  asChild
                  variant="secondary"
                  size="sm"
                  className="shrink-0 self-start sm:self-auto"
                >
                  <Link to={`/reports/${detail.id}`}>
                    <ExternalLink aria-hidden="true" />
                    Full Report
                  </Link>
                </Button>
              </div>

              <dl className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="flex flex-col gap-1 rounded border border-border bg-background p-3">
                  <dt className="font-label text-label-sm text-muted-foreground">
                    Reporting Date
                  </dt>
                  <dd className="font-label text-label-md tabular-nums text-foreground">
                    {formatDate(detail.reportDate, "MMM d, yyyy")}
                  </dd>
                </div>
                <div className="flex flex-col gap-1 rounded border border-border bg-background p-3">
                  <dt className="font-label text-label-sm text-muted-foreground">
                    Submitted
                  </dt>
                  <dd className="font-label text-label-md tabular-nums text-foreground">
                    {formatDateTime(
                      version.submittedAt ?? detail.updatedAt,
                    )}
                  </dd>
                </div>
                <div className="flex flex-col gap-1 rounded border border-border bg-background p-3">
                  <dt className="font-label text-label-sm text-muted-foreground">
                    Status
                  </dt>
                  <dd>
                    <StatusBadge
                      kind="daily_report"
                      value={detail.status}
                    />
                  </dd>
                </div>
              </dl>

              <section
                aria-label="Report preview"
                className="flex flex-col gap-3 rounded border border-border bg-background p-4"
              >
                <div className="flex flex-col gap-1">
                  <h3 className="font-label text-label-md text-secondary-foreground">
                    Report Preview
                  </h3>
                  <p className="whitespace-pre-line text-pretty font-body text-body-sm text-foreground">
                    {version.accomplishments?.trim() ||
                      "No accomplishments recorded."}
                  </p>
                </div>
                <dl className="grid grid-cols-1 gap-3 border-t border-border pt-3 sm:grid-cols-2">
                  <div className="flex flex-col gap-1">
                    <dt className="font-label text-label-sm text-muted-foreground">
                      Challenges &amp; Blockers
                    </dt>
                    <dd className="whitespace-pre-line text-pretty font-body text-body-sm text-secondary-foreground">
                      {version.challenges?.trim() ||
                        "No challenges recorded."}
                    </dd>
                  </div>
                  <div className="flex flex-col gap-1">
                    <dt className="font-label text-label-sm text-muted-foreground">
                      Outstanding Activities
                    </dt>
                    <dd className="whitespace-pre-line text-pretty font-body text-body-sm text-secondary-foreground">
                      {version.outstandingActivities?.trim() ||
                        "No outstanding activities recorded."}
                    </dd>
                  </div>
                  <div className="flex flex-col gap-1 sm:col-span-2">
                    <dt className="font-label text-label-sm text-muted-foreground">
                      Remarks
                    </dt>
                    <dd className="whitespace-pre-line text-pretty font-body text-body-sm text-secondary-foreground">
                      {version.remarks?.trim() || "No remarks recorded."}
                    </dd>
                  </div>
                </dl>
              </section>

              {canDecide ? (
                <div className="flex flex-col gap-2">
                  <Label htmlFor="pending-review-feedback">
                    Reviewer Comments
                  </Label>
                  <Textarea
                    id="pending-review-feedback"
                    rows={3}
                    value={feedback}
                    disabled={reviewBusy}
                    placeholder="Add approval notes or required revisions..."
                    aria-invalid={feedbackError ? true : undefined}
                    aria-describedby="pending-review-feedback-hint"
                    onChange={(event) => {
                      setFeedback(event.target.value);
                      if (feedbackError) setFeedbackError("");
                    }}
                  />
                  <p
                    id="pending-review-feedback-hint"
                    className="font-body text-label-sm text-muted-foreground"
                  >
                    Approval notes are optional. Rejecting or requesting
                    revisions requires feedback.
                  </p>
                  {feedbackError ? (
                    <p
                      role="alert"
                      className="font-body text-label-sm text-danger"
                    >
                      {feedbackError}
                    </p>
                  ) : null}
                </div>
              ) : (
                <Alert variant="info" title="Review already recorded">
                  This report is no longer awaiting review. Open the full report
                  to see its current status and review history.
                </Alert>
              )}

              {canDecide ? (
                <div className="flex flex-wrap items-center justify-end gap-3 border-t border-border pt-4">
                  <Button
                    type="button"
                    variant="danger-outline"
                    disabled={reviewBusy}
                    loading={pendingDecision === "rejected"}
                    onClick={() => void submitDecision("rejected")}
                  >
                    Reject
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    disabled={reviewBusy}
                    loading={pendingDecision === "changes_requested"}
                    onClick={() => void submitDecision("changes_requested")}
                  >
                    <RefreshCw aria-hidden="true" />
                    Request Revisions
                  </Button>
                  <Button
                    type="button"
                    disabled={reviewBusy}
                    loading={pendingDecision === "approved"}
                    onClick={() => void submitDecision("approved")}
                  >
                    <CheckCircle2 aria-hidden="true" />
                    Approve Report
                  </Button>
                </div>
              ) : null}
            </article>
          )}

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
                  onClick={() =>
                    void Promise.all(
                      historyQueries.map((result) => result.refetch()),
                    )
                  }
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
        </div>
      </section>
    </PageContainer>
  );
}
