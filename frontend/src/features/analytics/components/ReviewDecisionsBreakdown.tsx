import { CheckCircle2, CircleAlert, MessageSquare } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { PerformanceMetrics } from "@/lib/api/types";
import { formatCount, formatPercent } from "../helpers";

export function ReviewDecisionsBreakdown({
  reviews,
  approvalRate,
}: {
  reviews: PerformanceMetrics["reviews"];
  approvalRate: number | null;
}) {
  const items = [
    {
      label: "Approved",
      value: reviews.approved,
      icon: <CheckCircle2 className="size-4 text-success" aria-hidden="true" />,
    },
    {
      label: "Changes Requested",
      value: reviews.changesRequested,
      icon: <CircleAlert className="size-4 text-warning" aria-hidden="true" />,
    },
    {
      label: "Rejected",
      value: reviews.rejected,
      icon: <CircleAlert className="size-4 text-danger" aria-hidden="true" />,
    },
  ];

  return (
    <Card className="h-full">
      <CardHeader>
        <CardTitle>Task Report Decisions</CardTitle>
        <CardDescription>
          Review decisions recorded in the selected period. Daily reports are not
          included in approval metrics.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <div className="flex flex-col gap-1 rounded-sm border border-border bg-surface-secondary/50 p-4">
          <span className="font-label text-label-sm uppercase tracking-wide text-muted-foreground">
            Approval rate
          </span>
          <span className="font-headline text-headline-lg tabular-nums text-foreground">
            {formatPercent(approvalRate)}
          </span>
          <span className="font-body text-label-sm text-muted-foreground">
            {reviews.total > 0
              ? `${formatCount(reviews.approved)} approved of ${formatCount(reviews.total)} decisions`
              : "No review decisions in this period"}
          </span>
        </div>
        <dl className="flex flex-col gap-3">
          {items.map((item) => (
            <div key={item.label} className="flex items-center justify-between gap-3">
              <dt className="inline-flex items-center gap-2 font-body text-body-sm text-secondary-foreground">
                {item.icon}
                {item.label}
              </dt>
              <dd className="font-label text-label-md tabular-nums text-foreground">
                {formatCount(item.value)}
              </dd>
            </div>
          ))}
          <div className="flex items-center justify-between gap-3 border-t border-border pt-3">
            <dt className="inline-flex items-center gap-2 font-body text-body-sm text-foreground">
              <MessageSquare className="size-4 text-muted-foreground" aria-hidden="true" />
              Total decisions
            </dt>
            <dd className="font-label text-label-md tabular-nums text-foreground">
              {formatCount(reviews.total)}
            </dd>
          </div>
        </dl>
      </CardContent>
    </Card>
  );
}
