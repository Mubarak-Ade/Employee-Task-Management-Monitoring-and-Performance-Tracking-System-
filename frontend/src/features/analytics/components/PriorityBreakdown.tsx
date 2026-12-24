import { StatusBadge } from "@/components/shared/status-badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle, Progress } from "@/components/ui/card";
import type { TaskPriorityMetrics } from "@/lib/api/types";
import { formatCount, formatPercent } from "../helpers";
import { titleCase } from "@/lib/utils";

export function PriorityBreakdown({ rows }: { rows: TaskPriorityMetrics[] }) {
  return (
    <Card className="overflow-hidden">
      <CardHeader>
        <CardTitle>Priority Distribution</CardTitle>
        <CardDescription>
          Cohort assignments grouped by task priority. Completion rates show an em
          dash when no assignments exist for that priority.
        </CardDescription>
      </CardHeader>
      <div className="mt-4 overflow-x-auto">
        <table className="w-full min-w-[680px] border-collapse text-left">
          <caption className="sr-only">
            Assignment metrics grouped by task priority
          </caption>
          <thead className="border-b border-border bg-surface-secondary">
            <tr>
              <th
                scope="col"
                className="px-4 py-3 pl-5 font-label text-label-md text-secondary-foreground"
              >
                Priority
              </th>
              <th
                scope="col"
                className="px-4 py-3 text-right font-label text-label-md text-secondary-foreground"
              >
                Assigned
              </th>
              <th
                scope="col"
                className="px-4 py-3 text-right font-label text-label-md text-secondary-foreground"
              >
                Completed
              </th>
              <th
                scope="col"
                className="px-4 py-3 text-right font-label text-label-md text-secondary-foreground"
              >
                In Progress
              </th>
              <th
                scope="col"
                className="px-4 py-3 text-right font-label text-label-md text-secondary-foreground"
              >
                Overdue
              </th>
              <th
                scope="col"
                className="px-4 py-3 pr-5 font-label text-label-md text-secondary-foreground"
              >
                Completion
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {rows.map((row) => (
              <tr key={row.priority}>
                <th scope="row" className="px-4 py-3 pl-5 text-left">
                  <StatusBadge kind="priority" value={row.priority} />
                </th>
                <td className="px-4 py-3 text-right font-body text-body-sm tabular-nums text-foreground">
                  {formatCount(row.tasksAssigned)}
                </td>
                <td className="px-4 py-3 text-right font-body text-body-sm tabular-nums text-foreground">
                  {formatCount(row.tasksCompleted)}
                </td>
                <td className="px-4 py-3 text-right font-body text-body-sm tabular-nums text-foreground">
                  {formatCount(row.tasksInProgress)}
                </td>
                <td className="px-4 py-3 text-right font-body text-body-sm tabular-nums text-foreground">
                  {formatCount(row.tasksOverdue)}
                </td>
                <td className="px-4 py-3 pr-5">
                  <div className="flex min-w-[130px] items-center gap-2">
                    <Progress
                      value={
                        row.completionRate === null ? 0 : row.completionRate * 100
                      }
                      label={
                        row.completionRate === null
                          ? `${titleCase(row.priority)} priority: no assignments`
                          : `${titleCase(row.priority)} priority completion rate ${formatPercent(row.completionRate)}`
                      }
                      className="w-20"
                    />
                    <span className="w-14 text-right font-body text-body-sm tabular-nums text-foreground">
                      {formatPercent(row.completionRate)}
                    </span>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
