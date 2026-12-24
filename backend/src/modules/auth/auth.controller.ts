import type { Request, Response } from "express";
import { AppError } from "../../shared/errors/app-error.js";
import { sendNoContent, sendSuccess } from "../../shared/http/api-response.js";
import {
  clearRefreshTokenCookie,
  getRefreshTokenFromCookie,
  setRefreshTokenCookie,
} from "./auth.cookie.js";
import * as accountLifecycle from "./account-lifecycle.service.js";
import { getPermissionsForRole } from "./auth.permissions.js";
import * as authService from "./auth.service.js";
import type {
  AccountTokenParams,
  ActivateAccountBody,
  ForgotPasswordBody,
  LoginBody,
  ResetPasswordBody,
} from "./auth.schemas.js";
import type { RequestMeta } from "./auth.types.js";

function getRequestMeta(req: Request): RequestMeta {
  return {
    userAgent: req.get("user-agent") ?? null,
    ipAddress: req.ip ?? null,
  };
}

function invalidRefreshTokenError(): AppError {
  return new AppError(
    401,
    "INVALID_REFRESH_TOKEN",
    "Invalid or expired refresh token",
  );
}

export async function login(req: Request, res: Response): Promise<void> {
  const result = await authService.login(
    req.body as LoginBody,
    getRequestMeta(req),
  );
  setRefreshTokenCookie(res, result.refreshToken);
  sendSuccess(res, result.response);
}

export async function refresh(req: Request, res: Response): Promise<void> {
  const refreshToken = getRefreshTokenFromCookie(req);
  if (!refreshToken) {
    clearRefreshTokenCookie(res);
    throw invalidRefreshTokenError();
  }

  try {
    const result = await authService.refresh(
      refreshToken,
      getRequestMeta(req),
    );
    setRefreshTokenCookie(res, result.refreshToken);
    sendSuccess(res, result.response);
  } catch (err) {
    if (err instanceof AppError && err.code === "INVALID_REFRESH_TOKEN") {
      clearRefreshTokenCookie(res);
    }
    throw err;
  }
}

export async function logout(req: Request, res: Response): Promise<void> {
  await authService.logout(req.auth!.sessionId);
  clearRefreshTokenCookie(res);
  sendNoContent(res);
}

export function me(req: Request, res: Response): void {
  sendSuccess(res, {
    user: req.user,
    permissions: [...getPermissionsForRole(req.user!.role)],
  });
}

export async function getActivationInfo(
  req: Request,
  res: Response,
): Promise<void> {
  const { token } = req.validatedParams as AccountTokenParams;
  const info = await accountLifecycle.getActivationInfo(token);
  sendSuccess(res, info);
}

export async function activateAccount(
  req: Request,
  res: Response,
): Promise<void> {
  const body = req.body as ActivateAccountBody;
  const result = await accountLifecycle.activateAccount(
    body.token,
    body.password,
    getRequestMeta(req),
  );
  setRefreshTokenCookie(res, result.refreshToken);
  sendSuccess(res, result.response);
}

export async function forgotPassword(
  req: Request,
  res: Response,
): Promise<void> {
  const body = req.body as ForgotPasswordBody;
  await accountLifecycle.requestPasswordReset(body.email);
  sendSuccess(
    res,
    { message: "If an account exists for that email, a message has been sent." },
    { status: 202 },
  );
}

export async function getPasswordResetInfo(
  req: Request,
  res: Response,
): Promise<void> {
  const { token } = req.validatedParams as AccountTokenParams;
  const info = await accountLifecycle.getPasswordResetInfo(token);
  sendSuccess(res, info);
}

export async function resetPassword(
  req: Request,
  res: Response,
): Promise<void> {
  const body = req.body as ResetPasswordBody;
  await accountLifecycle.resetPassword(body.token, body.password);
  sendNoContent(res);
}
