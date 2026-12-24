import { Link } from "react-router";
import { Button } from "@/components/ui/button";
import type { DailyReportListItem } from "@/lib/api/types";
import { cn, formatDate } from "@/lib/utils";

interface MyReportActionsProps {
  report: DailyReportListItem;
  canSubmit: boolean;
  currentUserId: string | undefined;
  touch?: boolean;
}

export function MyReportActions({
  report,
  canSubmit,
  currentUserId,
  touch = false,
}: MyReportActionsProps) {
  const isOwnDraft =
    canSubmit &&
    report.employeeId === currentUserId &&
    report.status === "draft";
  const dateLabel = formatDate(report.reportDate);
  const buttonSizeClass = touch
    ? "h-8 px-3 text-label-sm"
    : "h-7 px-3 text-label-sm";
  return (
    <div className="inline-flex items-center justify-end gap-2">
      {isOwnDraft ? (
        <Button asChild size="sm" className={buttonSizeClass}>
          <Link
            to={`/reports/${report.id}/edit`}
            aria-label={`Edit draft report for ${dateLabel}`}
          >
            Edit
          </Link>
        </Button>
      ) : null}
      <Button
        asChild
        variant="secondary"
        size="sm"
        className={cn(buttonSizeClass, "text-primary")}
      >
        <Link
          to={`/reports/${report.id}`}
          aria-label={`View details for report on ${dateLabel}`}
        >
          View Details
        </Link>
      </Button>
    </div>
  );
}
