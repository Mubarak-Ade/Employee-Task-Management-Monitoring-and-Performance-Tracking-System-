import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { isActiveAssignment } from "@/features/tasks/helpers";
import type { TaskRecord } from "@/lib/api/types";

export function TaskAssignmentSummaryCard({ task }: { task: TaskRecord }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Assignment Summary</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3 font-body text-body-sm text-secondary-foreground">
        <div className="flex items-center justify-between gap-2">
          <span>Total assignments</span>
          <span className="font-medium tabular-nums text-foreground">
            {task.assignments.length}
          </span>
        </div>
        <div className="flex items-center justify-between gap-2">
          <span>Active assignments</span>
          <span className="font-medium tabular-nums text-foreground">
            {task.assignments.filter(isActiveAssignment).length}
          </span>
        </div>
        <div className="flex items-center justify-between gap-2">
          <span>Completed assignments</span>
          <span className="font-medium tabular-nums text-foreground">
            {task.assignments.filter((item) => item.status === "completed").length}
          </span>
        </div>
        <div className="flex items-center justify-between gap-2">
          <span>Cancelled assignments</span>
          <span className="font-medium tabular-nums text-foreground">
            {task.assignments.filter((item) => item.status === "cancelled").length}
          </span>
        </div>
      </CardContent>
    </Card>
  );
}
