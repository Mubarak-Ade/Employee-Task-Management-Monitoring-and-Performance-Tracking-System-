import type { RequestHandler } from "express";
import type { UserRole } from "../../db/schema/enums.js";
import { AppError } from "../../shared/errors/app-error.js";
import { findActiveSessionForAuth } from "./auth.repository.js";
import type { Permission } from "./auth.permissions.js";
import { roleHasPermission } from "./auth.permissions.js";
import { verifyAccessToken } from "./auth.tokens.js";

export const requireAuth: RequestHandler = async (req, _res, next) => {
  try {
    const header = req.headers.authorization;
    if (!header?.startsWith("Bearer ")) {
      throw new AppError(401, "UNAUTHORIZED", "Authentication required");
    }

    const token = header.slice("Bearer ".length).trim();
    if (!token) {
      throw new AppError(401, "UNAUTHORIZED", "Authentication required");
    }

    const payload = await verifyAccessToken(token);
    if (!payload) {
      throw new AppError(401, "UNAUTHORIZED", "Invalid or expired access token");
    }

    const session = await findActiveSessionForAuth(
      payload.sessionId,
      payload.userId,
    );

    if (!session) {
      throw new AppError(
        401,
        "UNAUTHORIZED",
        "Session is invalid or has expired",
      );
    }

    req.user = session.user;
    req.auth = { sessionId: session.sessionId };
    next();
  } catch (err) {
    next(err);
  }
};

export function requireRole(...roles: UserRole[]): RequestHandler {
  return (req, _res, next) => {
    if (!req.user) {
      next(new AppError(401, "UNAUTHORIZED", "Authentication required"));
      return;
    }

    if (!roles.includes(req.user.role)) {
      next(
        new AppError(
          403,
          "FORBIDDEN",
          "You do not have permission to perform this action",
        ),
      );
      return;
    }

    next();
  };
}

export function requirePermission(permission: Permission): RequestHandler {
  return (req, _res, next) => {
    if (!req.user) {
      next(new AppError(401, "UNAUTHORIZED", "Authentication required"));
      return;
    }

    if (!roleHasPermission(req.user.role, permission)) {
      next(
        new AppError(
          403,
          "FORBIDDEN",
          "You do not have permission to perform this action",
        ),
      );
      return;
    }

    next();
  };
}

export function requireAnyPermission(...permissions: Permission[]): RequestHandler {
  return (req, _res, next) => {
    if (!req.user) {
      next(new AppError(401, "UNAUTHORIZED", "Authentication required"));
      return;
    }

    if (!permissions.some((p) => roleHasPermission(req.user!.role, p))) {
      next(
        new AppError(
          403,
          "FORBIDDEN",
          "You do not have permission to perform this action",
        ),
      );
      return;
    }

    next();
  };
}
