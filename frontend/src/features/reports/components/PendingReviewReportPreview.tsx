import { Link } from "react-router";
import {
  CheckCircle2,
  ExternalLink,
  RefreshCw,
} from "lucide-react";
import { StatusBadge } from "@/components/shared/status-badge";
import { Alert } from "@/components/ui/alert";
import { Avatar } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label, Textarea } from "@/components/ui/input";
import type {
  DailyReportDetail,
  DailyReportVersion,
  ReviewDecision,
} from "@/lib/api/types";
import { formatDate, formatDateTime, fullName, initials } from "@/lib/utils";

interface PendingReviewReportPreviewProps {
  detail: DailyReportDetail;
  version: DailyReportVersion;
  canDecide: boolean;
  feedback: string;
  feedbackError: string;
  reviewBusy: boolean;
  pendingDecision: ReviewDecision | null;
  onFeedbackChange: (value: string) => void;
  onSubmitDecision: (decision: ReviewDecision) => void;
}

export function PendingReviewReportPreview({
  detail,
  version,
  canDecide,
  feedback,
  feedbackError,
  reviewBusy,
  pendingDecision,
  onFeedbackChange,
  onSubmitDecision,
}: PendingReviewReportPreviewProps) {
  return (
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
            onChange={(event) => onFeedbackChange(event.target.value)}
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
            onClick={() => onSubmitDecision("rejected")}
          >
            Reject
          </Button>
          <Button
            type="button"
            variant="secondary"
            disabled={reviewBusy}
            loading={pendingDecision === "changes_requested"}
            onClick={() => onSubmitDecision("changes_requested")}
          >
            <RefreshCw aria-hidden="true" />
            Request Revisions
          </Button>
          <Button
            type="button"
            disabled={reviewBusy}
            loading={pendingDecision === "approved"}
            onClick={() => onSubmitDecision("approved")}
          >
            <CheckCircle2 aria-hidden="true" />
            Approve Report
          </Button>
        </div>
      ) : null}
    </article>
  );
}
