import { Link } from "react-router";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { analyticsLink, type PeriodQueryParams } from "../helpers";

export function DepartmentAnalyticsUnavailableCard({
  periodParams,
  employeeId,
}: {
  periodParams: PeriodQueryParams;
  employeeId: string | null | undefined;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Department Analytics Unavailable</CardTitle>
        <CardDescription>
          Your role is scoped to your own performance analytics, so
          department comparisons are not available.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {employeeId ? (
          <Button asChild variant="secondary" className="w-fit">
            <Link
              to={analyticsLink(
                `/analytics/employees/${employeeId}`,
                periodParams,
              )}
            >
              Open Employee Analytics
            </Link>
          </Button>
        ) : null}
      </CardContent>
    </Card>
  );
}
