import { Link } from "react-router";
import { Eye, Pencil } from "lucide-react";
import type { DataTableColumn } from "@/components/shared/data-table";
import { StatusBadge } from "@/components/shared/status-badge";
import { Avatar } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import type { DepartmentRecord, UserRecord } from "@/lib/api/types";
import { fullName, initials, truncate } from "@/lib/utils";

export function createDepartmentColumns({
  employeeNameById,
  canManage,
}: {
  employeeNameById: Map<string, string>;
  canManage: boolean;
}): DataTableColumn<DepartmentRecord>[] {
  return [
    {
      id: "department",
      header: "Department",
      cell: (department) => (
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-sm bg-primary-tint font-label text-label-md text-primary">
            {department.code.slice(0, 3)}
          </span>
          <div className="min-w-0">
            <Link
              to={`/departments/${department.id}`}
              className="block truncate font-label text-label-md text-foreground hover:text-primary hover:underline"
            >
              {department.name}
            </Link>
            <span className="block truncate font-body text-label-sm text-muted-foreground">
              {department.code}
            </span>
          </div>
        </div>
      ),
      sortValue: (department) => department.name,
    },
    {
      id: "description",
      header: "Description",
      cell: (department) => (
        <span className="font-body text-body-sm text-secondary-foreground">
          {department.description ? truncate(department.description, 90) : "—"}
        </span>
      ),
    },
    {
      id: "manager",
      header: "Manager",
      cell: (department) =>
        department.managerId
          ? employeeNameById.get(department.managerId) ?? "Assigned manager"
          : "Unassigned",
      sortValue: (department) => employeeNameById.get(department.managerId ?? "") ?? "",
    },
    {
      id: "status",
      header: "Status",
      cell: (department) => <StatusBadge kind="attendance" value={department.isActive} />,
      sortValue: (department) => (department.isActive ? 1 : 0),
    },
    {
      id: "actions",
      header: "Actions",
      align: "right",
      cell: (department) => (
        <div className="flex justify-end gap-1">
          <Button asChild variant="ghost" size="sm">
            <Link to={`/departments/${department.id}`} aria-label={`View ${department.name}`}>
              <Eye aria-hidden="true" />
              View
            </Link>
          </Button>
          {canManage ? (
            <Button asChild variant="ghost" size="sm">
              <Link to={`/departments/${department.id}/edit`} aria-label={`Edit ${department.name}`}>
                <Pencil aria-hidden="true" />
                Edit
              </Link>
            </Button>
          ) : null}
        </div>
      ),
    },
  ];
}

export function createDepartmentMemberColumns(): DataTableColumn<UserRecord>[] {
  return [
    {
      id: "member",
      header: "Member",
      cell: (member) => (
        <div className="flex min-w-0 items-center gap-2.5">
          <Avatar initials={initials(member.firstName, member.lastName)} size="sm" />
          <div className="min-w-0">
            <Link
              to={`/employees/${member.id}`}
              className="block truncate font-label text-label-md text-foreground hover:text-primary hover:underline"
            >
              {fullName(member)}
            </Link>
            <span className="block truncate font-body text-label-sm text-muted-foreground">
              {member.email}
            </span>
          </div>
        </div>
      ),
    },
    {
      id: "role",
      header: "Role",
      cell: (member) => <StatusBadge kind="role" value={member.role} />,
    },
    {
      id: "status",
      header: "Status",
      cell: (member) => <StatusBadge kind="attendance" value={member.isActive} />,
    },
  ];
}
