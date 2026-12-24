import { useMemo } from "react";
import { Navigate, useSearchParams } from "react-router";
import { ClipboardCheck, Inbox } from "lucide-react";
import { DataTable } from "@/components/shared/data-table";
import {
  ErrorState,
  PageContainer,
  PageHeader,
  Pagination,
} from "@/components/shared/page";
import { Button } from "@/components/ui/button";
import { ActivityReportsFilterCard } from "@/features/reports/components/ActivityReportsFilterCard";
import { ActivityReportsMobileView } from "@/features/reports/components/ActivityReportsMobileView";
import { getAllActivityReportColumns } from "@/features/reports/columns";
import { DAILY_REPORT_STATUS_OPTIONS } from "@/features/reports/helpers";
import {
  useAllActivityReportsQuery,
  useReportEmployeeFilterQuery,
} from "@/features/reports/queries";
import { useMediaQuery, usePageTitle } from "@/hooks";
import type { DailyReportStatus } from "@/lib/api/types";
import {
  PERMISSIONS,
  canViewDailyReports,
  canViewEmployees,
  hasPermission,
  type PermissionHolder,
} from "@/lib/permissions";
import { errorMessage, toDateInputValue } from "@/lib/utils";
import { useAuthStore } from "@/stores/auth-store";

const STATUS_VALUES: readonly DailyReportStatus[] =
  DAILY_REPORT_STATUS_OPTIONS.map((option) => option.value);
const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function parseStatus(value: string | null): DailyReportStatus | "" {
  return value && STATUS_VALUES.includes(value as DailyReportStatus)
    ? (value as DailyReportStatus)
    : "";
}

function parseDate(value: string | null): string {
  return value && ISO_DATE_PATTERN.test(value) ? value : "";
}

export function AllActivityReportsPage() {
  usePageTitle("All Activity Reports");
  const [searchParams, setSearchParams] = useSearchParams();
  const user = useAuthStore((state) => state.user);
  const permissions = useAuthStore((state) => state.permissions);
  const isMobile = useMediaQuery("(max-width: 1023px)");
  const holder: PermissionHolder = useMemo(
    () => ({
      id: user?.id ?? "",
      role: user?.role ?? "",
      departmentId: user?.departmentId ?? null,
      permissions,
    }),
    [user, permissions],
  );

  const allowed =
    hasPermission(holder, PERMISSIONS.DAILY_REPORTS_VIEW) ||
    canViewDailyReports(holder);
  const canFilterByEmployee = canViewEmployees(holder);

  const page = Math.max(1, Number(searchParams.get("page") ?? "1") || 1);
  const from = parseDate(searchParams.get("reportDateFrom"));
  const to = parseDate(searchParams.get("reportDateTo"));
  const employeeId = searchParams.get("employeeId") ?? "";
  const status = parseStatus(searchParams.get("status"));
  const today = toDateInputValue();

  const params = {
    page,
    limit: 20,
    ...(from ? { reportDateFrom: from } : {}),
    ...(to ? { reportDateTo: to } : {}),
    ...(employeeId ? { employeeId } : {}),
    ...(status ? { status } : {}),
  };

  const query = useAllActivityReportsQuery(params, allowed);
  const employeesQuery = useReportEmployeeFilterQuery(
    allowed && canFilterByEmployee,
  );

  const updateFilter = (key: string, value: string) => {
    setSearchParams((previous) => {
      const next = new URLSearchParams(previous);
      if (value) next.set(key, value);
      else next.delete(key);
      next.set("page", "1");
      return next;
    });
  };

  const updatePage = (nextPage: number) => {
    setSearchParams((previous) => {
      const next = new URLSearchParams(previous);
      if (nextPage > 1) next.set("page", String(nextPage));
      else next.delete("page");
      return next;
    });
  };

  const clearFilters = () => {
    setSearchParams(new URLSearchParams());
  };

  const filterPending = () => {
    setSearchParams((previous) => {
      const next = new URLSearchParams(previous);
      next.set("status", "submitted");
      next.set("page", "1");
      return next;
    });
  };

  if (!allowed) {
    return <Navigate to="/403" replace />;
  }

  const hasFilters = Boolean(from || to || employeeId || status);
  const total = query.data?.pagination.total ?? 0;
  const rows = query.data?.items ?? [];
  const selectedEmployeeMissing =
    Boolean(employeeId) &&
    !employeesQuery.data?.items.some((employee) => employee.id === employeeId);

  const emptyTitle = hasFilters
    ? "No activity reports match these filters"
    : "No activity reports found";
  const emptyDescription = hasFilters
    ? "Adjust the employee, date range or status filters, or reset them."
    : "Reports appear here once employees create and submit them.";
  const emptyAction = hasFilters ? (
    <Button variant="secondary" size="sm" onClick={clearFilters}>
      Reset Filters
    </Button>
  ) : null;

  const columns = getAllActivityReportColumns({
    holder,
    currentUserId: user?.id,
  });

  return (
    <PageContainer>
      <PageHeader
        title="All Activity Reports"
        description="Filter and inspect employee activity submissions and reviewer sign-offs across reporting dates."
        breadcrumbs={[
          { label: "Activity Reports Overview", to: "/reports" },
          { label: "All Activity Reports" },
        ]}
        breadcrumbsBack
        actions={
          <Button
            type="button"
            onClick={filterPending}
            aria-pressed={status === "submitted"}
          >
            <ClipboardCheck aria-hidden="true" />
            Filter Pending
          </Button>
        }
      />

      <ActivityReportsFilterCard
        isLoading={query.isLoading}
        isError={query.isError}
        total={total}
        hasFilters={hasFilters}
        canFilterByEmployee={canFilterByEmployee}
        employeeId={employeeId}
        from={from}
        to={to}
        status={status}
        today={today}
        employees={employeesQuery.data?.items ?? []}
        employeesLoading={employeesQuery.isLoading}
        selectedEmployeeMissing={selectedEmployeeMissing}
        onUpdateFilter={updateFilter}
        onClearFilters={clearFilters}
      />

      {query.isError ? (
        <ErrorState
          title="Unable to load activity reports"
          message={errorMessage(
            query.error,
            "Activity reports could not be loaded.",
          )}
          onRetry={() => void query.refetch()}
        />
      ) : isMobile ? (
        <ActivityReportsMobileView
          reports={rows}
          isLoading={query.isLoading}
          holder={holder}
          currentUserId={user?.id}
          emptyTitle={emptyTitle}
          emptyDescription={emptyDescription}
          emptyAction={emptyAction}
          pagination={query.data?.pagination}
          onPageChange={updatePage}
        />
      ) : (
        <section className="overflow-hidden rounded-md border border-border bg-card shadow-sm">
          <DataTable
            columns={columns}
            data={rows}
            getRowId={(report) => report.id}
            loading={query.isLoading}
            caption="All activity reports"
            minWidthClass="min-w-[960px]"
            emptyTitle={emptyTitle}
            emptyDescription={emptyDescription}
            emptyIcon={<Inbox className="size-5" aria-hidden="true" />}
            emptyAction={emptyAction}
            footer={
              query.data && query.data.items.length > 0 ? (
                <Pagination
                  pagination={query.data.pagination}
                  itemLabel="activity reports"
                  onPageChange={updatePage}
                />
              ) : null
            }
          />
        </section>
      )}
    </PageContainer>
  );
}
