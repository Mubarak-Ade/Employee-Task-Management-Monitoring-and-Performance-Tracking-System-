import { useEffect, useMemo, useState } from "react";
import { Link, Navigate, useSearchParams } from "react-router";
import { Building2, Plus } from "lucide-react";
import { DataTable } from "@/components/shared/data-table";
import { ErrorState, PageContainer, PageHeader, Pagination } from "@/components/shared/page";
import { Button } from "@/components/ui/button";
import { createDepartmentColumns } from "@/features/departments/columns";
import { DepartmentsFilters } from "@/features/departments/components/DepartmentsFilters";
import { useDepartmentListQuery } from "@/features/departments/queries";
import { useEmployeesListQuery } from "@/features/employees/queries";
import { useDebouncedValue, usePageTitle } from "@/hooks";
import { PERMISSIONS } from "@/lib/permissions";
import { errorMessage, fullName } from "@/lib/utils";
import { useAuthStore } from "@/stores/auth-store";

export function DepartmentsPage() {
  usePageTitle("Department Directory");
  const [searchParams, setSearchParams] = useSearchParams();
  const hasPermission = useAuthStore((state) => state.hasPermission);
  const canList =
    hasPermission(PERMISSIONS.DEPARTMENTS_VIEW_ALL) ||
    hasPermission(PERMISSIONS.DEPARTMENTS_VIEW_DEPARTMENT);
  const canManage = hasPermission(PERMISSIONS.DEPARTMENTS_MANAGE);
  const canViewEmployees =
    hasPermission(PERMISSIONS.EMPLOYEES_VIEW_ALL) ||
    hasPermission(PERMISSIONS.EMPLOYEES_VIEW_DEPARTMENT);

  const page = Math.max(1, Number(searchParams.get("page") ?? "1") || 1);
  const searchParam = searchParams.get("search") ?? "";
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

  const params = {
    page,
    limit: 20,
    ...(searchParam ? { search: searchParam } : {}),
    ...(statusParam === "active" ? { isActive: true } : statusParam === "inactive" ? { isActive: false } : {}),
  };

  const query = useDepartmentListQuery(params, { enabled: canList });

  const employeesQuery = useEmployeesListQuery(
    { page: 1, limit: 100 },
    {
      enabled: canList && canViewEmployees,
      staleTime: 60_000,
      queryKeyParams: { scope: "directory-lookup", limit: 100 },
    },
  );

  const employeeNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const employee of employeesQuery.data?.items ?? []) {
      map.set(employee.id, fullName(employee));
    }
    return map;
  }, [employeesQuery.data]);

  const updateParam = (key: string, value: string) => {
    setSearchParams((previous) => {
      const next = new URLSearchParams(previous);
      if (value) next.set(key, value);
      else next.delete(key);
      next.set("page", "1");
      return next;
    });
  };

  const clearFilters = () => {
    setSearchInput("");
    setSearchParams(new URLSearchParams());
  };

  if (!canList) return <Navigate to="/403" replace />;

  const hasFilters = Boolean(searchParam || statusParam);
  const columns = createDepartmentColumns({ employeeNameById, canManage });
  const total = query.data?.pagination.total ?? 0;

  return (
    <PageContainer>
      <PageHeader
        title="Department Directory"
        description="Browse departments within your authorized scope."
        actions={
          canManage ? (
            <Button asChild>
              <Link to="/departments/new">
                <Plus aria-hidden="true" />
                Create Department
              </Link>
            </Button>
          ) : null
        }
      />

      <DepartmentsFilters
        searchInput={searchInput}
        onSearchInputChange={setSearchInput}
        statusParam={statusParam}
        hasFilters={hasFilters}
        isLoading={query.isLoading}
        isError={query.isError}
        total={total}
        onUpdateParam={updateParam}
        onClearFilters={clearFilters}
      />

      {query.isError ? (
        <ErrorState
          title="Unable to load departments"
          message={errorMessage(query.error, "The department directory could not be loaded.")}
          onRetry={() => void query.refetch()}
        />
      ) : (
        <section className="overflow-hidden rounded-md border border-border bg-card shadow-sm">
          <DataTable
            columns={columns}
            data={query.data?.items ?? []}
            getRowId={(department) => department.id}
            loading={query.isLoading}
            caption="Departments"
            emptyTitle={hasFilters ? "No departments match these filters" : "No departments found"}
            emptyDescription="Departments you are authorized to view will appear here."
            emptyIcon={<Building2 className="size-5" aria-hidden="true" />}
            footer={
              query.data && query.data.items.length > 0 ? (
                <Pagination
                  pagination={query.data.pagination}
                  itemLabel="departments"
                  onPageChange={(nextPage) => updateParam("page", String(nextPage))}
                />
              ) : null
            }
          />
        </section>
      )}
    </PageContainer>
  );
}
