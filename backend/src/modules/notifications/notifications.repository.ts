import {
  and,
  desc,
  eq,
  isNotNull,
  isNull,
  sql,
  type SQL,
} from "drizzle-orm";
import { db } from "../../db/index.js";
import { notifications } from "../../db/schema/index.js";
import type {
  ListNotificationsQuery,
  NotificationStatusFilter,
} from "./notifications.schemas.js";

export type NotificationRow = typeof notifications.$inferSelect;

export interface NotificationView {
  id: string;
  type: string;
  title: string;
  message: string;
  resourceType: string | null;
  resourceId: string | null;
  readAt: Date | null;
  createdAt: Date;
}

export interface ListNotificationsParams {
  userId: string;
  status: NotificationStatusFilter;
  type?: string;
  page: number;
  limit: number;
}

export interface ListNotificationsResult {
  items: NotificationView[];
  total: number;
  unreadCount: number;
}

const notificationViewSelection = {
  id: notifications.id,
  type: notifications.type,
  title: notifications.title,
  message: notifications.message,
  resourceType: notifications.resourceType,
  resourceId: notifications.resourceId,
  readAt: notifications.readAt,
  createdAt: notifications.createdAt,
} as const;

export async function listNotificationsForUser(
  params: ListNotificationsParams,
): Promise<ListNotificationsResult> {
  const conditions: SQL[] = [eq(notifications.userId, params.userId)];

  if (params.status === "unread") {
    conditions.push(isNull(notifications.readAt));
  } else if (params.status === "read") {
    conditions.push(isNotNull(notifications.readAt));
  }

  if (params.type !== undefined) {
    conditions.push(eq(notifications.type, params.type));
  }

  const whereClause = and(...conditions);

  const [countRows, unreadRows, rows] = await Promise.all([
    db
      .select({ total: sql<number>`cast(count(*) as int)` })
      .from(notifications)
      .where(whereClause),
    db
      .select({ total: sql<number>`cast(count(*) as int)` })
      .from(notifications)
      .where(
        and(
          eq(notifications.userId, params.userId),
          isNull(notifications.readAt),
        ),
      ),
    db
      .select(notificationViewSelection)
      .from(notifications)
      .where(whereClause)
      .orderBy(desc(notifications.createdAt), desc(notifications.id))
      .limit(params.limit)
      .offset((params.page - 1) * params.limit),
  ]);

  return {
    items: rows,
    total: countRows[0]?.total ?? 0,
    unreadCount: unreadRows[0]?.total ?? 0,
  };
}

export async function markNotificationReadForUser(
  userId: string,
  notificationId: string,
): Promise<NotificationView | undefined> {
  const [updated] = await db
    .update(notifications)
    .set({
      readAt: sql`coalesce(${notifications.readAt}, now())`,
    })
    .where(
      and(
        eq(notifications.id, notificationId),
        eq(notifications.userId, userId),
      ),
    )
    .returning(notificationViewSelection);

  return updated;
}
