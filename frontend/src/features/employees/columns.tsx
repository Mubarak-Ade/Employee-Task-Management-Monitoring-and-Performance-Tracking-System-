import { Link } from "react-router";
import { Eye } from "lucide-react";
import type { DataTableColumn } from "@/components/shared/data-table";
import { StatusBadge } from "@/components/shared/status-badge";
import { Avatar } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { accountStatus } from "@/features/employees/account-status";
import type { DepartmentRecord, UserRecord } from "@/lib/api/types";
import { fullName, initials } from "@/lib/utils";

export function createEmployeeColumns(
  departmentMap: Map<string, DepartmentRecord>,
): DataTableColumn<UserRecord>[] {
  return [
    {
      id: "employee",
      header: "Employee",
      cell: (employee) => (
        <div className="flex min-w-0 items-center gap-3">
          <Avatar
            initials={initials(employee.firstName, employee.lastName)}
            size="sm"
          />
          <div className="min-w-0">
            <Link
              to={`/employees/${employee.id}`}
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
      sortValue: (employee) => fullName(employee),
    },
    {
      id: "role",
      header: "Role",
      cell: (employee) => <StatusBadge kind="role" value={employee.role} />,
      sortValue: (employee) => employee.role,
    },
    {
      id: "department",
      header: "Department",
      cell: (employee) =>
        employee.departmentId
          ? departmentMap.get(employee.departmentId)?.name ??
            "Assigned department"
          : "—",
      sortValue: (employee) =>
        departmentMap.get(employee.departmentId ?? "")?.name ?? "",
    },
    {
      id: "status",
      header: "Status",
      cell: (employee) => (
        <StatusBadge kind="account" value={accountStatus(employee)} />
      ),
      sortValue: (employee) => accountStatus(employee),
    },
    {
      id: "actions",
      header: "Actions",
      align: "right",
      cell: (employee) => (
        <Button asChild variant="ghost" size="sm">
          <Link
            to={`/employees/${employee.id}`}
            aria-label={`View ${fullName(employee)}`}
          >
            <Eye aria-hidden="true" />
            View
          </Link>
        </Button>
      ),
    },
  ];
}
