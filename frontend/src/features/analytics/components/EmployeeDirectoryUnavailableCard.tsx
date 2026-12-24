import { Link } from "react-router";
import { Building2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { analyticsLink, type PeriodQueryParams } from "../helpers";

export function EmployeeDirectoryUnavailableCard({
  periodParams,
  departmentId,
}: {
  periodParams: PeriodQueryParams;
  departmentId: string | null | undefined;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Employee Directory Unavailable</CardTitle>
        <CardDescription>
          Employee directory access is not available for your role.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <p className="font-body text-body-sm text-muted-foreground">
          You can still open departmental analytics for your
          authorized scope.
        </p>
        {departmentId ? (
          <Button asChild variant="secondary" className="w-fit">
            <Link
              to={analyticsLink(
                `/analytics/departments/${departmentId}`,
                periodParams,
              )}
            >
              <Building2 aria-hidden="true" />
              Open Department Analytics
            </Link>
          </Button>
        ) : null}
      </CardContent>
    </Card>
  );
}
