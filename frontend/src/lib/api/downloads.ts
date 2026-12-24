import axios, { type AxiosResponse } from "axios";
import { ApiError, mapRequestError } from "./errors";
import { apiHttp, getHeader } from "./http";
import { isRecord, parseBody } from "./parse";
import { attemptRefresh, expireSession, getAccessToken } from "./session";

/**
 * Downloads an attachment. The backend can return either binary content or a
 * signed URL envelope for external storage.
 */
export async function downloadApiFile(
  path: string,
): Promise<{ blob?: Blob; url?: string; fileName?: string }> {
  const attempt = (token: string | null) =>
    apiHttp.request<Blob>({
      url: `${path}`,
      method: "GET",
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      withCredentials: true,
      responseType: "blob",
    });

  let response: AxiosResponse<Blob>;
  try {
    response = await attempt(getAccessToken());
  } catch (error) {
    if (axios.isAxiosError(error) && error.response?.status === 401) {
      const refreshed = await attemptRefresh();
      if (!refreshed) {
        expireSession();
        throw new ApiError(401, "SESSION_EXPIRED", "Your session has expired. Please sign in again.");
      }
      try {
        response = await attempt(refreshed.accessToken);
      } catch (retryError) {
        if (axios.isAxiosError(retryError) && retryError.response?.status === 401) {
          expireSession();
          throw new ApiError(401, "SESSION_EXPIRED", "Your session has expired. Please sign in again.");
        }
        return mapRequestError(retryError);
      }
    } else {
      return mapRequestError(error);
    }
  }

  const contentType = getHeader(response, "content-type");
  if (contentType.includes("application/json")) {
    const body = await parseBody(response.data);
    if (
      isRecord(body) &&
      body.success === true &&
      isRecord(body.data) &&
      typeof body.data.url === "string"
    ) {
      return { url: body.data.url };
    }
    throw new ApiError(response.status, "INVALID_RESPONSE", "Unable to resolve the download link.");
  }

  const payload = response.data;
  const blob =
    typeof Blob !== "undefined" && payload instanceof Blob
      ? payload
      : new Blob([payload as BlobPart]);
  const disposition = getHeader(response, "content-disposition");
  const match = /filename\*?=(?:UTF-8''|")?([^";]+)/i.exec(disposition);
  let fileName: string | undefined;
  if (match?.[1]) {
    try {
      fileName = decodeURIComponent(match[1].replace(/"/g, "").trim());
    } catch {
      fileName = match[1].replace(/"/g, "").trim();
    }
  }
  return { blob, fileName };
}
