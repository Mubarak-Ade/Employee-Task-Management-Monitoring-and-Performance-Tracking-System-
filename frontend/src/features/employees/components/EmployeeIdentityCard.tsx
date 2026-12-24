import { Mail } from "lucide-react";
import { StatusBadge } from "@/components/shared/status-badge";
import { Avatar, Card, CardContent } from "@/components/ui/card";
import type { AccountStatusValue } from "@/features/employees/account-status";
import type { UserRecord } from "@/lib/api/types";
import { fullName, initials } from "@/lib/utils";

export function EmployeeIdentityCard({
  employee,
  status,
}: {
  employee: UserRecord;
  status: AccountStatusValue;
}) {
  return (
    <Card className="h-fit">
      <CardContent className="flex flex-col items-center gap-3 pt-6 text-center">
        <Avatar
          initials={initials(employee.firstName, employee.lastName)}
          size="lg"
        />
        <div className="flex flex-col gap-1">
          <h2 className="font-headline text-headline-md text-foreground">
            {fullName(employee)}
          </h2>
          <p className="inline-flex items-center justify-center gap-1.5 font-body text-body-sm text-muted-foreground">
            <Mail className="size-3.5" aria-hidden="true" />
            <span className="break-all">{employee.email}</span>
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-2">
          <StatusBadge kind="role" value={employee.role} />
          <StatusBadge kind="account" value={status} />
        </div>
      </CardContent>
    </Card>
  );
}
