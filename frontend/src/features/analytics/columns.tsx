import { Link } from "react-router";
import type { DataTableColumn } from "@/components/shared/data-table";
import { StatusBadge } from "@/components/shared/status-badge";
import { Avatar } from "@/components/ui/card";
import type {
  DepartmentEmployeeMetrics,
  DepartmentRecord,
  UserRecord,
} from "@/lib/api/types";
import { fullName, initials } from "@/lib/utils";
import {
  analyticsLink,
  formatMetricDuration,
  formatPercent,
  type PeriodQueryParams,
} from "./helpers";

export function getEmployeeIndexColumns(
  periodParams: PeriodQueryParams,
): DataTableColumn<UserRecord>[] {
  return [
    {
      id: "employee",
      header: "Employee",
      sortValue: (row) => fullName(row),
      cell: (employee) => (
        <div className="flex min-w-0 items-center gap-2.5">
          <Avatar
            initials={initials(employee.firstName, employee.lastName)}
            size="sm"
          />
          <div className="min-w-0">
            <Link
              to={analyticsLink(
                `/analytics/employees/${employee.id}`,
                periodParams,
              )}
              className="block truncate font-label text-label-md text-foreground hover:text-primary hover:underline"
            >
              {fullName(employee)}
            </Link>
            <span className="block truncate font-body text-label-sm text-muted-foreground">
              {employee.email}
            </span>
          </div>
        </div>
      ),
    },
    {
      id: "role",
      header: "Role",
      sortValue: (row) => row.role,
      cell: (employee) => <StatusBadge kind="role" value={employee.role} />,
    },
    {
      id: "status",
      header: "Status",
      sortValue: (row) => (row.isActive ? 1 : 0),
      cell: (employee) => (
        <StatusBadge kind="attendance" value={employee.isActive} />
      ),
    },
  ];
}

export function getDepartmentIndexColumns(
  periodParams: PeriodQueryParams,
): DataTableColumn<DepartmentRecord>[] {
  return [
    {
      id: "department",
      header: "Department",
      sortValue: (row) => row.name,
      cell: (department) => (
        <div className="min-w-0">
          <Link
            to={analyticsLink(
              `/analytics/departments/${department.id}`,
              periodParams,
            )}
            className="block truncate font-label text-label-md text-foreground hover:text-primary hover:underline"
          >
            {department.name}
          </Link>
          <span className="block truncate font-body text-label-sm text-muted-foreground">
            {department.code}
          </span>
        </div>
      ),
    },
    {
      id: "description",
      header: "Description",
      cell: (department) => (
        <span className="block max-w-md truncate font-body text-body-sm text-secondary-foreground">
          {department.description ?? "—"}
        </span>
      ),
    },
    {
      id: "status",
      header: "Status",
      sortValue: (row) => (row.isActive ? 1 : 0),
      cell: (department) => (
        <StatusBadge kind="attendance" value={department.isActive} />
      ),
    },
  ];
}

export function getDepartmentEmployeeColumns(
  periodParams: PeriodQueryParams,
): DataTableColumn<DepartmentEmployeeMetrics>[] {
  return [
    {
      id: "employee",
      header: "Employee",
      sortValue: (row) => fullName(row.employee),
      cell: ({ employee }) => (
        <div className="flex min-w-0 items-center gap-2.5">
          <Avatar
            initials={initials(employee.firstName, employee.lastName)}
            size="sm"
          />
          <div className="min-w-0">
            <Link
              to={analyticsLink(
                `/analytics/employees/${employee.id}`,
                periodParams,
              )}
              className="block truncate font-label text-label-md text-foreground hover:text-primary hover:underline"
            >
              {fullName(employee)}
            </Link>
            <span className="block truncate font-body text-label-sm text-muted-foreground">
              {employee.email}
            </span>
          </div>
        </div>
      ),
    },
    {
      id: "role",
      header: "Role",
      sortValue: (row) => row.employee.role,
      cell: ({ employee }) => <StatusBadge kind="role" value={employee.role} />,
    },
    {
      id: "status",
      header: "Status",
      sortValue: (row) => (row.employee.isActive ? 1 : 0),
      cell: ({ employee }) => (
        <StatusBadge kind="attendance" value={employee.isActive} />
      ),
    },
    {
      id: "tasksAssigned",
      header: "Assigned",
      align: "right",
      sortValue: (row) => row.metrics.tasksAssigned,
      cell: ({ metrics }) => metrics.tasksAssigned.toLocaleString("en-US"),
      cellClassName: "tabular-nums",
    },
    {
      id: "tasksCompleted",
      header: "Completed",
      align: "right",
      sortValue: (row) => row.metrics.tasksCompleted,
      cell: ({ metrics }) => metrics.tasksCompleted.toLocaleString("en-US"),
      cellClassName: "tabular-nums",
    },
    {
      id: "tasksInProgress",
      header: "In Progress",
      align: "right",
      sortValue: (row) => row.metrics.tasksInProgress,
      cell: ({ metrics }) => metrics.tasksInProgress.toLocaleString("en-US"),
      cellClassName: "tabular-nums",
    },
    {
      id: "tasksOverdue",
      header: "Overdue",
      align: "right",
      sortValue: (row) => row.metrics.tasksOverdue,
      cell: ({ metrics }) => metrics.tasksOverdue.toLocaleString("en-US"),
      cellClassName: "tabular-nums",
    },
    {
      id: "completionRate",
      header: "Completion",
      align: "right",
      sortValue: (row) => row.metrics.completionRate ?? -1,
      cell: ({ metrics }) => formatPercent(metrics.completionRate),
      cellClassName: "tabular-nums",
    },
    {
      id: "approvalRate",
      header: "Approval",
      align: "right",
      sortValue: (row) => row.metrics.approvalRate ?? -1,
      cell: ({ metrics }) => formatPercent(metrics.approvalRate),
      cellClassName: "tabular-nums",
    },
    {
      id: "timeLogged",
      header: "Time Logged",
      align: "right",
      sortValue: (row) => row.metrics.timeLoggedSeconds,
      cell: ({ metrics }) => formatMetricDuration(metrics.timeLoggedSeconds),
      cellClassName: "tabular-nums",
    },
  ];
}
