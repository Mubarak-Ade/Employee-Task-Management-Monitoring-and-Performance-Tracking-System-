import { MessageSquare } from "lucide-react";
import { reviewerFeedback } from "@/features/reports/helpers";
import type { DailyReportListItem } from "@/lib/api/types";
import { cn } from "@/lib/utils";

interface MyReportFeedbackProps {
  report: DailyReportListItem;
  wrap?: boolean;
}

export function MyReportFeedback({ report, wrap = false }: MyReportFeedbackProps) {
  const feedback = reviewerFeedback(report);
  return (
    <div
      className={cn(
        "flex gap-2",
        wrap ? "min-w-0 items-start" : "max-w-xs items-center",
      )}
      title={feedback.text}
    >
      {feedback.hasReview ? (
        <MessageSquare
          className="size-4 shrink-0 text-primary"
          aria-hidden="true"
        />
      ) : null}
      <span
        className={cn(
          "font-body text-body-sm text-secondary-foreground",
          wrap ? "break-words" : "truncate",
        )}
      >
        {feedback.text}
      </span>
    </div>
  );
}
