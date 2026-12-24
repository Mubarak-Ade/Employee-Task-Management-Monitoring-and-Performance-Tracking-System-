import { Search, UsersRound } from "lucide-react";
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
import type { PaginationMeta, UserRecord } from "@/lib/api/types";
import { errorMessage } from "@/lib/utils";

export function EmployeeDirectoryCard({
  columns,
  employees,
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
  columns: DataTableColumn<UserRecord>[];
  employees: UserRecord[];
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
        <CardTitle>Employee Directory</CardTitle>
        <CardDescription>
          Choose an employee in your authorized scope to open their
          live performance metrics and evaluations.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <div className="relative max-w-md">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <label htmlFor="analytics-employee-search" className="sr-only">
            Search employees
          </label>
          <Input
            id="analytics-employee-search"
            type="search"
            value={searchInput}
            onChange={(event) => onSearchInputChange(event.target.value)}
            placeholder="Search employees..."
            className="pl-9"
          />
        </div>
        {isError ? (
          <ErrorState
            title="Unable to load employees"
            message={errorMessage(
              error,
              "Employees could not be loaded.",
            )}
            onRetry={onRetry}
          />
        ) : employees.length === 0 && !isLoading ? (
          <EmptyState
            title="No employees found"
            description={
              search
                ? "No employees match your search within your authorized scope."
                : "Employees in your authorized scope will appear here."
            }
            icon={<UsersRound className="size-5" aria-hidden="true" />}
          />
        ) : (
          <DataTable
            columns={columns}
            data={employees}
            getRowId={(row) => row.id}
            loading={isLoading}
            caption="Employees available for analytics"
            minWidthClass="min-w-[560px]"
            emptyTitle="No employees found"
            emptyDescription="Employees in your authorized scope will appear here."
            footer={
              pagination && pagination.total > 0 ? (
                <Pagination
                  pagination={pagination}
                  onPageChange={onPageChange}
                  disabled={isFetching}
                  itemLabel="employees"
                />
              ) : undefined
            }
          />
        )}
      </CardContent>
    </Card>
  );
}
