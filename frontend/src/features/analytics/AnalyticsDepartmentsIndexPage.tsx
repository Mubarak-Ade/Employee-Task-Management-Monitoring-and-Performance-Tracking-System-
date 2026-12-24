import { useEffect, useState } from "react";
import {
  ErrorState,
  PageContainer,
  PageHeader,
} from "@/components/shared/page";
import { useDebouncedValue, usePageTitle } from "@/hooks";
import { canViewDepartments } from "@/lib/permissions";
import { errorMessage } from "@/lib/utils";
import { usePermissionHolder } from "@/stores/auth-store";
import { AnalyticsNav } from "./AnalyticsNav";
import { getDepartmentIndexColumns } from "./columns";
import { DepartmentAnalyticsUnavailableCard } from "./components/DepartmentAnalyticsUnavailableCard";
import { DepartmentComparisonsCard } from "./components/DepartmentComparisonsCard";
import { DepartmentSelfScopeCard } from "./components/DepartmentSelfScopeCard";
import { PeriodFilter, useAnalyticsPeriodParams } from "./PeriodFilter";
import { ScopeSummary } from "./ScopeSummary";
import {
  useAnalyticsDepartmentsListQuery,
  useAnalyticsOverviewQuery,
} from "./queries";

const DEPARTMENT_PAGE_SIZE = 10;

export function AnalyticsDepartmentsIndexPage() {
  usePageTitle("Department Analytics");
  const periodParams = useAnalyticsPeriodParams();
  const holder = usePermissionHolder();
  const canSeeDepartments = holder ? canViewDepartments(holder) : false;

  const [searchInput, setSearchInput] = useState("");
  const search = useDebouncedValue(searchInput.trim(), 300);
  const [page, setPage] = useState(1);

  const overviewQuery = useAnalyticsOverviewQuery(periodParams);

  const scope = overviewQuery.data?.scope;
  const isCompanyScope = scope?.type === "company";

  useEffect(() => {
    setPage(1);
  }, [search, periodParams.from, periodParams.to, scope?.type]);

  const departmentsQuery = useAnalyticsDepartmentsListQuery({
    page,
    limit: DEPARTMENT_PAGE_SIZE,
    search,
    enabled: isCompanyScope && canSeeDepartments,
  });

  const departments = departmentsQuery.data?.items ?? [];
  const pagination = departmentsQuery.data?.pagination;

  useEffect(() => {
    if (pagination && pagination.totalPages > 0 && page > pagination.totalPages) {
      setPage(pagination.totalPages);
    }
  }, [pagination, page]);

  const columns = getDepartmentIndexColumns(periodParams);

  return (
    <PageContainer>
      <PageHeader
        title="Department Analytics"
        description="Select a department to review aggregate metrics and per-employee performance breakdowns."
      />

      <AnalyticsNav />
      <PeriodFilter period={overviewQuery.data?.period} />

      {overviewQuery.isError ? (
        <ErrorState
          title="Unable to load department analytics"
          message={errorMessage(
            overviewQuery.error,
            "Analytics could not be loaded for the selected period.",
          )}
          onRetry={() => void overviewQuery.refetch()}
        />
      ) : overviewQuery.isLoading || !scope ? (
        <div className="h-72 animate-pulse rounded-md border border-border bg-card" />
      ) : (
        <>
          <ScopeSummary scope={scope} />

          {scope.type === "company" && canSeeDepartments ? (
            <DepartmentComparisonsCard
              columns={columns}
              departments={departments}
              pagination={pagination}
              searchInput={searchInput}
              search={search}
              onSearchInputChange={setSearchInput}
              onPageChange={setPage}
              isLoading={departmentsQuery.isLoading}
              isFetching={departmentsQuery.isFetching}
              isError={departmentsQuery.isError}
              error={departmentsQuery.error}
              onRetry={() => void departmentsQuery.refetch()}
            />
          ) : scope.type === "department" ? (
            <DepartmentSelfScopeCard
              periodParams={periodParams}
              departmentId={scope.departmentId}
            />
          ) : (
            <DepartmentAnalyticsUnavailableCard
              periodParams={periodParams}
              employeeId={scope.employeeId}
            />
          )}
        </>
      )}
    </PageContainer>
  );
}
