import { Link } from "react-router";
import { ClipboardList } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

export function OverviewLimitedAccessCard({
  taskAnalyticsHref,
}: {
  taskAnalyticsHref: string;
}) {
  return (
    <Card>
      <CardContent className="flex flex-col gap-3">
        <p className="font-body text-body-sm text-muted-foreground">
          Your role can view performance analytics, but department and
          employee drill-down links are not available for this account.
        </p>
        <Button asChild variant="secondary" className="w-fit">
          <Link to={taskAnalyticsHref}>
            <ClipboardList aria-hidden="true" />
            Open Task Analytics
          </Link>
        </Button>
      </CardContent>
    </Card>
  );
}
