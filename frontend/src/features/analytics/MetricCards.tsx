import {
  Activity,
  CheckCircle2,
  CircleAlert,
  ClipboardList,
  Clock,
  FileText,
  MessageSquare,
  ThumbsUp,
  Timer,
  TrendingUp,
} from "lucide-react";
import { SummaryCard } from "@/components/shared/page";
import type { PerformanceMetrics } from "@/lib/api/types";
import {
  formatCount,
  formatMetricDuration,
  formatPercent,
} from "./helpers";

export function MetricCards({
  metrics,
  loading = false,
}: {
  metrics?: PerformanceMetrics;
  loading?: boolean;
}) {
  const reviewsHelper = metrics
    ? `${formatCount(metrics.reviews.approved)} approved · ${formatCount(
        metrics.reviews.rejected,
      )} rejected · ${formatCount(metrics.reviews.changesRequested)} changes`
    : undefined;

  return (
    <section
      aria-label="Performance metrics"
      className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
    >
      <SummaryCard
        label="Tasks Assigned"
        value={formatCount(metrics?.tasksAssigned)}
        helper={metrics ? `${formatCount(metrics.tasksInProgress)} open` : undefined}
        icon={<ClipboardList aria-hidden="true" />}
        loading={loading}
      />
      <SummaryCard
        label="Tasks Completed"
        value={formatCount(metrics?.tasksCompleted)}
        helper="Cohort assignments"
        icon={<CheckCircle2 aria-hidden="true" />}
        tone="success"
        loading={loading}
      />
      <SummaryCard
        label="Tasks In Progress"
        value={formatCount(metrics?.tasksInProgress)}
        helper="Assigned, active, paused or submitted"
        icon={<Clock aria-hidden="true" />}
        tone="info"
        loading={loading}
      />
      <SummaryCard
        label="Completion Rate"
        value={formatPercent(metrics?.completionRate)}
        helper={
          metrics && metrics.completionRate !== null
            ? `${formatCount(metrics.tasksCompleted)} of ${formatCount(metrics.tasksAssigned)}`
            : "No assigned tasks"
        }
        icon={<TrendingUp aria-hidden="true" />}
        loading={loading}
      />
      <SummaryCard
        label="Overdue Tasks"
        value={formatCount(metrics?.tasksOverdue)}
        helper="Late or open past deadline"
        icon={<CircleAlert aria-hidden="true" />}
        tone="danger"
        loading={loading}
      />
      <SummaryCard
        label="Task Reports Submitted"
        value={formatCount(metrics?.taskReportsSubmitted)}
        helper="Report versions in period"
        icon={<FileText aria-hidden="true" />}
        tone="info"
        loading={loading}
      />
      <SummaryCard
        label="Task Report Reviews"
        value={formatCount(metrics?.reviews.total)}
        helper={reviewsHelper}
        icon={<MessageSquare aria-hidden="true" />}
        loading={loading}
      />
      <SummaryCard
        label="Approval Rate"
        value={formatPercent(metrics?.approvalRate)}
        helper={
          metrics && metrics.reviews.total > 0
            ? `${formatCount(metrics.reviews.approved)} of ${formatCount(metrics.reviews.total)} decisions`
            : "No reviewed reports"
        }
        icon={<ThumbsUp aria-hidden="true" />}
        tone="success"
        loading={loading}
      />
      <SummaryCard
        label="Time Logged"
        value={formatMetricDuration(metrics?.timeLoggedSeconds)}
        helper="Clipped to selected period"
        icon={<Timer aria-hidden="true" />}
        tone="warning"
        loading={loading}
      />
      <SummaryCard
        label="Avg Completed Duration"
        value={formatMetricDuration(metrics?.averageCompletedDurationSeconds)}
        helper={
          metrics && metrics.averageCompletedDurationSeconds !== null
            ? "Closed time per completed task"
            : "No completed tasks"
        }
        icon={<Activity aria-hidden="true" />}
        loading={loading}
      />
    </section>
  );
}
