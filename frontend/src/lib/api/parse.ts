export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

async function parseBlobText(blob: Blob): Promise<string> {
  try {
    return await blob.text();
  } catch {
    return "";
  }
}

/** Normalizes Axios response payloads (JSON strings, Blobs, ArrayBuffers). */
export async function parseBody(body: unknown): Promise<unknown> {
  if (typeof Blob !== "undefined" && body instanceof Blob) {
    const text = await parseBlobText(body);
    if (!text) return undefined;
    try {
      return JSON.parse(text) as unknown;
    } catch {
      return undefined;
    }
  }
  if (body instanceof ArrayBuffer) {
    try {
      const text = new TextDecoder().decode(body);
      return text ? (JSON.parse(text) as unknown) : undefined;
    } catch {
      return undefined;
    }
  }
  if (typeof body === "string") {
    if (!body) return undefined;
    try {
      return JSON.parse(body) as unknown;
    } catch {
      return undefined;
    }
  }
  return body;
}

export interface ApiSuccessEnvelope<T, M> {
  success: true;
  data: T;
  meta?: M;
}

export interface ApiErrorEnvelope {
  success: false;
  error?: {
    code?: string;
    message?: string;
    details?: unknown;
  };
}
