import { and, desc, eq, gt, isNull } from "drizzle-orm";
import { db } from "../../db/index.js";
import type { AccountTokenType, UserRole } from "../../db/schema/enums.js";
import {
  accountTokens,
  emailDeliveries,
  sessions,
  users,
} from "../../db/schema/index.js";

export type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

export type AccountTokenRow = typeof accountTokens.$inferSelect;

export interface AccountTokenUser {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  role: UserRole;
  departmentId: string | null;
  isActive: boolean;
  passwordHash: string | null;
  deletedAt: Date | null;
}

export interface AccountTokenWithUser extends AccountTokenRow {
  user: AccountTokenUser;
}

export interface CreateAccountTokenInput {
  userId: string;
  type: AccountTokenType;
  tokenHash: string;
  expiresAt: Date;
  createdBy: string | null;
  createdAt: Date;
}

const tokenWithUserSelection = {
  id: accountTokens.id,
  userId: accountTokens.userId,
  type: accountTokens.type,
  tokenHash: accountTokens.tokenHash,
  expiresAt: accountTokens.expiresAt,
  usedAt: accountTokens.usedAt,
  revokedAt: accountTokens.revokedAt,
  createdBy: accountTokens.createdBy,
  createdAt: accountTokens.createdAt,
  user: {
    id: users.id,
    firstName: users.firstName,
    lastName: users.lastName,
    email: users.email,
    role: users.role,
    departmentId: users.departmentId,
    isActive: users.isActive,
    passwordHash: users.passwordHash,
    deletedAt: users.deletedAt,
  },
} as const;

export async function revokeActiveTokens(
  tx: Transaction,
  input: {
    userId: string;
    type: AccountTokenType;
    now: Date;
  },
): Promise<number> {
  const revoked = await tx
    .update(accountTokens)
    .set({ revokedAt: input.now })
    .where(
      and(
        eq(accountTokens.userId, input.userId),
        eq(accountTokens.type, input.type),
        isNull(accountTokens.usedAt),
        isNull(accountTokens.revokedAt),
        gt(accountTokens.expiresAt, input.now),
      ),
    )
    .returning({ id: accountTokens.id });

  return revoked.length;
}

export async function revokeAllPendingTokens(
  tx: Transaction,
  userId: string,
  now: Date,
): Promise<void> {
  await tx
    .update(accountTokens)
    .set({ revokedAt: now })
    .where(
      and(
        eq(accountTokens.userId, userId),
        isNull(accountTokens.usedAt),
        isNull(accountTokens.revokedAt),
      ),
    );
}

export async function createAccountToken(
  tx: Transaction,
  input: CreateAccountTokenInput,
): Promise<AccountTokenRow> {
  const [created] = await tx
    .insert(accountTokens)
    .values(input)
    .returning();

  if (!created) {
    throw new Error("Failed to create account token");
  }

  return created;
}

export async function enqueueAccountEmail(
  tx: Transaction,
  input: {
    recipient: string;
    subject: string;
    message: string;
    now: Date;
  },
): Promise<void> {
  await tx.insert(emailDeliveries).values({
    notificationId: null,
    recipient: input.recipient,
    subject: input.subject,
    message: input.message,
    status: "pending",
    attempts: 0,
    nextAttemptAt: input.now,
    createdAt: input.now,
    updatedAt: input.now,
  });
}

export async function findTokenByHash(
  tokenHash: string,
  type: AccountTokenType,
): Promise<AccountTokenWithUser | undefined> {
  const rows = await db
    .select(tokenWithUserSelection)
    .from(accountTokens)
    .innerJoin(users, eq(accountTokens.userId, users.id))
    .where(
      and(
        eq(accountTokens.tokenHash, tokenHash),
        eq(accountTokens.type, type),
      ),
    )
    .limit(1);

  return rows[0];
}

export async function findTokenByHashForUpdate(
  tx: Transaction,
  tokenHash: string,
  type: AccountTokenType,
): Promise<AccountTokenWithUser | undefined> {
  const rows = await tx
    .select(tokenWithUserSelection)
    .from(accountTokens)
    .innerJoin(users, eq(accountTokens.userId, users.id))
    .where(
      and(
        eq(accountTokens.tokenHash, tokenHash),
        eq(accountTokens.type, type),
      ),
    )
    .limit(1)
    .for("update", { of: accountTokens });

  return rows[0];
}

export async function markTokenUsed(
  tx: Transaction,
  tokenId: string,
  now: Date,
): Promise<void> {
  await tx
    .update(accountTokens)
    .set({ usedAt: now })
    .where(eq(accountTokens.id, tokenId));
}

export async function updateUserPassword(
  tx: Transaction,
  input: {
    userId: string;
    passwordHash: string;
    now: Date;
  },
): Promise<void> {
  await tx
    .update(users)
    .set({ passwordHash: input.passwordHash, updatedAt: input.now })
    .where(eq(users.id, input.userId));
}

export async function revokeSessionsForUser(
  tx: Transaction,
  userId: string,
  now: Date,
): Promise<void> {
  await tx
    .update(sessions)
    .set({ revokedAt: now })
    .where(and(eq(sessions.userId, userId), isNull(sessions.revokedAt)));
}

export async function findLatestSelfServiceTokenCreatedAt(
  userId: string,
  type: AccountTokenType,
): Promise<Date | null> {
  const rows = await db
    .select({ createdAt: accountTokens.createdAt })
    .from(accountTokens)
    .where(
      and(
        eq(accountTokens.userId, userId),
        eq(accountTokens.type, type),
        isNull(accountTokens.createdBy),
      ),
    )
    .orderBy(desc(accountTokens.createdAt))
    .limit(1);

  return rows[0]?.createdAt ?? null;
}
