import { useEffect, useState } from "react";
import {
  ErrorState,
  PageContainer,
  PageHeader,
} from "@/components/shared/page";
import { useDebouncedValue, usePageTitle } from "@/hooks";
import { canViewEmployees } from "@/lib/permissions";
import { errorMessage } from "@/lib/utils";
import { usePermissionHolder } from "@/stores/auth-store";
import { AnalyticsNav } from "./AnalyticsNav";
import { getEmployeeIndexColumns } from "./columns";
import { EmployeeDirectoryCard } from "./components/EmployeeDirectoryCard";
import { EmployeeDirectoryUnavailableCard } from "./components/EmployeeDirectoryUnavailableCard";
import { EmployeeSelfScopeCard } from "./components/EmployeeSelfScopeCard";
import { PeriodFilter, useAnalyticsPeriodParams } from "./PeriodFilter";
import { ScopeSummary } from "./ScopeSummary";
import {
  useAnalyticsEmployeesListQuery,
  useAnalyticsOverviewQuery,
} from "./queries";

const EMPLOYEE_PAGE_SIZE = 10;

export function AnalyticsEmployeesIndexPage() {
  usePageTitle("Employee Analytics");
  const periodParams = useAnalyticsPeriodParams();
  const holder = usePermissionHolder();
  const canSeeEmployees = holder ? canViewEmployees(holder) : false;

  const [searchInput, setSearchInput] = useState("");
  const search = useDebouncedValue(searchInput.trim(), 300);
  const [page, setPage] = useState(1);

  const overviewQuery = useAnalyticsOverviewQuery(periodParams);

  const scope = overviewQuery.data?.scope;
  const isDirectoryScope = Boolean(scope && scope.type !== "self");

  useEffect(() => {
    setPage(1);
  }, [search, periodParams.from, periodParams.to, scope?.type, scope?.departmentId]);

  const employeesQuery = useAnalyticsEmployeesListQuery({
    page,
    limit: EMPLOYEE_PAGE_SIZE,
    search,
    enabled: isDirectoryScope && canSeeEmployees,
  });

  const employees = employeesQuery.data?.items ?? [];
  const pagination = employeesQuery.data?.pagination;

  useEffect(() => {
    if (pagination && pagination.totalPages > 0 && page > pagination.totalPages) {
      setPage(pagination.totalPages);
    }
  }, [pagination, page]);

  const columns = getEmployeeIndexColumns(periodParams);

  const selfEmployeeId = scope?.employeeId;

  return (
    <PageContainer>
      <PageHeader
        title="Employee Analytics"
        description="Select an employee to review individual performance metrics and qualitative evaluations."
      />

      <AnalyticsNav />
      <PeriodFilter period={overviewQuery.data?.period} />

      {overviewQuery.isError ? (
        <ErrorState
          title="Unable to load employee analytics"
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

          {scope.type === "self" ? (
            <EmployeeSelfScopeCard
              periodParams={periodParams}
              selfEmployeeId={selfEmployeeId}
            />
          ) : canSeeEmployees ? (
            <EmployeeDirectoryCard
              columns={columns}
              employees={employees}
              pagination={pagination}
              searchInput={searchInput}
              search={search}
              onSearchInputChange={setSearchInput}
              onPageChange={setPage}
              isLoading={employeesQuery.isLoading}
              isFetching={employeesQuery.isFetching}
              isError={employeesQuery.isError}
              error={employeesQuery.error}
              onRetry={() => void employeesQuery.refetch()}
            />
          ) : (
            <EmployeeDirectoryUnavailableCard
              periodParams={periodParams}
              departmentId={scope.departmentId}
            />
          )}
        </>
      )}
    </PageContainer>
  );
}
