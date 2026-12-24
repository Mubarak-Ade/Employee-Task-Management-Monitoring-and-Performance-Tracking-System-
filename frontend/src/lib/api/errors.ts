import axios, { AxiosError } from "axios";
import { isRecord, parseBody, type ApiErrorEnvelope } from "./parse";

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

function isAbortError(error: unknown): boolean {
  if (error instanceof DOMException && error.name === "AbortError") return true;
  if (axios.isCancel(error)) return true;
  return axios.isAxiosError(error) && error.code === AxiosError.ERR_CANCELED;
}

function toAbortError(error: unknown): DOMException {
  if (error instanceof DOMException) return error;
  const signal = axios.isAxiosError(error)
    ? (error.config?.signal as AbortSignal | undefined)
    : undefined;
  if (signal?.reason instanceof DOMException) {
    return signal.reason;
  }
  return new DOMException("The operation was aborted.", "AbortError");
}

async function readError(status: number, rawBody: unknown): Promise<ApiError> {
  const body = await parseBody(rawBody);
  if (isRecord(body) && body.success === false) {
    const envelope = body as unknown as ApiErrorEnvelope;
    return new ApiError(
      status,
      envelope.error?.code ?? "REQUEST_FAILED",
      envelope.error?.message ?? `Request failed with status ${status}`,
      envelope.error?.details,
    );
  }
  if (status === 403) {
    return new ApiError(403, "FORBIDDEN", "You do not have permission to perform this action");
  }
  if (status === 404) {
    return new ApiError(404, "NOT_FOUND", "The requested resource was not found");
  }
  return new ApiError(
    status,
    "REQUEST_FAILED",
    status >= 500
      ? "The server encountered an error. Please try again."
      : `Request failed with status ${status}`,
  );
}

/** Maps Axios/network/abort failures into the API's typed error contract. */
export async function mapRequestError(error: unknown): Promise<never> {
  if (isAbortError(error)) {
    throw toAbortError(error);
  }
  if (axios.isAxiosError(error)) {
    if (!error.response) {
      throw new ApiError(
        0,
        "NETWORK_ERROR",
        "Unable to reach the server. Check your connection and try again.",
      );
    }
    throw await readError(error.response.status, error.response.data);
  }
  throw new ApiError(
    0,
    "NETWORK_ERROR",
    "Unable to reach the server. Check your connection and try again.",
  );
}
