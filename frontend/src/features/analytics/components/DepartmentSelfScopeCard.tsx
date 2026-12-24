import { Link } from "react-router";
import { ArrowRight, Building2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { analyticsLink, type PeriodQueryParams } from "../helpers";

export function DepartmentSelfScopeCard({
  periodParams,
  departmentId,
}: {
  periodParams: PeriodQueryParams;
  departmentId: string | null | undefined;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Your Department</CardTitle>
        <CardDescription>
          {departmentId
            ? "Your role can review aggregate metrics and per-employee performance for your department."
            : "Your account is not assigned to a department, so department analytics are unavailable."}
        </CardDescription>
      </CardHeader>
      <CardContent>
        {departmentId ? (
          <Button asChild>
            <Link
              to={analyticsLink(
                `/analytics/departments/${departmentId}`,
                periodParams,
              )}
            >
              <Building2 aria-hidden="true" />
              Open Department Analytics
              <ArrowRight aria-hidden="true" />
            </Link>
          </Button>
        ) : (
          <p className="font-body text-body-sm text-muted-foreground">
            Ask an administrator to assign your account to a
            department to view department analytics.
          </p>
        )}
      </CardContent>
    </Card>
  );
}
