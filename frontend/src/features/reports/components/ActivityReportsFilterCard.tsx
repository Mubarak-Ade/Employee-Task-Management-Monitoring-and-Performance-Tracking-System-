import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { DAILY_REPORT_STATUS_OPTIONS } from "@/features/reports/helpers";
import type { DailyReportStatus, UserRecord } from "@/lib/api/types";
import { cn, fullName } from "@/lib/utils";

interface ActivityReportsFilterCardProps {
  isLoading: boolean;
  isError: boolean;
  total: number;
  hasFilters: boolean;
  canFilterByEmployee: boolean;
  employeeId: string;
  from: string;
  to: string;
  status: DailyReportStatus | "";
  today: string;
  employees: UserRecord[];
  employeesLoading: boolean;
  selectedEmployeeMissing: boolean;
  onUpdateFilter: (key: string, value: string) => void;
  onClearFilters: () => void;
}

export function ActivityReportsFilterCard({
  isLoading,
  isError,
  total,
  hasFilters,
  canFilterByEmployee,
  employeeId,
  from,
  to,
  status,
  today,
  employees,
  employeesLoading,
  selectedEmployeeMissing,
  onUpdateFilter,
  onClearFilters,
}: ActivityReportsFilterCardProps) {
  return (
    <section
      aria-label="Activity report filters"
      className="flex flex-col gap-4 rounded-md border border-border bg-card p-4 shadow-sm"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p
          className="font-body text-body-sm tabular-nums text-muted-foreground"
          aria-live="polite"
        >
          {isLoading
            ? "Loading activity reports..."
            : isError
              ? "Unable to load activity reports."
              : `${total} activity report${total === 1 ? "" : "s"} found${hasFilters ? " with current filters" : ""}.`}
        </p>
        <Button
          type="button"
          variant="secondary"
          size="md"
          onClick={onClearFilters}
          disabled={!hasFilters}
          className="self-start bg-surface-secondary sm:self-auto"
        >
          Reset Filters
        </Button>
      </div>

      <div
        className={cn(
          "grid grid-cols-1 gap-3 sm:grid-cols-2",
          canFilterByEmployee ? "lg:grid-cols-4" : "lg:grid-cols-3",
        )}
      >
        {canFilterByEmployee ? (
          <div className="flex flex-col gap-1">
            <label
              htmlFor="all-reports-employee-filter"
              className="font-label text-label-sm text-secondary-foreground"
            >
              Employee
            </label>
            <Select
              id="all-reports-employee-filter"
              value={employeeId}
              onChange={(event) =>
                onUpdateFilter("employeeId", event.target.value)
              }
              disabled={employeesLoading}
            >
              <option value="">All Employees</option>
              {employees.map((employee) => (
                <option key={employee.id} value={employee.id}>
                  {fullName(employee)} · {employee.email}
                </option>
              ))}
              {selectedEmployeeMissing ? (
                <option value={employeeId}>Selected employee</option>
              ) : null}
            </Select>
          </div>
        ) : null}

        <div className="flex flex-col gap-1">
          <label
            htmlFor="all-reports-date-from"
            className="font-label text-label-sm text-secondary-foreground"
          >
            From Date
          </label>
          <Input
            id="all-reports-date-from"
            type="date"
            value={from}
            max={to || today}
            onChange={(event) =>
              onUpdateFilter("reportDateFrom", event.target.value)
            }
          />
        </div>

        <div className="flex flex-col gap-1">
          <label
            htmlFor="all-reports-date-to"
            className="font-label text-label-sm text-secondary-foreground"
          >
            To Date
          </label>
          <Input
            id="all-reports-date-to"
            type="date"
            value={to}
            min={from || undefined}
            max={today}
            onChange={(event) => onUpdateFilter("reportDateTo", event.target.value)}
          />
        </div>

        <div className="flex flex-col gap-1">
          <label
            htmlFor="all-reports-status-filter"
            className="font-label text-label-sm text-secondary-foreground"
          >
            Status
          </label>
          <Select
            id="all-reports-status-filter"
            value={status}
            onChange={(event) => onUpdateFilter("status", event.target.value)}
          >
            <option value="">All Statuses</option>
            {DAILY_REPORT_STATUS_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </Select>
        </div>
      </div>
    </section>
  );
}
