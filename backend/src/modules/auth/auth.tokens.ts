import { createHash, randomBytes } from "node:crypto";
import { jwtVerify, SignJWT } from "jose";
import { env } from "../../app/config/env.js";
import type { UserRole } from "../../db/schema/enums.js";

const accessTokenKey = new TextEncoder().encode(env.JWT_ACCESS_SECRET);
const VALID_ROLES: readonly UserRole[] = ["super_admin", "supervisor", "staff"];

export interface AccessTokenPayload {
  userId: string;
  sessionId: string;
  role: UserRole;
}

export function signAccessToken(payload: AccessTokenPayload): Promise<string> {
  const now = Math.floor(Date.now() / 1000);

  return new SignJWT({
    sid: payload.sessionId,
    role: payload.role,
  })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setSubject(payload.userId)
    .setIssuedAt(now)
    .setExpirationTime(now + env.ACCESS_TOKEN_TTL_SECONDS)
    .sign(accessTokenKey);
}

export async function verifyAccessToken(
  token: string,
): Promise<AccessTokenPayload | null> {
  try {
    const { payload } = await jwtVerify(token, accessTokenKey, {
      algorithms: ["HS256"],
    });

    if (
      typeof payload.sub !== "string" ||
      typeof payload.sid !== "string" ||
      typeof payload.role !== "string" ||
      !VALID_ROLES.includes(payload.role as UserRole)
    ) {
      return null;
    }

    return {
      userId: payload.sub,
      sessionId: payload.sid,
      role: payload.role as UserRole,
    };
  } catch {
    return null;
  }
}

export function generateRefreshToken(): string {
  return randomBytes(48).toString("base64url");
}

export function hashRefreshToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function refreshTokenExpiryDate(now: Date = new Date()): Date {
  return new Date(now.getTime() + env.REFRESH_TOKEN_TTL_SECONDS * 1000);
}
