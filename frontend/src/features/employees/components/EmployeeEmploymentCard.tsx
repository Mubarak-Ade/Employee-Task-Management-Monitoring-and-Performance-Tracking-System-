import { ShieldCheck } from "lucide-react";
import { DetailGrid } from "@/components/shared/page";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { UserRecord } from "@/lib/api/types";
import { formatDateTime, roleLabel } from "@/lib/utils";

export function EmployeeEmploymentCard({
  employee,
  departmentName,
  statusText,
}: {
  employee: UserRecord;
  departmentName: string | null;
  statusText: string;
}) {
  return (
    <Card className="lg:col-span-2">
      <CardHeader>
        <CardTitle>Employment &amp; Authorization</CardTitle>
      </CardHeader>
      <CardContent>
        <DetailGrid
          items={[
            { label: "First name", value: employee.firstName },
            { label: "Last name", value: employee.lastName },
            { label: "Email address", value: employee.email },
            {
              label: "Role",
              value: (
                <span className="inline-flex items-center gap-2">
                  <ShieldCheck
                    className="size-4 text-muted-foreground"
                    aria-hidden="true"
                  />
                  {roleLabel(employee.role)}
                </span>
              ),
            },
            {
              label: "Department",
              value: departmentName ?? "Unassigned",
            },
            {
              label: "Account status",
              value: statusText,
            },
            ...(employee.invitationPending && employee.invitationExpiresAt
              ? [
                  {
                    label: "Invitation expires",
                    value: formatDateTime(employee.invitationExpiresAt),
                  },
                ]
              : []),
            { label: "Member since", value: formatDateTime(employee.createdAt) },
            { label: "Last updated", value: formatDateTime(employee.updatedAt) },
          ]}
        />
      </CardContent>
    </Card>
  );
}
