import { and, eq, gt, isNull } from "drizzle-orm";
import { db } from "../../db/index.js";
import { sessions, users } from "../../db/schema/index.js";
import type { AuthenticatedUser } from "./auth.types.js";

export type UserRow = typeof users.$inferSelect;

export interface ActiveSessionWithUser {
  sessionId: string;
  user: AuthenticatedUser;
}

export interface NewSessionInput {
  userId: string;
  refreshTokenHash: string;
  expiresAt: Date;
  userAgent: string | null;
  ipAddress: string | null;
}

export async function findUserByEmail(email: string): Promise<UserRow | undefined> {
  const rows = await db
    .select()
    .from(users)
    .where(and(eq(users.email, email), isNull(users.deletedAt)))
    .limit(1);

  return rows[0];
}

export async function createSession(input: NewSessionInput): Promise<string> {
  const [created] = await db
    .insert(sessions)
    .values(input)
    .returning({ id: sessions.id });

  if (!created) {
    throw new Error("Failed to create session");
  }

  return created.id;
}

const activeSessionWithUserSelection = {
  sessionId: sessions.id,
  user: {
    id: users.id,
    firstName: users.firstName,
    lastName: users.lastName,
    email: users.email,
    role: users.role,
    departmentId: users.departmentId,
  },
};

export async function findActiveSessionForAuth(
  sessionId: string,
  userId: string,
): Promise<ActiveSessionWithUser | undefined> {
  const rows = await db
    .select(activeSessionWithUserSelection)
    .from(sessions)
    .innerJoin(users, eq(sessions.userId, users.id))
    .where(
      and(
        eq(sessions.id, sessionId),
        eq(sessions.userId, userId),
        isNull(sessions.revokedAt),
        gt(sessions.expiresAt, new Date()),
        eq(users.isActive, true),
        isNull(users.deletedAt),
      ),
    )
    .limit(1);

  return rows[0];
}

export async function findActiveSessionByRefreshHash(
  refreshTokenHash: string,
): Promise<ActiveSessionWithUser | undefined> {
  const rows = await db
    .select(activeSessionWithUserSelection)
    .from(sessions)
    .innerJoin(users, eq(sessions.userId, users.id))
    .where(
      and(
        eq(sessions.refreshTokenHash, refreshTokenHash),
        isNull(sessions.revokedAt),
        gt(sessions.expiresAt, new Date()),
        eq(users.isActive, true),
        isNull(users.deletedAt),
      ),
    )
    .limit(1);

  return rows[0];
}

export async function revokeSession(sessionId: string): Promise<void> {
  await db
    .update(sessions)
    .set({ revokedAt: new Date() })
    .where(and(eq(sessions.id, sessionId), isNull(sessions.revokedAt)));
}

export async function revokeSessionsForUser(userId: string): Promise<void> {
  await db
    .update(sessions)
    .set({ revokedAt: new Date() })
    .where(and(eq(sessions.userId, userId), isNull(sessions.revokedAt)));
}

export async function rotateSession(
  previousSessionId: string,
  newSession: NewSessionInput,
): Promise<string | null> {
  return db.transaction(async (tx) => {
    const [revoked] = await tx
      .update(sessions)
      .set({ revokedAt: new Date() })
      .where(
        and(
          eq(sessions.id, previousSessionId),
          isNull(sessions.revokedAt),
        ),
      )
      .returning({ id: sessions.id });

    if (!revoked) {
      return null;
    }

    const [created] = await tx
      .insert(sessions)
      .values(newSession)
      .returning({ id: sessions.id });

    if (!created) {
      throw new Error("Failed to create session");
    }

    return created.id;
  });
}
