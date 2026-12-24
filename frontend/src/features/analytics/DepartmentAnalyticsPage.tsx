import { useEffect, useState } from "react";
import { Link, useParams } from "react-router";
import { ArrowLeft } from "lucide-react";
import {
  ErrorState,
  PageContainer,
  PageHeader,
} from "@/components/shared/page";
import { Button } from "@/components/ui/button";
import { usePageTitle } from "@/hooks";
import { errorMessage } from "@/lib/utils";
import { AnalyticsNav } from "./AnalyticsNav";
import { getDepartmentEmployeeColumns } from "./columns";
import { DepartmentBreakdownCard } from "./components/DepartmentBreakdownCard";
import { MetricCards } from "./MetricCards";
import { PeriodFilter, useAnalyticsPeriodParams } from "./PeriodFilter";
import { analyticsLink } from "./helpers";
import { useDepartmentAnalyticsQuery } from "./queries";

const DEPARTMENT_PAGE_SIZE = 10;

export function DepartmentAnalyticsPage() {
  const { id = "" } = useParams();
  const periodParams = useAnalyticsPeriodParams();
  const [page, setPage] = useState(1);

  useEffect(() => {
    setPage(1);
  }, [id, periodParams.from, periodParams.to]);

  const departmentQuery = useDepartmentAnalyticsQuery({
    departmentId: id,
    periodParams,
    page,
    limit: DEPARTMENT_PAGE_SIZE,
  });

  const data = departmentQuery.data;
  const department = data?.department;

  usePageTitle(department ? `${department.name} Analytics` : "Department Analytics");

  useEffect(() => {
    if (data?.pagination && page > Math.max(1, data.pagination.totalPages)) {
      setPage(Math.max(1, data.pagination.totalPages));
    }
  }, [data?.pagination, page]);

  const overviewHref = analyticsLink("/analytics", periodParams);

  const columns = getDepartmentEmployeeColumns(periodParams);

  return (
    <PageContainer>
      <PageHeader
        title={department ? department.name : "Department Analytics"}
        description={
          department
            ? `Department code ${department.code}${
                department.description ? ` · ${department.description}` : ""
              }`
            : "Department-wide and per-employee performance from live operational records."
        }
        breadcrumbs={[
          { label: "Analytics", to: overviewHref },
          { label: department ? department.name : "Department" },
        ]}
        actions={
          <Button asChild variant="secondary">
            <Link to={overviewHref}>
              <ArrowLeft aria-hidden="true" />
              Back to Overview
            </Link>
          </Button>
        }
      />

      <AnalyticsNav />
      <PeriodFilter period={data?.period} />

      {departmentQuery.isError ? (
        <ErrorState
          title="Unable to load department analytics"
          message={errorMessage(
            departmentQuery.error,
            "Department analytics could not be loaded for the selected period.",
          )}
          onRetry={() => void departmentQuery.refetch()}
        />
      ) : departmentQuery.isLoading || !data || !department ? (
        <>
          <MetricCards loading />
          <div className="h-72 animate-pulse rounded-md border border-border bg-card" />
        </>
      ) : (
        <>
          <MetricCards metrics={data.metrics} />

          <DepartmentBreakdownCard
            columns={columns}
            employees={data.employees}
            pagination={data.pagination}
            isLoading={departmentQuery.isFetching && !data}
            isFetching={departmentQuery.isFetching}
            onPageChange={setPage}
          />
        </>
      )}
    </PageContainer>
  );
}
