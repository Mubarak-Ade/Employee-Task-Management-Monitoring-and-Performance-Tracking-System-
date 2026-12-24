import { db } from "../../db/index.js";
import { env } from "../../app/config/env.js";
import { AppError } from "../../shared/errors/app-error.js";
import type { AccountTokenType } from "../../db/schema/enums.js";
import {
  buildActivationUrl,
  buildInvitationEmail,
  buildPasswordResetEmail,
  buildPasswordResetUrl,
} from "./account-email.js";
import { generateAccountToken, hashAccountToken } from "./account-token.js";
import * as tokenRepository from "./account-token.repository.js";
import type {
  AccountTokenWithUser,
  Transaction,
} from "./account-token.repository.js";
import * as authRepository from "./auth.repository.js";
import { hashPassword } from "./auth.password.js";
import { createAuthSession } from "./auth.service.js";
import type { AuthResult, RequestMeta } from "./auth.types.js";

const COOLDOWN_SECONDS = 60;

export interface AccountUserSummary {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
}

export interface IssuedAccountLink {
  expiresAt: Date;
  url: string;
}

export interface ActivationInfo {
  firstName: string;
  lastName: string;
  email: string;
  expiresAt: Date;
}

export interface InvitationLink {
  expiresAt: Date;
  activationUrl: string;
}

export interface PasswordResetLink {
  expiresAt: Date;
  resetUrl: string;
}

function tokenInvalidError(): AppError {
  return new AppError(
    400,
    "ACCOUNT_TOKEN_INVALID",
    "This link is invalid or has already been used",
  );
}

function tokenExpiredError(): AppError {
  return new AppError(
    400,
    "ACCOUNT_TOKEN_EXPIRED",
    "This link has expired",
  );
}

function accountInactiveError(): AppError {
  return new AppError(
    403,
    "ACCOUNT_INACTIVE",
    "This account has been deactivated",
  );
}

function tokenTtlMs(type: AccountTokenType): number {
  if (type === "invitation") {
    return env.INVITATION_TTL_HOURS * 60 * 60 * 1000;
  }
  return env.PASSWORD_RESET_TTL_MINUTES * 60 * 1000;
}

async function issueToken(
  tx: Transaction,
  user: AccountUserSummary,
  type: AccountTokenType,
  createdBy: string | null,
  now: Date,
): Promise<IssuedAccountLink> {
  await tokenRepository.revokeActiveTokens(tx, {
    userId: user.id,
    type,
    now,
  });

  const rawToken = generateAccountToken();
  const expiresAt = new Date(now.getTime() + tokenTtlMs(type));

  await tokenRepository.createAccountToken(tx, {
    userId: user.id,
    type,
    tokenHash: hashAccountToken(rawToken),
    expiresAt,
    createdBy,
    createdAt: now,
  });

  const url =
    type === "invitation"
      ? buildActivationUrl(rawToken)
      : buildPasswordResetUrl(rawToken);

  const content =
    type === "invitation"
      ? buildInvitationEmail({
          firstName: user.firstName,
          activationUrl: url,
          expiresAt,
        })
      : buildPasswordResetEmail({
          firstName: user.firstName,
          resetUrl: url,
          expiresAt,
        });

  await tokenRepository.enqueueAccountEmail(tx, {
    recipient: user.email,
    subject: content.subject,
    message: content.message,
    now,
  });

  return { expiresAt, url };
}

export async function issueInvitation(
  tx: Transaction,
  user: AccountUserSummary,
  createdBy: string | null,
  now: Date = new Date(),
): Promise<InvitationLink> {
  const issued = await issueToken(tx, user, "invitation", createdBy, now);
  return {
    expiresAt: issued.expiresAt,
    activationUrl: issued.url,
  };
}

export async function issuePasswordReset(
  tx: Transaction,
  user: AccountUserSummary,
  createdBy: string | null,
  now: Date = new Date(),
): Promise<PasswordResetLink> {
  const issued = await issueToken(tx, user, "password_reset", createdBy, now);
  return {
    expiresAt: issued.expiresAt,
    resetUrl: issued.url,
  };
}

function assertTokenUsable(
  token: AccountTokenWithUser | undefined,
  now: Date,
): asserts token is AccountTokenWithUser {
  if (!token || token.usedAt || token.revokedAt || token.user.deletedAt) {
    throw tokenInvalidError();
  }

  if (token.expiresAt.getTime() <= now.getTime()) {
    throw tokenExpiredError();
  }

  if (!token.user.isActive) {
    throw accountInactiveError();
  }
}

async function getValidToken(
  rawToken: string,
  type: AccountTokenType,
  now: Date,
): Promise<AccountTokenWithUser> {
  const token = await tokenRepository.findTokenByHash(
    hashAccountToken(rawToken),
    type,
  );
  assertTokenUsable(token, now);
  return token;
}

export async function getActivationInfo(
  token: string,
): Promise<ActivationInfo> {
  const now = new Date();
  const row = await getValidToken(token, "invitation", now);

  return {
    firstName: row.user.firstName,
    lastName: row.user.lastName,
    email: row.user.email,
    expiresAt: row.expiresAt,
  };
}

export async function activateAccount(
  token: string,
  password: string,
  meta: RequestMeta,
): Promise<AuthResult> {
  const passwordHash = await hashPassword(password);
  const now = new Date();

  const user = await db.transaction(async (tx) => {
    const row = await tokenRepository.findTokenByHashForUpdate(
      tx,
      hashAccountToken(token),
      "invitation",
    );
    assertTokenUsable(row, now);

    await tokenRepository.markTokenUsed(tx, row.id, now);
    await tokenRepository.updateUserPassword(tx, {
      userId: row.userId,
      passwordHash,
      now,
    });
    await tokenRepository.revokeAllPendingTokens(tx, row.userId, now);

    return row.user;
  });

  return createAuthSession(
    {
      id: user.id,
      firstName: user.firstName,
      lastName: user.lastName,
      email: user.email,
      role: user.role,
      departmentId: user.departmentId,
    },
    meta,
  );
}

export async function getPasswordResetInfo(
  token: string,
): Promise<ActivationInfo> {
  const now = new Date();
  const row = await getValidToken(token, "password_reset", now);

  return {
    firstName: row.user.firstName,
    lastName: row.user.lastName,
    email: row.user.email,
    expiresAt: row.expiresAt,
  };
}

export async function resetPassword(
  token: string,
  password: string,
): Promise<void> {
  const passwordHash = await hashPassword(password);
  const now = new Date();

  await db.transaction(async (tx) => {
    const row = await tokenRepository.findTokenByHashForUpdate(
      tx,
      hashAccountToken(token),
      "password_reset",
    );
    assertTokenUsable(row, now);

    await tokenRepository.markTokenUsed(tx, row.id, now);
    await tokenRepository.updateUserPassword(tx, {
      userId: row.userId,
      passwordHash,
      now,
    });
    await tokenRepository.revokeAllPendingTokens(tx, row.userId, now);
    await tokenRepository.revokeSessionsForUser(tx, row.userId, now);
  });
}

export async function requestPasswordReset(email: string): Promise<void> {
  const user = await authRepository.findUserByEmail(email);
  if (!user || !user.isActive) {
    return;
  }

  const now = new Date();
  const type: AccountTokenType =
    user.passwordHash === null ? "invitation" : "password_reset";
  const latest = await tokenRepository.findLatestSelfServiceTokenCreatedAt(
    user.id,
    type,
  );

  if (
    latest &&
    now.getTime() - latest.getTime() < COOLDOWN_SECONDS * 1000
  ) {
    return;
  }

  await db.transaction(async (tx) => {
    if (type === "invitation") {
      await issueInvitation(tx, user, null, now);
    } else {
      await issuePasswordReset(tx, user, null, now);
    }
  });
}

export async function revokeInvitation(userId: string): Promise<void> {
  const now = new Date();
  const revoked = await db.transaction((tx) =>
    tokenRepository.revokeActiveTokens(tx, {
      userId,
      type: "invitation",
      now,
    }),
  );

  if (revoked === 0) {
    throw new AppError(
      404,
      "INVITATION_NOT_FOUND",
      "No active invitation was found",
    );
  }
}

export async function revokePendingTokensForUser(
  userId: string,
): Promise<void> {
  const now = new Date();
  await db.transaction((tx) =>
    tokenRepository.revokeAllPendingTokens(tx, userId, now),
  );
}
