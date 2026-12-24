import { Link } from "react-router";
import { Bell } from "lucide-react";
import { ErrorState } from "@/components/shared/page";
import { ListEmpty } from "@/features/dashboard/components/ListEmpty";
import { ListSkeleton } from "@/features/dashboard/components/ListSkeleton";
import { SurfaceCard } from "@/features/dashboard/components/SurfaceCard";
import { notificationDotClass } from "@/features/dashboard/helpers";
import { notificationTypeLabel } from "@/features/notifications/helpers";
import type { NotificationRecord } from "@/lib/api/types";
import { cn, formatRelative } from "@/lib/utils";

export function NotificationSummaryCard({
  notifications,
  notificationTotal,
  hasData,
  isLoading,
  isError,
  errorText,
  onRetry,
}: {
  notifications: NotificationRecord[];
  notificationTotal: number;
  hasData: boolean;
  isLoading: boolean;
  isError: boolean;
  errorText: string;
  onRetry: () => void;
}) {
  return (
    <SurfaceCard ariaLabelledBy="notification-summary-heading">
      <div className="flex items-center justify-between gap-2">
        <h2
          id="notification-summary-heading"
          className="font-headline text-headline-md text-foreground"
        >
          Notification Summary
        </h2>
        <Link
          to="/notifications"
          className="shrink-0 rounded-sm font-label text-label-sm text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          View all
          {hasData ? ` (${notificationTotal})` : ""}
        </Link>
      </div>

      {isLoading ? (
        <ListSkeleton rows={2} />
      ) : isError ? (
        <ErrorState
          className="py-6"
          title="Unable to load notifications"
          message={errorText}
          onRetry={onRetry}
        />
      ) : notifications.length === 0 ? (
        <ListEmpty
          icon={<Bell className="size-4" aria-hidden="true" />}
          title="No notifications yet"
          description="Updates about your tasks, reports and requests will appear here."
        />
      ) : (
        <ul className="flex flex-col gap-3">
          {notifications.slice(0, 2).map((notification) => (
            <li key={notification.id}>
              <Link
                to={`/notifications/${notification.id}`}
                className="flex items-start gap-3 rounded bg-surface-secondary p-3 transition-colors hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    "mt-2 size-2 shrink-0 rounded-full",
                    notificationDotClass(notification.type),
                  )}
                />
                <span className="flex min-w-0 flex-col">
                  <span className="truncate font-label text-label-sm text-foreground">
                    {notification.title}
                  </span>
                  <span className="truncate font-body text-body-sm text-secondary-foreground tabular-nums">
                    {notificationTypeLabel(notification.type)} ·{" "}
                    {formatRelative(notification.createdAt)}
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
