import { useMemo } from "react";
import { Link, Navigate, useParams } from "react-router";
import { ArrowLeft, CheckCheck, ExternalLink } from "lucide-react";
import {
  ErrorState,
  PageContainer,
  PageHeader,
  PageLoading,
} from "@/components/shared/page";
import { Button } from "@/components/ui/button";
import { NotificationDetailSidebar } from "@/features/notifications/components/NotificationDetailSidebar";
import { NotificationMessageCard } from "@/features/notifications/components/NotificationMessageCard";
import {
  notificationResourceLink,
  notificationResourceLinkLabel,
} from "@/features/notifications/helpers";
import {
  useMarkNotificationDetailReadMutation,
  useNotificationDetailQuery,
} from "@/features/notifications/queries";
import { usePageTitle } from "@/hooks";
import {
  PERMISSIONS,
  hasPermission,
  type PermissionHolder,
} from "@/lib/permissions";
import { errorMessage } from "@/lib/utils";
import { useAuthStore } from "@/stores/auth-store";

export function NotificationDetailPage() {
  usePageTitle("Notification Details");
  const { id = "" } = useParams<{ id: string }>();
  const user = useAuthStore((state) => state.user);
  const permissions = useAuthStore((state) => state.permissions);
  const holder: PermissionHolder = useMemo(
    () => ({
      id: user?.id ?? "",
      role: user?.role ?? "",
      departmentId: user?.departmentId ?? null,
      permissions,
    }),
    [user, permissions],
  );
  const allowed = hasPermission(holder, PERMISSIONS.NOTIFICATIONS_MANAGE_OWN);

  const query = useNotificationDetailQuery(id, allowed);
  const markReadMutation = useMarkNotificationDetailReadMutation();

  if (!allowed) {
    return <Navigate to="/403" replace />;
  }

  if (!id) {
    return (
      <PageContainer>
        <ErrorState
          title="Notification not specified"
          message="The notification you are trying to view could not be identified."
        />
      </PageContainer>
    );
  }

  if (query.isLoading) {
    return (
      <PageContainer>
        <PageLoading label="Loading notification…" />
      </PageContainer>
    );
  }

  if (query.isError || !query.data) {
    return (
      <PageContainer>
        <PageHeader
          title="Notification Details"
          breadcrumbs={[
            { label: "Notifications", to: "/notifications" },
            { label: "Notification" },
          ]}
        />
        <ErrorState
          title="Unable to load this notification"
          message={errorMessage(
            query.error,
            "The notification could not be found or you do not have access to it.",
          )}
          onRetry={() => void query.refetch()}
        />
      </PageContainer>
    );
  }

  const notification = query.data;
  const isUnread = notification.readAt === null;
  const resourceLink = notificationResourceLink(notification);
  const linkLabel = notificationResourceLinkLabel(notification);

  return (
    <PageContainer>
      <PageHeader
        title="Notification Details"
        description="Full message and delivery details for this notification."
        breadcrumbs={[
          { label: "Notifications", to: "/notifications" },
          { label: "Notification" },
        ]}
        actions={
          <>
            <Button asChild variant="secondary">
              <Link to="/notifications">
                <ArrowLeft aria-hidden="true" />
                Back to Notifications
              </Link>
            </Button>
            {isUnread ? (
              <Button
                type="button"
                loading={markReadMutation.isPending}
                disabled={markReadMutation.isPending}
                onClick={() => markReadMutation.mutate(notification.id)}
              >
                <CheckCheck aria-hidden="true" />
                Mark as Read
              </Button>
            ) : null}
            {resourceLink && linkLabel ? (
              <Button asChild variant="secondary">
                <Link to={resourceLink}>
                  <ExternalLink aria-hidden="true" />
                  {linkLabel}
                </Link>
              </Button>
            ) : null}
          </>
        }
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <NotificationMessageCard
          notification={notification}
          isUnread={isUnread}
        />
        <NotificationDetailSidebar
          notification={notification}
          isUnread={isUnread}
          resourceLink={resourceLink}
          linkLabel={linkLabel}
        />
      </div>
    </PageContainer>
  );
}
