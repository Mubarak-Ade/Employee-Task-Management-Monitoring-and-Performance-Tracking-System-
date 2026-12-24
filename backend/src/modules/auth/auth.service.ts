import { env } from "../../app/config/env.js";
import { AppError } from "../../shared/errors/app-error.js";
import { getPermissionsForRole } from "./auth.permissions.js";
import { verifyPassword } from "./auth.password.js";
import * as authRepository from "./auth.repository.js";
import type { LoginBody } from "./auth.schemas.js";
import {
  generateRefreshToken,
  hashRefreshToken,
  refreshTokenExpiryDate,
  signAccessToken,
} from "./auth.tokens.js";
import type {
  AuthResult,
  AuthenticatedUser,
  RequestMeta,
} from "./auth.types.js";

function invalidCredentialsError(): AppError {
  return new AppError(
    401,
    "INVALID_CREDENTIALS",
    "Invalid email or password",
  );
}

function invalidRefreshTokenError(): AppError {
  return new AppError(
    401,
    "INVALID_REFRESH_TOKEN",
    "Invalid or expired refresh token",
  );
}

async function buildAuthResult(
  user: AuthenticatedUser,
  sessionId: string,
  refreshToken: string,
): Promise<AuthResult> {
  const accessToken = await signAccessToken({
    userId: user.id,
    sessionId,
    role: user.role,
  });

  return {
    response: {
      user,
      permissions: [...getPermissionsForRole(user.role)],
      accessToken,
      tokenType: "Bearer",
      expiresIn: env.ACCESS_TOKEN_TTL_SECONDS,
    },
    refreshToken,
  };
}

export async function createAuthSession(
  user: AuthenticatedUser,
  meta: RequestMeta,
): Promise<AuthResult> {
  const refreshToken = generateRefreshToken();
  const sessionId = await authRepository.createSession({
    userId: user.id,
    refreshTokenHash: hashRefreshToken(refreshToken),
    expiresAt: refreshTokenExpiryDate(),
    userAgent: meta.userAgent,
    ipAddress: meta.ipAddress,
  });

  return buildAuthResult(user, sessionId, refreshToken);
}

export async function login(
  input: LoginBody,
  meta: RequestMeta,
): Promise<AuthResult> {
  const user = await authRepository.findUserByEmail(input.email);

  if (!user || !user.passwordHash) {
    throw invalidCredentialsError();
  }

  const passwordValid = await verifyPassword(input.password, user.passwordHash);

  if (!passwordValid || !user.isActive) {
    throw invalidCredentialsError();
  }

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

export async function refresh(
  refreshToken: string,
  meta: RequestMeta,
): Promise<AuthResult> {
  const activeSession = await authRepository.findActiveSessionByRefreshHash(
    hashRefreshToken(refreshToken),
  );

  if (!activeSession) {
    throw invalidRefreshTokenError();
  }

  const nextRefreshToken = generateRefreshToken();
  const nextSessionId = await authRepository.rotateSession(
    activeSession.sessionId,
    {
      userId: activeSession.user.id,
      refreshTokenHash: hashRefreshToken(nextRefreshToken),
      expiresAt: refreshTokenExpiryDate(),
      userAgent: meta.userAgent,
      ipAddress: meta.ipAddress,
    },
  );

  if (!nextSessionId) {
    throw invalidRefreshTokenError();
  }

  return buildAuthResult(
    activeSession.user,
    nextSessionId,
    nextRefreshToken,
  );
}

export async function logout(sessionId: string): Promise<void> {
  await authRepository.revokeSession(sessionId);
}
