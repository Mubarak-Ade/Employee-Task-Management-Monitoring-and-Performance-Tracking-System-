import { useMemo } from "react";
import { Link, Navigate, useSearchParams } from "react-router";
import { Bell } from "lucide-react";
import { DataTable } from "@/components/shared/data-table";
import {
  ErrorState,
  PageContainer,
  PageHeader,
  Pagination,
  useTimestampFormatter,
} from "@/components/shared/page";
import { Button } from "@/components/ui/button";
import {
  type NotificationListParams,
  type NotificationStatusFilter,
} from "@/features/notifications/api";
import { getNotificationColumns } from "@/features/notifications/columns";
import { NotificationFilters } from "@/features/notifications/components/NotificationFilters";
import { NotificationSummaryCards } from "@/features/notifications/components/NotificationSummaryCards";
import { NOTIFICATION_TYPES } from "@/features/notifications/helpers";
import {
  useMarkNotificationReadMutation,
  useNotificationsListQuery,
} from "@/features/notifications/queries";
import { usePageTitle } from "@/hooks";
import {
  PERMISSIONS,
  hasPermission,
  type PermissionHolder,
} from "@/lib/permissions";
import { errorMessage } from "@/lib/utils";
import { useAuthStore } from "@/stores/auth-store";

export function NotificationsPage() {
  usePageTitle("Notification Centre");
  const [searchParams, setSearchParams] = useSearchParams();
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
  const formatTimestamp = useTimestampFormatter();

  const page = Math.max(1, Number(searchParams.get("page") ?? "1") || 1);
  const rawStatus = searchParams.get("status") ?? "";
  const statusParam: NotificationStatusFilter =
    rawStatus === "unread" || rawStatus === "read" ? rawStatus : "all";
  const rawType = searchParams.get("type") ?? "";
  const typeParam = (NOTIFICATION_TYPES as readonly string[]).includes(rawType)
    ? rawType
    : "";

  const params: NotificationListParams = {
    page,
    limit: 20,
    status: statusParam,
    ...(typeParam ? { type: typeParam } : {}),
  };

  const query = useNotificationsListQuery(params, allowed);
  const markReadMutation = useMarkNotificationReadMutation();

  const updateParam = (key: string, value: string) => {
    setSearchParams((previous) => {
      const next = new URLSearchParams(previous);
      if (value) next.set(key, value);
      else next.delete(key);
      next.set("page", "1");
      return next;
    });
  };

  const clearFilters = () => setSearchParams(new URLSearchParams());

  if (!allowed) {
    return <Navigate to="/403" replace />;
  }

  const hasFilters = statusParam !== "all" || Boolean(typeParam);
  const unreadCount = query.data?.unreadCount ?? 0;
  const total = query.data?.pagination.total ?? 0;
  const rows = query.data?.notifications ?? [];

  const columns = getNotificationColumns({
    formatTimestamp,
    isMarking: markReadMutation.isPending,
    markingId: markReadMutation.variables,
    onMarkRead: (notificationId) => markReadMutation.mutate(notificationId),
  });

  return (
    <PageContainer>
      <PageHeader
        title="Notification Centre"
        description="Updates about your task assignments, reports, time adjustments, reassignment requests and review decisions."
      />

      <NotificationSummaryCards
        isLoading={query.isLoading}
        unreadCount={unreadCount}
        total={total}
        hasFilters={hasFilters}
      />

      <NotificationFilters
        statusParam={statusParam}
        typeParam={typeParam}
        hasFilters={hasFilters}
        isLoading={query.isLoading}
        isError={query.isError}
        total={total}
        onUpdateParam={updateParam}
        onClearFilters={clearFilters}
      />

      {query.isError ? (
        <ErrorState
          title="Unable to load notifications"
          message={errorMessage(
            query.error,
            "Your notifications could not be loaded.",
          )}
          onRetry={() => void query.refetch()}
        />
      ) : (
        <section className="overflow-hidden rounded-md border border-border bg-card shadow-sm">
          <DataTable
            columns={columns}
            data={rows}
            getRowId={(notification) => notification.id}
            loading={query.isLoading}
            caption="Notifications"
            minWidthClass="min-w-[900px]"
            emptyTitle={
              hasFilters
                ? "No notifications match these filters"
                : "No notifications yet"
            }
            emptyDescription={
              hasFilters
                ? "Try a different status or type, or reset the filters."
                : "Notifications about tasks, reports, time adjustments and reassignments will appear here."
            }
            emptyIcon={<Bell className="size-5" aria-hidden="true" />}
            emptyAction={
              hasFilters ? (
                <Button variant="secondary" size="sm" onClick={clearFilters}>
                  Reset filters
                </Button>
              ) : null
            }
            footer={
              query.data && query.data.notifications.length > 0 ? (
                <Pagination
                  pagination={query.data.pagination}
                  itemLabel="notifications"
                  onPageChange={(nextPage) =>
                    updateParam("page", String(nextPage))
                  }
                />
              ) : null
            }
          />
        </section>
      )}
    </PageContainer>
  );
}
