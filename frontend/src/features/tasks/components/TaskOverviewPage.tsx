import { Link } from "react-router";
import { CheckCircle2, Clock, ListChecks, Plus, X } from "lucide-react";
import {
  EmptyState,
  ErrorState,
  PageContainer,
  PageHeader,
  SummaryCard,
} from "@/components/shared/page";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, Progress } from "@/components/ui/card";
import { RecentTaskCard } from "@/features/tasks/components/RecentTaskCard";
import { TASK_STATUS_ORDER } from "@/features/tasks/helpers";
import {
  useRecentTasksQuery,
  useTaskOverviewQuery,
  useTaskOverviewStatusCounts,
} from "@/features/tasks/queries";
import { usePageTitle } from "@/hooks";
import { canCreateTask, canViewRequests } from "@/lib/permissions";
import { errorMessage } from "@/lib/utils";
import { useAuthStore } from "@/stores/auth-store";

export function TaskOverviewPage() {
  usePageTitle("Task Overview");
  const permissions = useAuthStore((state) => state.permissions);
  const canCreate = canCreateTask({ permissions });
  const canSeeRequests = canViewRequests({ permissions });

  const overviewQuery = useTaskOverviewQuery();
  const recentQuery = useRecentTasksQuery();
  const statusQueries = useTaskOverviewStatusCounts();
  const total = overviewQuery.data?.pagination.total ?? 0;
  const active = statusQueries[0]?.data?.pagination.total ?? 0;
  const completed = statusQueries[1]?.data?.pagination.total ?? 0;
  const cancelled = statusQueries[2]?.data?.pagination.total ?? 0;
  const loadingCounts = statusQueries.some((result) => result.isLoading) || overviewQuery.isLoading;
  const recent = recentQuery.data?.items ?? [];

  return (
    <PageContainer>
      <PageHeader
        title="Task Overview"
        description="A summary of tasks within your authorized scope, derived from live task records."
        actions={
          <>
            <Button asChild variant="secondary">
              <Link to="/tasks">View All Tasks</Link>
            </Button>
            {canCreate ? (
              <Button asChild>
                <Link to="/tasks/new">
                  <Plus aria-hidden="true" />
                  Create Task
                </Link>
              </Button>
            ) : null}
          </>
        }
      />

      {overviewQuery.isError ? (
        <ErrorState
          title="Unable to load task overview"
          message={errorMessage(overviewQuery.error)}
          onRetry={() => void overviewQuery.refetch()}
        />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <SummaryCard
              label="All Tasks"
              value={total}
              icon={<ListChecks aria-hidden="true" />}
              loading={loadingCounts}
            />
            <SummaryCard
              label="Active"
              value={active}
              icon={<Clock aria-hidden="true" />}
              tone="info"
              loading={loadingCounts}
            />
            <SummaryCard
              label="Completed"
              value={completed}
              icon={<CheckCircle2 aria-hidden="true" />}
              tone="success"
              loading={loadingCounts}
            />
            <SummaryCard
              label="Cancelled"
              value={cancelled}
              icon={<X aria-hidden="true" />}
              tone="danger"
              loading={loadingCounts}
            />
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <CardHeader>
                <CardTitle>Status Distribution</CardTitle>
              </CardHeader>
              <CardContent className="flex flex-col gap-4">
                {statusQueries.map((result, index) => {
                  const status = TASK_STATUS_ORDER[index]!;
                  const count = result.data?.pagination.total ?? 0;
                  const percentage = total > 0 ? Math.round((count / total) * 100) : 0;
                  return (
                    <div key={status} className="flex flex-col gap-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <StatusBadge kind="task" value={status} />
                        <span className="font-body text-body-sm tabular-nums text-secondary-foreground">
                          {count} {count === 1 ? "task" : "tasks"} · {percentage}%
                        </span>
                      </div>
                      <Progress value={percentage} label={`${status} tasks`} />
                    </div>
                  );
                })}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Quick Actions</CardTitle>
              </CardHeader>
              <CardContent className="flex flex-col gap-2">
                <Button asChild variant="secondary" className="justify-start">
                  <Link to="/tasks">All Tasks</Link>
                </Button>
                <Button asChild variant="secondary" className="justify-start">
                  <Link to="/tasks?status=active">Active Tasks</Link>
                </Button>
                {canSeeRequests ? (
                  <Button asChild variant="secondary" className="justify-start">
                    <Link to="/requests">Reassignment Requests</Link>
                  </Button>
                ) : null}
                {canCreate ? (
                  <Button asChild className="justify-start">
                    <Link to="/tasks/new">
                      <Plus aria-hidden="true" />
                      Create New Task
                    </Link>
                  </Button>
                ) : null}
              </CardContent>
            </Card>

            <Card className="lg:col-span-3">
              <CardHeader>
                <CardTitle>Recent Tasks</CardTitle>
              </CardHeader>
              <CardContent>
                {recentQuery.isLoading ? (
                  <div className="flex flex-col gap-3">
                    {Array.from({ length: 4 }).map((_, index) => (
                      <div key={index} className="h-10 animate-pulse rounded-sm bg-surface-secondary" />
                    ))}
                  </div>
                ) : recent.length === 0 ? (
                  <EmptyState
                    title="No tasks yet"
                    description="Tasks created within your scope will appear here."
                    icon={<ListChecks className="size-5" aria-hidden="true" />}
                  />
                ) : (
                  <ul className="divide-y divide-border">
                    {recent.map((task) => (
                      <RecentTaskCard key={task.id} task={task} />
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          </div>
        </>
      )}
    </PageContainer>
  );
}
