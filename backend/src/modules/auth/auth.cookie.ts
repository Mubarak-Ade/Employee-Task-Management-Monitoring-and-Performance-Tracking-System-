import type { CookieOptions, Request, Response } from "express";
import { env } from "../../app/config/env.js";

export const REFRESH_TOKEN_COOKIE = "refresh_token";
export const REFRESH_TOKEN_COOKIE_PATH = "/api/v1/auth";

export type RefreshTokenCookieSameSite = "lax" | "strict" | "none";

export function getRefreshCookieOptions(
  overrides: {
    nodeEnv?: string;
    sameSite?: RefreshTokenCookieSameSite;
  } = {},
): CookieOptions {
  const nodeEnv = overrides.nodeEnv ?? env.NODE_ENV;
  const sameSite = overrides.sameSite ?? env.REFRESH_TOKEN_COOKIE_SAMESITE;

  return {
    httpOnly: true,
    secure: nodeEnv === "production" || sameSite === "none",
    sameSite,
    path: REFRESH_TOKEN_COOKIE_PATH,
  };
}

export function setRefreshTokenCookie(
  res: Response,
  refreshToken: string,
): void {
  res.cookie(REFRESH_TOKEN_COOKIE, refreshToken, {
    ...getRefreshCookieOptions(),
    maxAge: env.REFRESH_TOKEN_TTL_SECONDS * 1000,
  });
}

export function clearRefreshTokenCookie(res: Response): void {
  res.clearCookie(REFRESH_TOKEN_COOKIE, getRefreshCookieOptions());
}

export function getRefreshTokenFromCookie(req: Request): string | undefined {
  const header = req.headers.cookie;
  if (!header) {
    return undefined;
  }

  for (const part of header.split(";")) {
    const separatorIndex = part.indexOf("=");
    if (separatorIndex === -1) {
      continue;
    }

    const name = part.slice(0, separatorIndex).trim();
    if (name !== REFRESH_TOKEN_COOKIE) {
      continue;
    }

    let value = part.slice(separatorIndex + 1).trim();
    if (value.startsWith('"') && value.endsWith('"')) {
      value = value.slice(1, -1);
    }

    if (!value) {
      return undefined;
    }

    try {
      return decodeURIComponent(value);
    } catch {
      return value;
    }
  }

  return undefined;
}
