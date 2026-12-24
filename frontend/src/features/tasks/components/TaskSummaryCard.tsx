import { CalendarClock } from "lucide-react";
import { DetailGrid } from "@/components/shared/page";
import { StatusBadge } from "@/components/shared/status-badge";
import { Alert } from "@/components/ui/alert";
import { Card, CardContent } from "@/components/ui/card";
import type { TaskRecord } from "@/lib/api/types";
import { cn, formatDateTime } from "@/lib/utils";

export function TaskSummaryCard({
  task,
  overdue,
  deadlineExtended,
}: {
  task: TaskRecord;
  overdue: boolean;
  deadlineExtended: boolean;
}) {
  const references = [
    { label: "Client reference", value: task.clientReference },
    { label: "Shipment reference", value: task.shipmentReference },
    { label: "Container number", value: task.containerNumber },
    { label: "Warehouse reference", value: task.warehouseReference },
  ];
  const hasReferences = references.some((reference) => reference.value);

  return (
    <Card>
      <CardContent className="flex flex-col gap-5 p-5 sm:p-6">
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge kind="task" value={task.status} />
          <StatusBadge kind="priority" value={task.priority} />
          <span className="inline-flex items-center rounded-sm bg-surface-secondary px-2 py-0.5 font-label text-label-sm text-secondary-foreground">
            {task.responsibilityMode === "mixed"
              ? "Mixed responsibilities"
              : task.responsibilityMode === "shared"
                ? "Shared responsibility"
                : "Individual responsibilities"}
          </span>
          {overdue ? (
            <span className="inline-flex items-center gap-1 rounded-sm bg-danger-tint px-2 py-0.5 font-label text-label-sm text-danger">
              <CalendarClock className="size-3.5" aria-hidden="true" />
              Overdue
            </span>
          ) : null}
        </div>

        <p className="whitespace-pre-line font-body text-body-md text-secondary-foreground">
          {task.description}
        </p>

        {task.status === "cancelled" ? (
          <Alert variant="danger" title="Task cancelled">
            {task.cancellationReason ?? "No cancellation reason was recorded."}
            {task.cancelledAt ? ` · ${formatDateTime(task.cancelledAt)}` : ""}
          </Alert>
        ) : null}

        <DetailGrid
          columns={3}
          items={[
            {
              label: "Current deadline",
              value: (
                <span className={cn(overdue && "font-medium text-danger")}>
                  {formatDateTime(task.currentDeadline)}
                </span>
              ),
            },
            {
              label: "Original deadline",
              value: formatDateTime(task.originalDeadline),
            },
            {
              label: "Deadline extended",
              value: deadlineExtended ? "Yes" : "No",
            },
            {
              label: "Created",
              value: formatDateTime(task.createdAt),
            },
            {
              label: "Started",
              value: formatDateTime(task.startedAt),
            },
            {
              label: "Completed",
              value: formatDateTime(task.completedAt),
            },
          ]}
        />

        {hasReferences ? (
          <div className="flex flex-col gap-3 border-t border-border pt-4">
            <h2 className="font-headline text-headline-sm text-foreground">References</h2>
            <DetailGrid
              columns={2}
              items={references.map((reference) => ({
                label: reference.label,
                value: reference.value ?? "—",
              }))}
            />
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
