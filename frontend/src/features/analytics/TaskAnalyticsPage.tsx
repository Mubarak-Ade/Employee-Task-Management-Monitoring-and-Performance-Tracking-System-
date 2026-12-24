import { BarChart3 } from "lucide-react";
import {
  ErrorState,
  PageContainer,
  PageHeader,
} from "@/components/shared/page";
import { Alert } from "@/components/ui/alert";
import { usePageTitle } from "@/hooks";
import { errorMessage } from "@/lib/utils";
import { AnalyticsNav } from "./AnalyticsNav";
import {
  AssignmentStatusBreakdown,
  PriorityBreakdown,
  ReviewDecisionsBreakdown,
} from "./Breakdowns";
import { MetricCards } from "./MetricCards";
import { PeriodFilter, useAnalyticsPeriodParams } from "./PeriodFilter";
import { ScopeSummary } from "./ScopeSummary";
import { useTaskAnalyticsQuery } from "./queries";

export function TaskAnalyticsPage() {
  usePageTitle("Task Analytics");
  const periodParams = useAnalyticsPeriodParams();

  const taskAnalyticsQuery = useTaskAnalyticsQuery(periodParams);

  const data = taskAnalyticsQuery.data;

  return (
    <PageContainer>
      <PageHeader
        title="Task Analytics"
        description="Assignment, deadline and task-report performance calculated from live operational records."
      />

      <AnalyticsNav />
      <PeriodFilter period={data?.period} />

      {taskAnalyticsQuery.isError ? (
        <ErrorState
          title="Unable to load task analytics"
          message={errorMessage(
            taskAnalyticsQuery.error,
            "Task analytics could not be loaded for the selected period.",
          )}
          onRetry={() => void taskAnalyticsQuery.refetch()}
        />
      ) : (
        <>
          {data?.scope ? <ScopeSummary scope={data.scope} /> : null}

          <Alert variant="info" title="How these metrics are calculated">
            Cancelled assignments are excluded from every assignment metric.
            Completion and approval rates show an em dash (—) when there are no
            assignments or review decisions in the selected period.
          </Alert>

          <MetricCards
            metrics={data?.metrics}
            loading={taskAnalyticsQuery.isLoading}
          />

          {taskAnalyticsQuery.isLoading ? (
            <>
              <div className="h-72 animate-pulse rounded-md border border-border bg-card" />
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                <div className="h-64 animate-pulse rounded-md border border-border bg-card" />
                <div className="h-64 animate-pulse rounded-md border border-border bg-card" />
              </div>
            </>
          ) : data ? (
            <>
              <PriorityBreakdown rows={data.byPriority} />
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                <AssignmentStatusBreakdown rows={data.byAssignmentStatus} />
                <ReviewDecisionsBreakdown
                  reviews={data.metrics.reviews}
                  approvalRate={data.metrics.approvalRate}
                />
              </div>
              <p className="inline-flex items-center gap-2 font-body text-label-sm text-muted-foreground">
                <BarChart3 className="size-4 shrink-0" aria-hidden="true" />
                <span>
                  Figures cover the cohort of non-cancelled assignments assigned
                  in the resolved period and include only task-report reviews,
                  not daily-report decisions.
                </span>
              </p>
            </>
          ) : null}
        </>
      )}
    </PageContainer>
  );
}
