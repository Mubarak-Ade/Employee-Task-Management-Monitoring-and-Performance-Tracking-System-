import type { PaginationMeta } from "../../shared/http/api-response.js";
import type { AuthenticatedUser } from "../auth/auth.types.js";
import { notificationNotFound } from "./notification-errors.js";
import * as notificationsRepository from "./notifications.repository.js";
import type { ListNotificationsQuery } from "./notifications.schemas.js";

export interface PaginatedNotifications {
  notifications: notificationsRepository.NotificationView[];
  unreadCount: number;
  pagination: PaginationMeta;
}

export async function listNotifications(
  actor: AuthenticatedUser,
  query: ListNotificationsQuery,
): Promise<PaginatedNotifications> {
  const result = await notificationsRepository.listNotificationsForUser({
    userId: actor.id,
    status: query.status,
    type: query.type,
    page: query.page,
    limit: query.limit,
  });

  return {
    notifications: result.items,
    unreadCount: result.unreadCount,
    pagination: {
      page: query.page,
      limit: query.limit,
      total: result.total,
      totalPages: Math.ceil(result.total / query.limit),
    },
  };
}

export async function markNotificationRead(
  actor: AuthenticatedUser,
  notificationId: string,
): Promise<notificationsRepository.NotificationView> {
  const notification = await notificationsRepository.markNotificationReadForUser(
    actor.id,
    notificationId,
  );

  if (!notification) {
    throw notificationNotFound();
  }

  return notification;
}
