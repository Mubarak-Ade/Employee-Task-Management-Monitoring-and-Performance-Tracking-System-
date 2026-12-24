import { Link } from "react-router";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { analyticsLink, type PeriodQueryParams } from "../helpers";

export function EmployeeSelfScopeCard({
  periodParams,
  selfEmployeeId,
}: {
  periodParams: PeriodQueryParams;
  selfEmployeeId: string | null | undefined;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Your Performance Detail</CardTitle>
        <CardDescription>
          Your role can review your own individual metrics and
          supervisor evaluations.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {selfEmployeeId ? (
          <Button asChild>
            <Link
              to={analyticsLink(
                `/analytics/employees/${selfEmployeeId}`,
                periodParams,
              )}
            >
              Open Employee Analytics
              <ArrowRight aria-hidden="true" />
            </Link>
          </Button>
        ) : (
          <p className="font-body text-body-sm text-muted-foreground">
            No employee record is linked to your account.
          </p>
        )}
      </CardContent>
    </Card>
  );
}
