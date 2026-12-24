import { and, asc, eq, lte } from "drizzle-orm";
import { db } from "../../db/index.js";
import { emailDeliveries } from "../../db/schema/index.js";

export interface ClaimedEmailDelivery {
  id: string;
  notificationId: string | null;
  recipient: string;
  attempts: number;
  subject: string;
  message: string;
}

export async function claimDueEmailDeliveries(
  input: {
    limit: number;
    now: Date;
    leaseSeconds: number;
  },
): Promise<ClaimedEmailDelivery[]> {
  return db.transaction(async (tx) => {
    const rows = await tx
      .select({
        id: emailDeliveries.id,
        notificationId: emailDeliveries.notificationId,
        recipient: emailDeliveries.recipient,
        attempts: emailDeliveries.attempts,
        subject: emailDeliveries.subject,
        message: emailDeliveries.message,
      })
      .from(emailDeliveries)
      .where(
        and(
          eq(emailDeliveries.status, "pending"),
          lte(emailDeliveries.nextAttemptAt, input.now),
        ),
      )
      .orderBy(
        asc(emailDeliveries.nextAttemptAt),
        asc(emailDeliveries.createdAt),
        asc(emailDeliveries.id),
      )
      .limit(input.limit)
      .for("update", { of: emailDeliveries, skipLocked: true });

    if (rows.length === 0) {
      return [];
    }

    const leaseUntil = new Date(
      input.now.getTime() + input.leaseSeconds * 1000,
    );

    const claimed: ClaimedEmailDelivery[] = [];
    for (const row of rows) {
      const attempts = row.attempts + 1;
      await tx
        .update(emailDeliveries)
        .set({
          attempts,
          nextAttemptAt: leaseUntil,
          updatedAt: input.now,
        })
        .where(eq(emailDeliveries.id, row.id));

      claimed.push({
        ...row,
        attempts,
      });
    }

    return claimed;
  });
}

export async function markEmailDeliverySent(input: {
  id: string;
  providerReference: string | null;
  now: Date;
}): Promise<void> {
  await db
    .update(emailDeliveries)
    .set({
      status: "sent",
      providerReference: input.providerReference,
      lastError: null,
      sentAt: input.now,
      updatedAt: input.now,
    })
    .where(eq(emailDeliveries.id, input.id));
}

export async function markEmailDeliveryFailed(input: {
  id: string;
  final: boolean;
  lastError: string;
  nextAttemptAt: Date;
  now: Date;
}): Promise<void> {
  await db
    .update(emailDeliveries)
    .set({
      status: input.final ? "failed" : "pending",
      lastError: input.lastError,
      nextAttemptAt: input.nextAttemptAt,
      updatedAt: input.now,
    })
    .where(eq(emailDeliveries.id, input.id));
}
