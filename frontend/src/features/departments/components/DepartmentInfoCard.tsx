import { DetailGrid } from "@/components/shared/page";
import { StatusBadge } from "@/components/shared/status-badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { DepartmentRecord, UserRecord } from "@/lib/api/types";
import { formatDateTime, fullName, roleLabel } from "@/lib/utils";

export function DepartmentInfoCard({
  department,
  manager,
  managerError,
}: {
  department: DepartmentRecord;
  manager: UserRecord | undefined;
  managerError: unknown;
}) {
  return (
    <Card className="lg:col-span-2">
      <CardHeader>
        <CardTitle>Department Information</CardTitle>
      </CardHeader>
      <CardContent>
        <DetailGrid
          items={[
            { label: "Name", value: department.name },
            { label: "Code", value: department.code },
            {
              label: "Status",
              value: <StatusBadge kind="attendance" value={department.isActive} />,
            },
            {
              label: "Department manager",
              value: department.managerId
                ? manager
                  ? `${fullName(manager)} (${roleLabel(manager.role)})`
                  : employeeNameFallback(managerError)
                : "Unassigned",
            },
            {
              label: "Description",
              value: department.description || "No description provided.",
              fullWidth: true,
            },
            { label: "Created", value: formatDateTime(department.createdAt) },
            { label: "Last updated", value: formatDateTime(department.updatedAt) },
          ]}
        />
      </CardContent>
    </Card>
  );
}

function employeeNameFallback(error: unknown): string {
  return error ? "Assigned manager" : "Assigned manager";
}
