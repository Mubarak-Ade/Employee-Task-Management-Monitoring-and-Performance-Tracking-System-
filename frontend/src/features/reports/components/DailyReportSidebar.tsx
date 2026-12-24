import {
  CheckCircle2,
  FileText,
  RefreshCw,
} from "lucide-react";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import {
  Avatar,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { VersionReviewWithNumber } from "@/features/reports/helpers";
import type {
  DailyReportDetail,
  DailyReportVersion,
} from "@/lib/api/types";
import {
  formatDate,
  formatDateTime,
  fullName,
  initials,
} from "@/lib/utils";

export function DailyReportSidebar({
  report,
  latest,
  latestReview,
  versions,
  canReviewLatest,
  canRevise,
  revisionPending,
  onReview,
  onRevision,
}: {
  report: DailyReportDetail;
  latest: DailyReportVersion | null;
  latestReview: VersionReviewWithNumber | null;
  versions: DailyReportVersion[];
  canReviewLatest: boolean;
  canRevise: boolean;
  revisionPending: boolean;
  onReview: () => void;
  onRevision: () => void;
}) {
  return (
    <aside className="flex flex-col gap-6">
      <Card>
        <CardHeader>
          <CardTitle>Report Summary</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div className="flex items-center gap-3">
            <Avatar
              initials={initials(
                report.employee.firstName,
                report.employee.lastName,
              )}
            />
            <div className="min-w-0">
              <p className="truncate font-label text-label-md text-foreground">
                {fullName(report.employee)}
              </p>
              <p className="truncate font-body text-label-sm text-muted-foreground">
                {report.employee.email}
              </p>
            </div>
          </div>
          <dl className="flex flex-col gap-2.5 border-t border-border pt-4 font-body text-body-sm">
            <div className="flex items-center justify-between gap-3">
              <dt className="text-muted-foreground">Status</dt>
              <dd>
                <StatusBadge kind="daily_report" value={report.status} />
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-muted-foreground">Report date</dt>
              <dd className="text-foreground">
                {formatDate(report.reportDate, "MMM d, yyyy")}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-muted-foreground">Versions</dt>
              <dd className="tabular-nums text-foreground">
                {versions.length}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-muted-foreground">Submitted</dt>
              <dd className="text-foreground">
                {formatDateTime(latest?.submittedAt)}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-muted-foreground">Last updated</dt>
              <dd className="text-foreground">
                {formatDateTime(report.updatedAt)}
              </dd>
            </div>
          </dl>
        </CardContent>
      </Card>

      {latestReview ? (
        <Card>
          <CardHeader>
            <CardTitle>Latest Review</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge kind="review" value={latestReview.decision} />
              <span className="font-body text-label-sm text-muted-foreground">
                Version {latestReview.version}
              </span>
            </div>
            <p className="font-body text-body-sm text-secondary-foreground">
              {fullName(latestReview.reviewer)} ·{" "}
              {formatDateTime(latestReview.reviewedAt)}
            </p>
            {latestReview.feedback ? (
              <div className="flex flex-col gap-1 border-t border-border pt-3">
                <span className="font-label text-label-sm uppercase tracking-wide text-muted-foreground">
                  Feedback
                </span>
                <p className="whitespace-pre-line font-body text-body-sm text-foreground">
                  {latestReview.feedback}
                </p>
              </div>
            ) : null}
          </CardContent>
        </Card>
      ) : null}

      {canReviewLatest ? (
        <Card>
          <CardHeader>
            <CardTitle>Supervisor Review</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <p className="font-body text-body-sm text-secondary-foreground">
              Version {latest?.version} was submitted{" "}
              {formatDateTime(latest?.submittedAt)} and is awaiting your
              decision. Approving finalizes the report; rejecting or requesting
              changes lets the employee submit a revised version.
            </p>
            <Button type="button" onClick={onReview}>
              <CheckCircle2 aria-hidden="true" />
              Review Report
            </Button>
          </CardContent>
        </Card>
      ) : null}

      {canRevise ? (
        <Card>
          <CardHeader>
            <CardTitle>Next Step</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <p className="font-body text-body-sm text-secondary-foreground">
              Start a new draft revision to update this report. The latest
              content and assignment entries are copied into the draft; previous
              attachments are not carried over.
            </p>
            <Button
              type="button"
              variant="secondary"
              disabled={revisionPending}
              onClick={onRevision}
            >
              <RefreshCw aria-hidden="true" />
              New Revision
            </Button>
          </CardContent>
        </Card>
      ) : null}

      {report.status === "approved" ? (
        <Card>
          <CardContent className="flex items-start gap-2 p-4 font-body text-body-sm text-secondary-foreground">
            <FileText
              className="mt-0.5 size-4 shrink-0 text-success"
              aria-hidden="true"
            />
            This daily report has been approved and is final.
          </CardContent>
        </Card>
      ) : null}
    </aside>
  );
}
