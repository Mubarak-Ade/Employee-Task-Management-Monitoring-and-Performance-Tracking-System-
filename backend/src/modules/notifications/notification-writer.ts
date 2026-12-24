import { and, eq, inArray, isNull } from "drizzle-orm";
import { db } from "../../db/index.js";
import {
  emailDeliveries,
  notifications,
  users,
} from "../../db/schema/index.js";

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

export interface NotificationContentInput {
  type: string;
  title: string;
  message: string;
  resourceType?: string | null;
  resourceId?: string | null;
  dedupeKey?: string | null;
}

export interface NotifyUsersInput extends NotificationContentInput {
  userIds: readonly string[];
}

/**
 * Creates in-app notifications and pending email deliveries for active users
 * inside the caller's existing transaction. Deduplicated notifications that
 * already exist are skipped, including their email delivery.
 */
export async function createNotificationsForUsers(
  tx: Transaction,
  input: NotifyUsersInput,
): Promise<string[]> {
  const userIds = [...new Set(input.userIds)];
  if (userIds.length === 0) {
    return [];
  }

  const recipients = await tx
    .select({ id: users.id, email: users.email })
    .from(users)
    .where(
      and(
        inArray(users.id, userIds),
        eq(users.isActive, true),
        isNull(users.deletedAt),
      ),
    );

  if (recipients.length === 0) {
    return [];
  }

  const now = new Date();
  const inserted = await tx
    .insert(notifications)
    .values(
      recipients.map((recipient) => ({
        userId: recipient.id,
        type: input.type,
        title: input.title,
        message: input.message,
        resourceType: input.resourceType ?? null,
        resourceId: input.resourceId ?? null,
        dedupeKey: input.dedupeKey
          ? `${input.dedupeKey}:${recipient.id}`
          : null,
        createdAt: now,
      })),
    )
    .onConflictDoNothing({ target: notifications.dedupeKey })
    .returning({ id: notifications.id, userId: notifications.userId });

  if (inserted.length === 0) {
    return [];
  }

  const emailByUserId = new Map(
    recipients.map((recipient) => [recipient.id, recipient.email]),
  );

  await tx.insert(emailDeliveries).values(
    inserted.map((notification) => ({
      notificationId: notification.id,
      recipient: emailByUserId.get(notification.userId)!,
      subject: input.title,
      message: input.message,
      status: "pending" as const,
      attempts: 0,
      nextAttemptAt: now,
      createdAt: now,
      updatedAt: now,
    })),
  );

  return inserted.map((notification) => notification.id);
}

export async function createNotificationForUser(
  tx: Transaction,
  userId: string,
  input: NotificationContentInput,
): Promise<string[]> {
  return createNotificationsForUsers(tx, {
    ...input,
    userIds: [userId],
  });
}
