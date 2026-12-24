import { Link } from "react-router";
import { CheckSquare, Clock } from "lucide-react";
import { ErrorState } from "@/components/shared/page";
import { Avatar } from "@/components/ui/card";
import { ListEmpty } from "@/features/dashboard/components/ListEmpty";
import { ListSkeleton } from "@/features/dashboard/components/ListSkeleton";
import { SurfaceCard } from "@/features/dashboard/components/SurfaceCard";
import type { RecentActivityRow } from "@/features/dashboard/types";

export function RecentActivitiesCard({
  recentActivities,
  isLoading,
  isError,
  errorText,
  onRetry,
}: {
  recentActivities: RecentActivityRow[];
  isLoading: boolean;
  isError: boolean;
  errorText: string;
  onRetry: () => void;
}) {
  return (
    <SurfaceCard ariaLabelledBy="recent-activities-heading">
      <h2
        id="recent-activities-heading"
        className="font-headline text-headline-md text-foreground"
      >
        Recent Activities
      </h2>

      {isLoading ? (
        <ListSkeleton rows={3} />
      ) : isError ? (
        <ErrorState
          className="py-6"
          title="Unable to load recent activities"
          message={errorText}
          onRetry={onRetry}
        />
      ) : recentActivities.length === 0 ? (
        <ListEmpty
          icon={<Clock className="size-4" aria-hidden="true" />}
          title="No recent activity"
          description="Task updates and submitted daily reports from your scope will appear here."
        />
      ) : (
        <ul className="flex flex-col gap-4">
          {recentActivities.map((activity) => (
            <li key={activity.key}>
              <Link
                to={activity.to}
                className="flex items-start gap-3 rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {activity.avatarInitials ? (
                  <Avatar
                    initials={activity.avatarInitials}
                    size="md"
                    className="shrink-0 border border-border"
                  />
                ) : (
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-full border border-border bg-surface-secondary text-secondary-foreground">
                    <CheckSquare
                      className="size-4"
                      aria-hidden="true"
                    />
                  </span>
                )}
                <span className="flex min-w-0 flex-col">
                  <span className="font-body text-body-sm text-foreground">
                    {activity.content}
                  </span>
                  <span className="font-label text-label-sm text-muted-foreground tabular-nums">
                    {activity.timeLabel}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </SurfaceCard>
  );
}
