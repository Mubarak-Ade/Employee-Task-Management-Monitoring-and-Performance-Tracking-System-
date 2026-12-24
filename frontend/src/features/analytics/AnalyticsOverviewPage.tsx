import {
  ErrorState,
  PageContainer,
  PageHeader,
} from "@/components/shared/page";
import { usePageTitle } from "@/hooks";
import {
  canViewAnalytics,
  canViewDepartments,
} from "@/lib/permissions";
import { errorMessage } from "@/lib/utils";
import { useAuthStore, usePermissionHolder } from "@/stores/auth-store";
import { AnalyticsNav } from "./AnalyticsNav";
import { MetricCards } from "./MetricCards";
import { PeriodFilter, useAnalyticsPeriodParams } from "./PeriodFilter";
import { ScopeSummary } from "./ScopeSummary";
import { OverviewActivitySummaryCard } from "./components/OverviewActivitySummaryCard";
import { OverviewComparisonsCard } from "./components/OverviewComparisonsCard";
import { OverviewLimitedAccessCard } from "./components/OverviewLimitedAccessCard";
import { OverviewTrendsCard } from "./components/OverviewTrendsCard";
import { analyticsLink } from "./helpers";
import {
  useAnalyticsOverviewDepartmentsQuery,
  useAnalyticsOverviewQuery,
} from "./queries";

export function AnalyticsOverviewPage() {
  usePageTitle("Analytics Overview");
  const periodParams = useAnalyticsPeriodParams();
  const holder = usePermissionHolder();
  const user = useAuthStore((state) => state.user);

  const overviewQuery = useAnalyticsOverviewQuery(periodParams);

  const data = overviewQuery.data;
  const scope = data?.scope;
  const canSeeDepartments = holder ? canViewDepartments(holder) : false;

  const departmentsQuery = useAnalyticsOverviewDepartmentsQuery(
    scope?.type === "company" && canSeeDepartments,
  );

  const canSeeAnalytics = holder ? canViewAnalytics(holder) : false;

  const ownEmployeeId = scope?.employeeId ?? user?.id ?? null;
  const taskAnalyticsHref = analyticsLink("/analytics/tasks", periodParams);

  return (
    <PageContainer>
      <PageHeader
        title="Analytics Overview"
        description="Role-scoped operational performance from live task, report and tracked-time records."
      />

      <AnalyticsNav />
      <PeriodFilter period={data?.period} />

      {overviewQuery.isError ? (
        <ErrorState
          title="Unable to load analytics overview"
          message={errorMessage(
            overviewQuery.error,
            "Analytics could not be loaded for the selected period.",
          )}
          onRetry={() => void overviewQuery.refetch()}
        />
      ) : (
        <>
          {scope ? <ScopeSummary scope={scope} /> : null}

          <MetricCards
            metrics={data?.metrics}
            loading={overviewQuery.isLoading}
          />

          {overviewQuery.isLoading ? (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
              <div className="h-52 animate-pulse rounded-md border border-border bg-card lg:col-span-2" />
              <div className="h-52 animate-pulse rounded-md border border-border bg-card" />
            </div>
          ) : data && canSeeAnalytics && holder ? (
            <>
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
                {scope ? (
                  <OverviewComparisonsCard
                    scope={scope}
                    periodParams={periodParams}
                    ownEmployeeId={ownEmployeeId}
                    departments={departmentsQuery.data}
                    departmentsLoading={departmentsQuery.isLoading}
                    departmentsError={departmentsQuery.error}
                    departmentsIsError={departmentsQuery.isError}
                    onRetryDepartments={() => void departmentsQuery.refetch()}
                  />
                ) : null}
                <OverviewActivitySummaryCard
                  metrics={data.metrics}
                  taskAnalyticsHref={taskAnalyticsHref}
                />
              </div>

              <OverviewTrendsCard />
            </>
          ) : data ? (
            <OverviewLimitedAccessCard taskAnalyticsHref={taskAnalyticsHref} />
          ) : null}
        </>
      )}
    </PageContainer>
  );
}
