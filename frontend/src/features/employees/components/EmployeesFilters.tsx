import { Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import type { DepartmentRecord, UserRole } from "@/lib/api/types";

const ROLE_OPTIONS: Array<{ value: UserRole | ""; label: string }> = [
  { value: "", label: "All roles" },
  { value: "super_admin", label: "System Admin" },
  { value: "supervisor", label: "Supervisor" },
  { value: "staff", label: "Staff" },
];

export function EmployeesFilters({
  searchInput,
  onSearchInputChange,
  departmentId,
  roleParam,
  statusParam,
  canViewDepartments,
  departments,
  hasFilters,
  isLoading,
  isError,
  total,
  onUpdateParam,
  onClearFilters,
}: {
  searchInput: string;
  onSearchInputChange: (value: string) => void;
  departmentId: string;
  roleParam: UserRole | "";
  statusParam: string;
  canViewDepartments: boolean;
  departments: DepartmentRecord[];
  hasFilters: boolean;
  isLoading: boolean;
  isError: boolean;
  total: number;
  onUpdateParam: (key: string, value: string) => void;
  onClearFilters: () => void;
}) {
  return (
    <section className="flex flex-col gap-3 rounded-md border border-border bg-card p-4 shadow-sm sm:p-5">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <div className="relative sm:col-span-2 xl:col-span-2">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <label htmlFor="employee-search" className="sr-only">
            Search employees
          </label>
          <Input
            id="employee-search"
            type="search"
            value={searchInput}
            onChange={(event) => onSearchInputChange(event.target.value)}
            placeholder="Search name or email…"
            className="pl-9"
          />
        </div>
        <div>
          <label htmlFor="employee-department-filter" className="sr-only">
            Filter by department
          </label>
          <Select
            id="employee-department-filter"
            value={departmentId}
            onChange={(event) => onUpdateParam("departmentId", event.target.value)}
            disabled={!canViewDepartments}
            aria-label="Filter by department"
          >
            <option value="">All departments</option>
            {departments.map((department) => (
              <option key={department.id} value={department.id}>
                {department.name}
              </option>
            ))}
          </Select>
        </div>
        <div>
          <label htmlFor="employee-role-filter" className="sr-only">
            Filter by role
          </label>
          <Select
            id="employee-role-filter"
            value={roleParam}
            onChange={(event) => onUpdateParam("role", event.target.value)}
            aria-label="Filter by role"
          >
            {ROLE_OPTIONS.map((option) => (
              <option key={option.value || "all"} value={option.value}>
                {option.label}
              </option>
            ))}
          </Select>
        </div>
        <div className="flex items-center gap-2">
          <label htmlFor="employee-status-filter" className="sr-only">
            Filter by status
          </label>
          <Select
            id="employee-status-filter"
            value={statusParam}
            onChange={(event) => onUpdateParam("status", event.target.value)}
            aria-label="Filter by status"
          >
            <option value="">All statuses</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </Select>
          {hasFilters ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onClearFilters}
              aria-label="Clear filters"
            >
              <X aria-hidden="true" />
              Reset
            </Button>
          ) : null}
        </div>
      </div>
      <p className="font-body text-body-sm text-muted-foreground" aria-live="polite">
        {isLoading
          ? "Loading employees…"
          : isError
            ? "Unable to load employees."
            : `${total} employee${total === 1 ? "" : "s"} found${hasFilters ? " with current filters" : ""}.`}
      </p>
    </section>
  );
}
