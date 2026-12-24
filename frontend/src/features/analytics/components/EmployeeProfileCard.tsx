import { StatusBadge } from "@/components/shared/status-badge";
import { Avatar, Card, CardContent } from "@/components/ui/card";
import type { AnalyticsEmployeeSummary } from "@/lib/api/types";
import { fullName, initials } from "@/lib/utils";

export function EmployeeProfileCard({
  employee,
  department,
}: {
  employee: AnalyticsEmployeeSummary;
  department: { id: string; name: string; code: string } | null;
}) {
  return (
    <Card>
      <CardContent className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-center gap-3">
          <Avatar
            initials={initials(employee.firstName, employee.lastName)}
            size="lg"
          />
          <div className="min-w-0">
            <h2 className="truncate font-headline text-headline-md text-foreground">
              {fullName(employee)}
            </h2>
            <p className="break-all font-body text-body-sm text-muted-foreground">
              {employee.email}
            </p>
            <p className="font-body text-label-sm text-muted-foreground">
              {department
                ? `${department.name} (${department.code})`
                : "Unassigned department"}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge kind="role" value={employee.role} />
          <StatusBadge kind="attendance" value={employee.isActive} />
        </div>
      </CardContent>
    </Card>
  );
}
