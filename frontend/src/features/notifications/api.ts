import { ApiError, requestWithMeta } from "@/lib/api/client";
import type { NotificationListResult, NotificationRecord, PaginationMeta } from "@/lib/api/types";

export type NotificationStatusFilter = "all" | "unread" | "read";

export interface NotificationListParams {
  page?: number;
  limit?: number;
  status?: NotificationStatusFilter;
  type?: string;
}

interface NotificationsEnvelope {
  notifications: NotificationRecord[];
  unreadCount: number;
}

export async function listNotifications(
  params: NotificationListParams,
): Promise<NotificationListResult> {
  const result = await requestWithMeta<NotificationsEnvelope, { pagination?: PaginationMeta }>(
    "/notifications",
    {
      query: {
        page: params.page ?? 1,
        limit: params.limit ?? 20,
        status: params.status ?? "all",
        type: params.type,
      },
    },
  );
  const pagination = result.meta?.pagination ?? {
    page: params.page ?? 1,
    limit: params.limit ?? 20,
    total: result.data.notifications.length,
    totalPages: 1,
  };
  return {
    notifications: result.data.notifications,
    unreadCount: result.data.unreadCount,
    pagination,
  };
}

export async function markNotificationRead(id: string): Promise<NotificationRecord> {
  const result = await requestWithMeta<NotificationRecord>(`/notifications/${id}/read`, {
    method: "PATCH",
  });
  return result.data;
}

/**
 * There is no GET /notifications/:id endpoint; the detail view locates the
 * notification by scanning the user's paginated notification list.
 */
export async function fetchNotificationById(id: string): Promise<NotificationRecord> {
  let page = 1;
  let totalPages = 1;
  do {
    const result = await listNotifications({ page, limit: 100, status: "all" });
    const found = result.notifications.find((notification) => notification.id === id);
    if (found) return found;
    totalPages = result.pagination.totalPages;
    page += 1;
  } while (page <= totalPages && page <= 50);
  throw new ApiError(404, "NOTIFICATION_NOT_FOUND", "Notification not found");
}
