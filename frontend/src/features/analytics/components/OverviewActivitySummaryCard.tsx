import { Link } from "react-router";
import { ArrowRight, ClipboardList } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { PerformanceMetrics } from "@/lib/api/types";
import { formatCount, formatMetricDuration, formatPercent } from "../helpers";

export function OverviewActivitySummaryCard({
  metrics,
  taskAnalyticsHref,
}: {
  metrics: PerformanceMetrics;
  taskAnalyticsHref: string;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Activity Reporting Summary</CardTitle>
        <CardDescription>
          Live task report, review and tracked-time totals for the
          selected period.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <dl className="grid grid-cols-2 gap-3">
          <div className="flex flex-col gap-1 rounded-sm border border-border bg-surface-secondary/40 p-3">
            <dt className="font-label text-label-sm uppercase tracking-wide text-muted-foreground">
              Reports submitted
            </dt>
            <dd className="font-headline text-headline-md tabular-nums text-foreground">
              {formatCount(metrics.taskReportsSubmitted)}
            </dd>
          </div>
          <div className="flex flex-col gap-1 rounded-sm border border-border bg-surface-secondary/40 p-3">
            <dt className="font-label text-label-sm uppercase tracking-wide text-muted-foreground">
              Review decisions
            </dt>
            <dd className="font-headline text-headline-md tabular-nums text-foreground">
              {formatCount(metrics.reviews.total)}
            </dd>
          </div>
          <div className="flex flex-col gap-1 rounded-sm border border-border bg-surface-secondary/40 p-3">
            <dt className="font-label text-label-sm uppercase tracking-wide text-muted-foreground">
              Approval rate
            </dt>
            <dd className="font-headline text-headline-md tabular-nums text-foreground">
              {formatPercent(metrics.approvalRate)}
            </dd>
          </div>
          <div className="flex flex-col gap-1 rounded-sm border border-border bg-surface-secondary/40 p-3">
            <dt className="font-label text-label-sm uppercase tracking-wide text-muted-foreground">
              Time logged
            </dt>
            <dd className="font-headline text-headline-md tabular-nums text-foreground">
              {formatMetricDuration(metrics.timeLoggedSeconds)}
            </dd>
          </div>
        </dl>
        <Button asChild>
          <Link to={taskAnalyticsHref}>
            <ClipboardList aria-hidden="true" />
            Open Task Analytics
            <ArrowRight aria-hidden="true" />
          </Link>
        </Button>
      </CardContent>
    </Card>
  );
}
