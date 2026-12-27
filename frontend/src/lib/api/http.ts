import axios, { type AxiosInstance, type AxiosRequestConfig, type AxiosResponse } from "axios";
import { ApiError, mapRequestError } from "./errors";
import { isRecord, parseBody, type ApiSuccessEnvelope } from "./parse";
import { buildQuery, type QueryParams } from "./query";

export const DEFAULT_API_BASE = "/api/v1";

export function resolveApiBaseUrl(raw: string | undefined): string {
  const trimmed = raw?.trim();
  if (!trimmed) {
    return DEFAULT_API_BASE;
  }

  const normalized = trimmed.replace(/\/+$/, "");
  return normalized.length > 0 ? normalized : DEFAULT_API_BASE;
}

export const API_BASE = resolveApiBaseUrl(import.meta.env.VITE_API_BASE_URL);

export const apiHttp: AxiosInstance = axios.create({
  baseURL: API_BASE,
  withCredentials: true,
});

const defaultApiAdapter = apiHttp.defaults.adapter;

export interface RequestOptions {
  method?: string;
  query?: QueryParams;
  body?: unknown;
  rawBody?: BodyInit;
  headers?: Record<string, string>;
  signal?: AbortSignal;
  /** Attach the in-memory access token. Defaults to true. */
  auth?: boolean;
  /** Do not attempt a refresh + retry on 401. */
  skipRefresh?: boolean;
}

export interface ApiResult<T, M = unknown> {
  data: T;
  meta?: M;
}

/** Sends one HTTP request to the API and unwraps the success envelope. */
export async function sendRequest<T, M>(
  path: string,
  options: RequestOptions,
  token: string | null,
): Promise<ApiResult<T, M>> {
  const headers: Record<string, string> = { Accept: "application/json", ...options.headers };
  let data: unknown;
  if (options.rawBody !== undefined) {
    data = options.rawBody;
  } else if (typeof FormData !== "undefined" && options.body instanceof FormData) {
    data = options.body;
  } else if (options.body !== undefined) {
    headers["Content-Type"] = "application/json";
    data = options.body;
  }
  if (token) headers.Authorization = `Bearer ${token}`;

  const config: AxiosRequestConfig = {
    url: `${path}${buildQuery(options.query)}`,
    method: options.method ?? "GET",
    headers,
    data,
    withCredentials: true,
    signal: options.signal,
  };

  let response: AxiosResponse<unknown>;
  try {
    response = await apiHttp.request<unknown>(config);
  } catch (error) {
    return mapRequestError(error);
  }

  if (response.status === 204) {
    return { data: undefined as T };
  }

  const body = await parseBody(response.data);
  if (isRecord(body) && body.success === true) {
    const envelope = body as unknown as ApiSuccessEnvelope<T, M>;
    return { data: envelope.data, meta: envelope.meta };
  }
  throw new ApiError(response.status, "INVALID_RESPONSE", "The server returned an unexpected response.");
}

export function getHeader(response: AxiosResponse<unknown>, name: string): string {
  const headers = response.headers as unknown;
  if (isRecord(headers)) {
    const getter = (headers as { get?: unknown }).get;
    if (typeof getter === "function") {
      const value = (getter as (headerName: string) => unknown).call(headers, name);
      if (value !== undefined && value !== null) return String(value);
    }
    const direct = headers[name] ?? headers[name.toLowerCase()];
    if (direct !== undefined && direct !== null) return String(direct);
  }
  return "";
}

export function resetApiHttpForTests(): void {
  apiHttp.defaults.adapter = defaultApiAdapter;
}
