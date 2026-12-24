import type { PaginatedResult, PaginationMeta } from "./types";
import { ApiError } from "./errors";
import { sendRequest, type ApiResult, type RequestOptions } from "./http";
import { attemptRefresh, expireSession, getAccessToken } from "./session";

/**
 * Core request helper with a single 401 -> refresh -> retry cycle.
 */
export async function requestWithMeta<T, M = Record<string, unknown>>(
  path: string,
  options: RequestOptions = {},
): Promise<ApiResult<T, M>> {
  const useAuth = options.auth !== false;
  try {
    return await sendRequest<T, M>(path, options, useAuth ? getAccessToken() : null);
  } catch (error) {
    const isUnauthorized = error instanceof ApiError && error.status === 401;
    if (!isUnauthorized || !useAuth || options.skipRefresh) {
      throw error;
    }

    const refreshed = await attemptRefresh();
    if (!refreshed) {
      expireSession();
      throw new ApiError(401, "SESSION_EXPIRED", "Your session has expired. Please sign in again.");
    }

    try {
      return await sendRequest<T, M>(path, options, refreshed.accessToken);
    } catch (retryError) {
      if (retryError instanceof ApiError && retryError.status === 401) {
        expireSession();
        throw new ApiError(401, "SESSION_EXPIRED", "Your session has expired. Please sign in again.");
      }
      throw retryError;
    }
  }
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const result = await requestWithMeta<T>(path, options);
  return result.data;
}

export async function apiRequestFull<T, M = Record<string, unknown>>(
  path: string,
  options: RequestOptions = {},
): Promise<ApiResult<T, M>> {
  return requestWithMeta<T, M>(path, options);
}

export function toPaginated<T>(
  result: ApiResult<T[], { pagination?: PaginationMeta } | undefined>,
): PaginatedResult<T> {
  const pagination = result.meta?.pagination ?? {
    page: 1,
    limit: result.data.length || 20,
    total: result.data.length,
    totalPages: 1,
  };
  return { items: result.data, pagination };
}

import type { QueryParams } from "./query";

/** Fetches a paginated array endpoint (data: T[], meta.pagination). */
export async function apiList<T>(
  path: string,
  query?: QueryParams,
  options: Omit<RequestOptions, "query"> = {},
): Promise<PaginatedResult<T>> {
  const result = await requestWithMeta<T[], { pagination?: PaginationMeta }>(path, {
    ...options,
    query,
  });
  return toPaginated(result);
}
