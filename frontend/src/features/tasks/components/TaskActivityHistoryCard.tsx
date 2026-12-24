import { History } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { historyActionLabel, historyDetail } from "@/features/tasks/helpers";
import type { TaskHistoryEntry } from "@/lib/api/types";
import { cn, errorMessage, formatDateTime, fullName } from "@/lib/utils";

export function TaskActivityHistoryCard({
  history,
  isLoading,
  error,
  onRetry,
}: {
  history: TaskHistoryEntry[];
  isLoading: boolean;
  error: unknown;
  onRetry: () => void;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <History className="size-4 text-muted-foreground" aria-hidden="true" />
          Activity History
        </CardTitle>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="flex flex-col gap-3">
            <div className="h-12 animate-pulse rounded-sm bg-surface-secondary" />
            <div className="h-12 animate-pulse rounded-sm bg-surface-secondary" />
            <div className="h-12 animate-pulse rounded-sm bg-surface-secondary" />
          </div>
        ) : error ? (
          <div className="flex flex-col gap-2">
            <p className="font-body text-body-sm text-danger">
              {errorMessage(error, "Activity history could not be loaded.")}
            </p>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={onRetry}
            >
              Try again
            </Button>
          </div>
        ) : history.length === 0 ? (
          <p className="font-body text-body-sm text-muted-foreground">
            No history entries recorded yet.
          </p>
        ) : (
          <ol className="flex flex-col">
            {history.map((entry, index) => {
              const detail = historyDetail(entry);
              return (
                <li
                  key={entry.id}
                  className={cn(
                    "relative flex gap-3 pb-4",
                    index === history.length - 1 && "pb-0",
                  )}
                >
                  <div className="flex flex-col items-center">
                    <span className="mt-1 size-2 shrink-0 rounded-full bg-primary" aria-hidden="true" />
                    {index < history.length - 1 ? (
                      <span className="mt-1 w-px flex-1 bg-border" aria-hidden="true" />
                    ) : null}
                  </div>
                  <div className="flex min-w-0 flex-col gap-0.5">
                    <p className="font-label text-label-md text-foreground">
                      {historyActionLabel(entry.action)}
                    </p>
                    <p className="font-body text-label-sm text-muted-foreground">
                      {fullName(entry.actor)} · {formatDateTime(entry.createdAt)}
                    </p>
                    {detail ? (
                      <p className="font-body text-body-sm text-secondary-foreground">
                        {detail}
                      </p>
                    ) : null}
                    {entry.reason ? (
                      <p className="font-body text-body-sm text-secondary-foreground">
                        Reason: {entry.reason}
                      </p>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </CardContent>
    </Card>
  );
}
