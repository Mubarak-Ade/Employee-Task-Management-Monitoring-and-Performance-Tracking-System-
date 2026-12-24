import { Link } from "react-router";
import { CheckCheck, Eye } from "lucide-react";
import type { DataTableColumn } from "@/components/shared/data-table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { notificationTypeLabel } from "@/features/notifications/helpers";
import type { NotificationRecord } from "@/lib/api/types";
import { cn } from "@/lib/utils";

export interface NotificationColumnsOptions {
  formatTimestamp: (
    value: string | Date | null | undefined,
    fallback?: string,
  ) => string;
  isMarking: boolean;
  markingId: string | undefined;
  onMarkRead: (notificationId: string) => void;
}

export function getNotificationColumns({
  formatTimestamp,
  isMarking,
  markingId,
  onMarkRead,
}: NotificationColumnsOptions): DataTableColumn<NotificationRecord>[] {
  return [
    {
      id: "notification",
      header: "Notification",
      cell: (notification) => {
        const unread = notification.readAt === null;
        return (
          <div className="flex max-w-md flex-col gap-1">
            <div className="flex items-center gap-2">
              <span
                className={cn(
                  "size-2 shrink-0 rounded-full",
                  unread ? "bg-primary" : "bg-transparent",
                )}
                aria-hidden="true"
              />
              <Link
                to={`/notifications/${notification.id}`}
                className={cn(
                  "font-label text-label-md hover:text-primary hover:underline",
                  unread ? "text-foreground" : "text-secondary-foreground",
                )}
              >
                {notification.title}
              </Link>
              {unread ? <span className="sr-only">Unread</span> : null}
            </div>
            <p className="line-clamp-2 font-body text-body-sm text-muted-foreground">
              {notification.message}
            </p>
          </div>
        );
      },
      sortValue: (notification) => notification.title,
    },
    {
      id: "type",
      header: "Type",
      cell: (notification) => (
        <span className="font-body text-body-sm text-secondary-foreground">
          {notificationTypeLabel(notification.type)}
        </span>
      ),
      sortValue: (notification) => notificationTypeLabel(notification.type),
    },
    {
      id: "status",
      header: "Status",
      cell: (notification) => (
        <Badge
          variant={notification.readAt === null ? "primary" : "neutral"}
          dot
        >
          {notification.readAt === null ? "Unread" : "Read"}
        </Badge>
      ),
      sortValue: (notification) => (notification.readAt === null ? 0 : 1),
    },
    {
      id: "received",
      header: "Received",
      cell: (notification) => (
        <span className="font-body text-body-sm text-secondary-foreground">
          {formatTimestamp(notification.createdAt)}
        </span>
      ),
      sortValue: (notification) => notification.createdAt,
    },
    {
      id: "actions",
      header: "Actions",
      align: "right",
      cell: (notification) => {
        const unread = notification.readAt === null;
        const marking = isMarking && markingId === notification.id;
        return (
          <div className="flex flex-wrap items-center justify-end gap-1">
            {unread ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                loading={marking}
                disabled={isMarking}
                onClick={() => onMarkRead(notification.id)}
              >
                <CheckCheck aria-hidden="true" />
                Mark Read
              </Button>
            ) : null}
            <Button asChild variant="ghost" size="sm">
              <Link
                to={`/notifications/${notification.id}`}
                aria-label={`View notification: ${notification.title}`}
              >
                <Eye aria-hidden="true" />
                View
              </Link>
            </Button>
          </div>
        );
      },
    },
  ];
}
