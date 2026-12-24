import { Link } from "react-router";
import { UsersRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export function DepartmentMembershipCard({
  departmentId,
  canViewEmployees,
  isLoading,
  isError,
  total,
}: {
  departmentId: string;
  canViewEmployees: boolean;
  isLoading: boolean;
  isError: boolean;
  total: number;
}) {
  return (
    <Card className="h-fit">
      <CardHeader>
        <CardTitle>Membership</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {canViewEmployees ? (
          <>
            <p className="font-headline text-headline-lg tabular-nums text-foreground">
              {isLoading ? "…" : isError ? "—" : `${total}`}
            </p>
            <p className="font-body text-body-sm text-muted-foreground">
              employees assigned to this department.
            </p>
            <Button asChild variant="secondary" size="sm" className="w-fit">
              <Link to={`/employees?departmentId=${departmentId}`}>
                <UsersRound aria-hidden="true" />
                View all members
              </Link>
            </Button>
          </>
        ) : (
          <p className="font-body text-body-sm text-muted-foreground">
            You do not have permission to view the member directory.
          </p>
        )}
      </CardContent>
    </Card>
  );
}
