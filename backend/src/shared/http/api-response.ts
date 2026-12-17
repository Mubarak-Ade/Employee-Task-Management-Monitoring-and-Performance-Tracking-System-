import type { Response } from "express";

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface ResponseMeta {
  requestId?: string;
  pagination?: PaginationMeta;
}

export interface ApiSuccessResponse<T> {
  success: true;
  data: T;
  meta?: ResponseMeta;
}

export interface ApiErrorDetail {
  code: string;
  message: string;
  details?: unknown;
  stack?: string;
}

export interface ApiErrorResponse {
  success: false;
  error: ApiErrorDetail;
  meta?: ResponseMeta;
}

export type ApiResponse<T> = ApiSuccessResponse<T> | ApiErrorResponse;

export interface SendSuccessOptions {
  status?: number;
  meta?: ResponseMeta;
}

export interface SendErrorOptions {
  status: number;
  code: string;
  message: string;
  details?: unknown;
  stack?: string;
  meta?: ResponseMeta;
}

function readRequestId(res: Response): string | undefined {
  const header = res.getHeader("x-request-id");

  if (typeof header === "string" && header.length > 0) {
    return header;
  }

  if (Array.isArray(header) && typeof header[0] === "string" && header[0]) {
    return header[0];
  }

  if (typeof header === "number") {
    return String(header);
  }

  return undefined;
}

function buildMeta(
  res: Response,
  meta?: ResponseMeta,
): ResponseMeta | undefined {
  const combined: ResponseMeta = { ...(meta ?? {}) };
  const requestId = readRequestId(res);

  if (combined.requestId === undefined && requestId !== undefined) {
    combined.requestId = requestId;
  }

  return Object.keys(combined).length > 0 ? combined : undefined;
}

export function buildSuccessResponse<T>(
  data: T,
  meta?: ResponseMeta,
): ApiSuccessResponse<T> {
  const body: ApiSuccessResponse<T> = { success: true, data };
  if (meta !== undefined) {
    body.meta = meta;
  }
  return body;
}

export function buildErrorResponse(
  error: ApiErrorDetail,
  meta?: ResponseMeta,
): ApiErrorResponse {
  const body: ApiErrorResponse = {
    success: false,
    error: { code: error.code, message: error.message },
  };

  if (error.details !== undefined) {
    body.error.details = error.details;
  }

  if (error.stack !== undefined) {
    body.error.stack = error.stack;
  }

  if (meta !== undefined) {
    body.meta = meta;
  }

  return body;
}

export function sendSuccess<T>(
  res: Response,
  data: T,
  options: SendSuccessOptions = {},
): void {
  const meta = buildMeta(res, options.meta);
  res.status(options.status ?? 200).json(buildSuccessResponse(data, meta));
}

export function sendCreated<T>(
  res: Response,
  data: T,
  meta?: ResponseMeta,
): void {
  sendSuccess(res, data, { status: 201, meta });
}

export function sendPaginated<T>(
  res: Response,
  items: T[],
  pagination: PaginationMeta,
  meta?: ResponseMeta,
): void {
  sendSuccess(res, items, {
    status: 200,
    meta: { ...(meta ?? {}), pagination },
  });
}

export function sendNoContent(res: Response): void {
  res.status(204).send();
}

export function sendError(res: Response, options: SendErrorOptions): void {
  const meta = buildMeta(res, options.meta);
  const body = buildErrorResponse(
    {
      code: options.code,
      message: options.message,
      details: options.details,
      stack: options.stack,
    },
    meta,
  );
  res.status(options.status).json(body);
}
