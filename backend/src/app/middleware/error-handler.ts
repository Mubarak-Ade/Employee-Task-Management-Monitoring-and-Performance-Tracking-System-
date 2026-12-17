import type { ErrorRequestHandler, RequestHandler } from "express";
import { env } from "../config/env.js";
import { AppError } from "../../shared/errors/app-error.js";
import { sendError } from "../../shared/http/api-response.js";
import { logger } from "../../shared/utils/logger.js";

export const notFoundHandler: RequestHandler = (req, res) => {
  sendError(res, {
    status: 404,
    code: "NOT_FOUND",
    message: `Route ${req.method} ${req.originalUrl} not found`,
  });
};

export const errorHandler: ErrorRequestHandler = (err, req, res, next) => {
  if (res.headersSent) {
    next(err);
    return;
  }

  const isAppError = err instanceof AppError;
  const isInvalidJson =
    err instanceof SyntaxError &&
    (err as { status?: number }).status === 400 &&
    "body" in err;

  const statusCode = isAppError ? err.statusCode : isInvalidJson ? 400 : 500;
  const code = isAppError
    ? err.code
    : isInvalidJson
      ? "INVALID_JSON"
      : "INTERNAL_SERVER_ERROR";
  const message = isAppError
    ? err.message
    : isInvalidJson
      ? "Request body contains invalid JSON"
      : "An unexpected error occurred";

  const log = req.log ?? logger;
  if (statusCode >= 500) {
    log.error({ err }, "Unhandled request error");
  } else {
    log.warn({ err }, "Request failed");
  }

  const details = isAppError ? err.details : undefined;
  const stack =
    !isAppError && env.NODE_ENV !== "production" && err instanceof Error
      ? err.stack
      : undefined;

  sendError(res, { status: statusCode, code, message, details, stack });
};
