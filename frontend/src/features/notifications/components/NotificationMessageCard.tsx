import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { notificationTypeLabel } from "@/features/notifications/helpers";
import type { NotificationRecord } from "@/lib/api/types";
import { formatDateTime } from "@/lib/utils";

export function NotificationMessageCard({
  notification,
  isUnread,
}: {
  notification: NotificationRecord;
  isUnread: boolean;
}) {
  return (
    <Card className="lg:col-span-2">
      <CardContent className="flex flex-col gap-4 p-5 sm:p-6">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant={isUnread ? "primary" : "neutral"} dot>
            {isUnread ? "Unread" : "Read"}
          </Badge>
          <Badge variant="info">
            {notificationTypeLabel(notification.type)}
          </Badge>
        </div>
        <h2 className="font-headline text-headline-md text-foreground">
          {notification.title}
        </h2>
        <p className="whitespace-pre-line font-body text-body-md text-secondary-foreground">
          {notification.message}
        </p>
        <p className="border-t border-border pt-4 font-body text-label-sm text-muted-foreground">
          Received {formatDateTime(notification.createdAt)}
        </p>
      </CardContent>
    </Card>
  );
}
