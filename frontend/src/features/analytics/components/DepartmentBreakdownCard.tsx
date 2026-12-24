import { UsersRound } from "lucide-react";
import { DataTable, type DataTableColumn } from "@/components/shared/data-table";
import { Pagination } from "@/components/shared/page";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { DepartmentEmployeeMetrics, PaginationMeta } from "@/lib/api/types";

export function DepartmentBreakdownCard({
  columns,
  employees,
  pagination,
  isLoading,
  isFetching,
  onPageChange,
}: {
  columns: DataTableColumn<DepartmentEmployeeMetrics>[];
  employees: DepartmentEmployeeMetrics[];
  pagination: PaginationMeta;
  isLoading: boolean;
  isFetching: boolean;
  onPageChange: (page: number) => void;
}) {
  return (
    <Card className="overflow-hidden">
      <CardHeader>
        <CardTitle>Department Breakdown</CardTitle>
        <CardDescription>
          Live per-employee metrics for employees currently assigned to
          this department. Open an employee to view individual analytics
          and evaluations.
        </CardDescription>
      </CardHeader>
      <div className="mt-4">
        {employees.length === 0 ? (
          <CardContent className="pt-0">
            <div className="flex flex-col items-center justify-center gap-3 rounded-sm border border-dashed border-border px-6 py-10 text-center">
              <span className="flex size-11 items-center justify-center rounded-md bg-surface-secondary text-muted-foreground">
                <UsersRound className="size-5" aria-hidden="true" />
              </span>
              <div className="flex max-w-md flex-col gap-1">
                <h3 className="font-headline text-headline-sm text-foreground">
                  No employees in this department
                </h3>
                <p className="font-body text-body-sm text-muted-foreground">
                  Employees currently assigned to this department will
                  appear here.
                </p>
              </div>
            </div>
          </CardContent>
        ) : (
          <DataTable
            columns={columns}
            data={employees}
            getRowId={(row) => row.employee.id}
            loading={isLoading}
            caption="Department employee analytics"
            minWidthClass="min-w-[1120px]"
            emptyTitle="No employees in this department"
            emptyDescription="Employees currently assigned to this department will appear here."
            footer={
              pagination.total > 0 ? (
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
      </div>
    </Card>
  );
}
