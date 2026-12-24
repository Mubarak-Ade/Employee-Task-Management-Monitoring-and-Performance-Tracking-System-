import { useEffect, useMemo, useState } from "react";
import { Link, Navigate, useSearchParams } from "react-router";
import { Plus, UserRound } from "lucide-react";
import { PageContainer, PageHeader, Pagination, ErrorState, EmptyState } from "@/components/shared/page";
import { DataTable } from "@/components/shared/data-table";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { useDepartmentListQuery } from "@/features/departments/queries";
import type { ListEmployeesParams } from "@/features/employees/api";
import { createEmployeeColumns } from "@/features/employees/columns";
import { EmployeesFilters } from "@/features/employees/components/EmployeesFilters";
import { useEmployeesListQuery } from "@/features/employees/queries";
import { useDebouncedValue, usePageTitle } from "@/hooks";
import type { DepartmentRecord, UserRole } from "@/lib/api/types";
import { PERMISSIONS } from "@/lib/permissions";
import { errorMessage } from "@/lib/utils";
import { useAuthStore } from "@/stores/auth-store";

export function EmployeesPage() {
  usePageTitle("All Employees");
  const [searchParams, setSearchParams] = useSearchParams();
  const hasPermission = useAuthStore((state) => state.hasPermission);
  const canList = hasPermission(PERMISSIONS.EMPLOYEES_VIEW_ALL) || hasPermission(PERMISSIONS.EMPLOYEES_VIEW_DEPARTMENT);
  const canManage = hasPermission(PERMISSIONS.EMPLOYEES_MANAGE_ALL) || hasPermission(PERMISSIONS.EMPLOYEES_MANAGE_DEPARTMENT);
  const canViewDepartments = hasPermission(PERMISSIONS.DEPARTMENTS_VIEW_ALL) || hasPermission(PERMISSIONS.DEPARTMENTS_VIEW_DEPARTMENT);

  const page = Math.max(1, Number(searchParams.get("page") ?? "1") || 1);
  const searchParam = searchParams.get("search") ?? "";
  const departmentId = searchParams.get("departmentId") ?? "";
  const roleParam = (searchParams.get("role") ?? "") as UserRole | "";
  const statusParam = searchParams.get("status") ?? "";
  const [searchInput, setSearchInput] = useState(searchParam);
  const debouncedSearch = useDebouncedValue(searchInput.trim(), 350);

  useEffect(() => {
    setSearchInput(searchParam);
  }, [searchParam]);

  useEffect(() => {
    if (debouncedSearch === searchParam) return;
    setSearchParams(
      (previous) => {
        const next = new URLSearchParams(previous);
        if (debouncedSearch) next.set("search", debouncedSearch);
        else next.delete("search");
        next.set("page", "1");
        return next;
      },
      { replace: true },
    );
  }, [debouncedSearch, searchParam, setSearchParams]);

  const params: ListEmployeesParams = {
    page,
    limit: 20,
    ...(searchParam ? { search: searchParam } : {}),
    ...(departmentId ? { departmentId } : {}),
    ...(roleParam ? { role: roleParam } : {}),
    ...(statusParam === "active" ? { isActive: true } : statusParam === "inactive" ? { isActive: false } : {}),
  };

  const query = useEmployeesListQuery(params, { enabled: canList });

  const departmentsQuery = useDepartmentListQuery(
    { page: 1, limit: 100 },
    {
      enabled: canList && canViewDepartments,
      staleTime: 60_000,
      queryKeyParams: { limit: 100, scope: "filter" },
    },
  );

  const departmentMap = useMemo(() => {
    const map = new Map<string, DepartmentRecord>();
    for (const department of departmentsQuery.data?.items ?? []) {
      map.set(department.id, department);
    }
    return map;
  }, [departmentsQuery.data]);

  const updateParam = (key: string, value: string) => {
    setSearchParams((previous) => {
      const next = new URLSearchParams(previous);
      if (value) next.set(key, value);
      else next.delete(key);
      if (key !== "page") next.set("page", "1");
      return next;
    });
  };

  const clearFilters = () => {
    setSearchInput("");
    setSearchParams(new URLSearchParams());
  };

  if (!canList) {
    return <Navigate to="/profile" replace />;
  }

  const hasFilters = Boolean(searchParam || departmentId || roleParam || statusParam);
  const columns = createEmployeeColumns(departmentMap);
  const total = query.data?.pagination.total ?? 0;

  return (
    <PageContainer>
      <PageHeader
        title="All Employees"
        description="Directory of employee accounts within your authorized scope."
        actions={
          canManage ? (
            <Button asChild>
              <Link to="/employees/new">
                <Plus aria-hidden="true" />
                Add Employee
              </Link>
            </Button>
          ) : null
        }
      />

      <EmployeesFilters
        searchInput={searchInput}
        onSearchInputChange={setSearchInput}
        departmentId={departmentId}
        roleParam={roleParam}
        statusParam={statusParam}
        canViewDepartments={canViewDepartments}
        departments={departmentsQuery.data?.items ?? []}
        hasFilters={hasFilters}
        isLoading={query.isLoading}
        isError={query.isError}
        total={total}
        onUpdateParam={updateParam}
        onClearFilters={clearFilters}
      />

      {query.isError ? (
        <ErrorState
          title="Unable to load employees"
          message={errorMessage(query.error, "The employee directory could not be loaded.")}
          onRetry={() => void query.refetch()}
        />
      ) : (
        <section className="overflow-hidden rounded-md border border-border bg-card shadow-sm">
          <DataTable
            columns={columns}
            data={query.data?.items ?? []}
            getRowId={(employee) => employee.id}
            loading={query.isLoading}
            caption="Employees"
            emptyTitle={hasFilters ? "No employees match these filters" : "No employees found"}
            emptyDescription={
              hasFilters
                ? "Adjust or reset the filters to see more employees."
                : "Employee accounts you can view will appear here."
            }
            emptyIcon={<UserRound className="size-5" aria-hidden="true" />}
            emptyAction={
              hasFilters ? (
                <Button variant="secondary" size="sm" onClick={clearFilters}>
                  Clear filters
                </Button>
              ) : null
            }
            footer={
              query.data && query.data.items.length > 0 ? (
                <Pagination
                  pagination={query.data.pagination}
                  itemLabel="employees"
                  onPageChange={(nextPage) => updateParam("page", String(nextPage))}
                />
              ) : null
            }
          />
        </section>
      )}

      {!query.isLoading && !query.isError && (query.data?.items.length ?? 0) === 0 && hasFilters ? (
        <Alert variant="info">
          Filters only include employees within your authorized scope.
        </Alert>
      ) : null}
    </PageContainer>
  );
}
