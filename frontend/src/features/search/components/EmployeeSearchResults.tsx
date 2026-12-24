import { Link } from "react-router";
import { Users } from "lucide-react";
import { StatusBadge } from "@/components/shared/status-badge";
import { Badge } from "@/components/ui/badge";
import { Avatar } from "@/components/ui/card";
import { ResultSection } from "@/features/search/components/ResultSection";
import type { UserRecord } from "@/lib/api/types";
import { canViewEmployee, type PermissionHolder } from "@/lib/permissions";
import { fullName, initials, roleLabel } from "@/lib/utils";

export function EmployeeSearchResults({
  items,
  total,
  query,
  holder,
}: {
  items: UserRecord[];
  total: number;
  query: string;
  holder: PermissionHolder;
}) {
  return (
    <ResultSection
      title="Employees"
      icon={<Users aria-hidden="true" />}
      total={total}
      seeAllPath={`/employees?search=${encodeURIComponent(query)}`}
      isEmpty={items.length === 0}
    >
      <ul className="divide-y divide-border">
        {items.map((employee) => {
          const open = canViewEmployee(holder, employee);
          return (
            <li
              key={employee.id}
              className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5"
            >
              <div className="flex min-w-0 items-center gap-3">
                <Avatar
                  initials={initials(employee.firstName, employee.lastName)}
                  size="sm"
                />
                <div className="min-w-0">
                  {open ? (
                    <Link
                      to={`/employees/${employee.id}`}
                      className="block truncate font-label text-label-md text-foreground hover:text-primary hover:underline"
                    >
                      {fullName(employee)}
                    </Link>
                  ) : (
                    <span className="block truncate font-label text-label-md text-foreground">
                      {fullName(employee)}
                    </span>
                  )}
                  <span className="block truncate font-body text-label-sm text-muted-foreground">
                    {employee.email}
                  </span>
                </div>
              </div>
              <div className="flex shrink-0 flex-wrap items-center gap-2">
                <Badge variant="neutral">
                  {roleLabel(employee.role)}
                </Badge>
                <StatusBadge
                  kind="attendance"
                  value={employee.isActive ? "active" : "inactive"}
                />
              </div>
            </li>
          );
        })}
      </ul>
    </ResultSection>
  );
}
