import type { Request, Response } from "express";
import { getPermissionsForRole } from "./auth.permissions.js";
import * as authService from "./auth.service.js";
import type { LoginBody, RefreshBody } from "./auth.schemas.js";
import type { RequestMeta } from "./auth.types.js";

function getRequestMeta(req: Request): RequestMeta {
  return {
    userAgent: req.get("user-agent") ?? null,
    ipAddress: req.ip ?? null,
  };
}

export async function login(req: Request, res: Response): Promise<void> {
  const result = await authService.login(req.body as LoginBody, getRequestMeta(req));
  res.status(200).json(result);
}

export async function refresh(req: Request, res: Response): Promise<void> {
  const { refreshToken } = req.body as RefreshBody;
  const result = await authService.refresh(refreshToken, getRequestMeta(req));
  res.status(200).json(result);
}

export async function logout(req: Request, res: Response): Promise<void> {
  await authService.logout(req.auth!.sessionId);
  res.status(204).send();
}

export function me(req: Request, res: Response): void {
  res.status(200).json({
    user: req.user,
    permissions: [...getPermissionsForRole(req.user!.role)],
  });
}
