import { StatusBadge } from "@/components/shared/status-badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle, Progress } from "@/components/ui/card";
import type { AssignmentStatusCount } from "@/lib/api/types";
import { formatCount, formatPercent } from "../helpers";
import { titleCase } from "@/lib/utils";

export function AssignmentStatusBreakdown({
  rows,
}: {
  rows: AssignmentStatusCount[];
}) {
  const total = rows.reduce((sum, row) => sum + row.count, 0);

  return (
    <Card className="h-full">
      <CardHeader>
        <CardTitle>Assignment Status</CardTitle>
        <CardDescription>
          Current status of cohort assignments. Cancelled assignments are excluded.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {rows.map((row) => (
          <div key={row.status} className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-3">
              <StatusBadge kind="assignment" value={row.status} />
              <span className="font-body text-body-sm tabular-nums text-foreground">
                {formatCount(row.count)}
                {total > 0 ? (
                  <span className="ml-1.5 text-muted-foreground">
                    ({formatPercent(total === 0 ? null : row.count / total)})
                  </span>
                ) : null}
              </span>
            </div>
            <Progress
              value={total === 0 ? 0 : (row.count / total) * 100}
              label={`${titleCase(row.status)} assignments: ${row.count} of ${total}`}
            />
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
