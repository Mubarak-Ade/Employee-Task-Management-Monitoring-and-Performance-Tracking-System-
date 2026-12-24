import { apiHttp } from "./http";
import { isRecord, parseBody } from "./parse";

export interface AuthLikeResponse {
  user: unknown;
  permissions: string[];
  accessToken: string;
  expiresIn: number;
}

export interface SessionHandlers {
  onTokenRefreshed?: (data: AuthLikeResponse) => void;
  onSessionExpired?: () => void;
}

let accessToken: string | null = null;
let refreshTimer: ReturnType<typeof setTimeout> | null = null;
let refreshPromise: Promise<AuthLikeResponse | null> | null = null;
let sessionHandlers: SessionHandlers = {};

export function configureSessionHandlers(handlers: SessionHandlers): void {
  sessionHandlers = handlers;
}

function clearRefreshTimer(): void {
  if (refreshTimer !== null) {
    clearTimeout(refreshTimer);
    refreshTimer = null;
  }
}

export function setAccessToken(token: string | null, expiresInSeconds?: number): void {
  accessToken = token;
  clearRefreshTimer();
  if (!token) return;

  if (expiresInSeconds && expiresInSeconds > 0) {
    // Refresh ahead of expiry so active sessions stay alive; expiring tokens
    // still get a short deferral to avoid a tight loop.
    const delaySeconds = Math.max(5, Math.min(expiresInSeconds * 0.8, Math.max(5, expiresInSeconds - 30)));
    refreshTimer = setTimeout(() => {
      void attemptRefresh().then((refreshed) => {
        if (!refreshed) expireSession();
      });
    }, delaySeconds * 1000);
  }
}

export function getAccessToken(): string | null {
  return accessToken;
}

export function expireSession(): void {
  clearRefreshTimer();
  accessToken = null;
  refreshPromise = null;
  sessionHandlers.onSessionExpired?.();
}

/**
 * Single-flight refresh. Every concurrent 401 or proactive timer shares the
 * same refresh request. Refresh cookie is HttpOnly; it is never read by JS.
 */
export async function attemptRefresh(): Promise<AuthLikeResponse | null> {
  if (!refreshPromise) {
    refreshPromise = (async () => {
      try {
        const response = await apiHttp.request<unknown>({
          url: "/auth/refresh",
          method: "POST",
          headers: { Accept: "application/json" },
          withCredentials: true,
        });
        const body = await parseBody(response.data);
        if (!isRecord(body) || body.success !== true) {
          return null;
        }
        const data = body.data as AuthLikeResponse;
        if (!data || typeof data.accessToken !== "string") return null;
        setAccessToken(data.accessToken, data.expiresIn);
        sessionHandlers.onTokenRefreshed?.({
          user: data.user,
          permissions: data.permissions,
          accessToken: data.accessToken,
          expiresIn: data.expiresIn,
        });
        return data;
      } catch {
        return null;
      } finally {
        refreshPromise = null;
      }
    })();
  }
  return refreshPromise;
}

/**
 * Used during app bootstrap to restore a session from the HttpOnly refresh
 * cookie. Does not emit the session-expired event when the cookie is absent.
 */
export async function restoreSession(): Promise<AuthLikeResponse | null> {
  const result = await attemptRefresh();
  if (!result) {
    clearRefreshTimer();
    accessToken = null;
  }
  return result;
}

export function clearLocalSession(): void {
  clearRefreshTimer();
  accessToken = null;
  refreshPromise = null;
}

export function resetSessionForTests(): void {
  clearLocalSession();
  sessionHandlers = {};
}
