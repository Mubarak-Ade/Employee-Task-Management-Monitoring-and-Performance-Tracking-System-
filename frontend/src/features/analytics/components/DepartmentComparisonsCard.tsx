import { Search, Building2 } from "lucide-react";
import { DataTable, type DataTableColumn } from "@/components/shared/data-table";
import { EmptyState, ErrorState, Pagination } from "@/components/shared/page";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import type { DepartmentRecord, PaginationMeta } from "@/lib/api/types";
import { errorMessage } from "@/lib/utils";

export function DepartmentComparisonsCard({
  columns,
  departments,
  pagination,
  searchInput,
  search,
  onSearchInputChange,
  onPageChange,
  isLoading,
  isFetching,
  isError,
  error,
  onRetry,
}: {
  columns: DataTableColumn<DepartmentRecord>[];
  departments: DepartmentRecord[];
  pagination: PaginationMeta | undefined;
  searchInput: string;
  search: string;
  onSearchInputChange: (value: string) => void;
  onPageChange: (page: number) => void;
  isLoading: boolean;
  isFetching: boolean;
  isError: boolean;
  error: unknown;
  onRetry: () => void;
}) {
  return (
    <Card className="overflow-hidden">
      <CardHeader>
        <CardTitle>Department Comparisons</CardTitle>
        <CardDescription>
          Choose a department to open live aggregate metrics and the
          per-employee breakdown for the selected period.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <div className="relative max-w-md">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <label
            htmlFor="analytics-department-search"
            className="sr-only"
          >
            Search departments
          </label>
          <Input
            id="analytics-department-search"
            type="search"
            value={searchInput}
            onChange={(event) => onSearchInputChange(event.target.value)}
            placeholder="Search departments..."
            className="pl-9"
          />
        </div>
        {isError ? (
          <ErrorState
            title="Unable to load departments"
            message={errorMessage(
              error,
              "Departments could not be loaded.",
            )}
            onRetry={onRetry}
          />
        ) : departments.length === 0 && !isLoading ? (
          <EmptyState
            title="No departments found"
            description={
              search
                ? "No departments match your search."
                : "Departments will appear here once they are created."
            }
            icon={<Building2 className="size-5" aria-hidden="true" />}
          />
        ) : (
          <DataTable
            columns={columns}
            data={departments}
            getRowId={(row) => row.id}
            loading={isLoading}
            caption="Departments available for analytics"
            minWidthClass="min-w-[600px]"
            emptyTitle="No departments found"
            emptyDescription="Departments will appear here once they are created."
            footer={
              pagination && pagination.total > 0 ? (
                <Pagination
                  pagination={pagination}
                  onPageChange={onPageChange}
                  disabled={isFetching}
                  itemLabel="departments"
                />
              ) : undefined
            }
          />
        )}
      </CardContent>
    </Card>
  );
}
