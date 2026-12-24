import { StatusBadge } from "@/components/shared/status-badge";
import { MyReportActions } from "@/features/reports/components/MyReportActions";
import { MyReportFeedback } from "@/features/reports/components/MyReportFeedback";
import { reportSummaryText, reportVersionLabel } from "@/features/reports/helpers";
import type { DailyReportListItem } from "@/lib/api/types";
import { cn, formatDate } from "@/lib/utils";

interface MyReportMobileCardProps {
  report: DailyReportListItem;
  canSubmit: boolean;
  currentUserId: string | undefined;
}

export function MyReportMobileCard({
  report,
  canSubmit,
  currentUserId,
}: MyReportMobileCardProps) {
  const summary = reportSummaryText(report);
  return (
    <article
      className="flex flex-col gap-4 rounded-md border border-border bg-card p-4 shadow-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-label text-label-sm text-primary tabular-nums">
          {reportVersionLabel(report)}
        </span>
        <StatusBadge
          kind="daily_report"
          value={report.status}
        />
      </div>
      <p
        className={cn(
          "font-body text-body-md",
          summary
            ? "text-foreground"
            : "text-muted-foreground",
        )}
      >
        {summary || "No accomplishments recorded yet."}
      </p>
      <dl className="flex flex-col gap-3">
        <div className="flex flex-col gap-1">
          <dt className="font-label text-label-sm uppercase tracking-wide text-muted-foreground">
            Reporting Date
          </dt>
          <dd className="font-body text-body-sm tabular-nums text-secondary-foreground">
            {formatDate(report.reportDate)}
          </dd>
        </div>
        <div className="flex flex-col gap-1">
          <dt className="font-label text-label-sm uppercase tracking-wide text-muted-foreground">
            Reviewer Feedback
          </dt>
          <dd>
            <MyReportFeedback report={report} wrap />
          </dd>
        </div>
      </dl>
      <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border pt-3">
        <MyReportActions
          report={report}
          canSubmit={canSubmit}
          currentUserId={currentUserId}
          touch
        />
      </div>
    </article>
  );
}
