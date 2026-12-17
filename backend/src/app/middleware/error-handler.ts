import type { ErrorRequestHandler, RequestHandler } from "express";
import { env } from "../config/env.js";
import { AppError } from "../../shared/errors/app-error.js";
import { logger } from "../../shared/utils/logger.js";

interface ErrorResponseBody {
  error: {
    code: string;
    message: string;
    details?: unknown;
    stack?: string;
  };
}

export const notFoundHandler: RequestHandler = (req, res) => {
  const body: ErrorResponseBody = {
    error: {
      code: "NOT_FOUND",
      message: `Route ${req.method} ${req.originalUrl} not found`,
    },
  };

  res.status(404).json(body);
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

  const body: ErrorResponseBody = {
    error: { code, message },
  };

  if (isAppError && err.details !== undefined) {
    body.error.details = err.details;
  }

  if (!isAppError && env.NODE_ENV !== "production" && err instanceof Error) {
    body.error.stack = err.stack;
  }

  res.status(statusCode).json(body);
};
