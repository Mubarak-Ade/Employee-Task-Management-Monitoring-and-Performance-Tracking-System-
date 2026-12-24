import { Link } from "react-router";
import { ArrowRight, Bell } from "lucide-react";
import { DetailGrid } from "@/components/shared/page";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { notificationTypeLabel } from "@/features/notifications/helpers";
import type { NotificationRecord } from "@/lib/api/types";
import { formatDateTime } from "@/lib/utils";

export function NotificationDetailSidebar({
  notification,
  isUnread,
  resourceLink,
  linkLabel,
}: {
  notification: NotificationRecord;
  isUnread: boolean;
  resourceLink: string | null;
  linkLabel: string | null;
}) {
  return (
    <aside className="flex flex-col gap-6">
      <Card>
        <CardHeader>
          <CardTitle>Notification Details</CardTitle>
        </CardHeader>
        <CardContent>
          <DetailGrid
            columns={2}
            items={[
              {
                label: "Type",
                value: notificationTypeLabel(notification.type),
              },
              {
                label: "Status",
                value: (
                  <Badge variant={isUnread ? "primary" : "neutral"} dot>
                    {isUnread ? "Unread" : "Read"}
                  </Badge>
                ),
              },
              {
                label: "Received",
                value: formatDateTime(notification.createdAt),
              },
              {
                label: "Read at",
                value: notification.readAt
                  ? formatDateTime(notification.readAt)
                  : "Not read yet",
              },
            ]}
          />
        </CardContent>
      </Card>

      {resourceLink ? (
        <Card>
          <CardHeader>
            <CardTitle>Related Record</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <p className="font-body text-body-sm text-secondary-foreground">
              {linkLabel ??
                "This notification has a related record available in the workspace."}
            </p>
            <Button asChild variant="secondary" className="justify-between">
              <Link to={resourceLink}>
                <span className="flex items-center gap-2">
                  <Bell aria-hidden="true" />
                  {linkLabel ?? "Open Related Record"}
                </span>
                <ArrowRight aria-hidden="true" />
              </Link>
            </Button>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardContent className="flex items-start gap-2 p-4 font-body text-body-sm text-secondary-foreground">
            <Bell
              className="mt-0.5 size-4 shrink-0 text-muted-foreground"
              aria-hidden="true"
            />
            This notification does not include a direct link to a related
            record. Use the navigation to open the relevant task, report or
            request.
          </CardContent>
        </Card>
      )}
    </aside>
  );
}
