import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  AxiosError,
  AxiosHeaders,
  type AxiosResponse,
  type InternalAxiosRequestConfig,
} from "axios";
import {
  ApiError,
  apiHttp,
  apiRequest,
  buildQuery,
  clearLocalSession,
  configureSessionHandlers,
  downloadApiFile,
  getAccessToken,
  requestWithMeta,
  resetApiClientForTests,
  restoreSession,
  setAccessToken,
} from "@/lib/api/client";
import { resolveApiBaseUrl } from "@/lib/api/http";
import { loginRequest, logoutRequest } from "@/features/auth/api";

interface AdapterResult {
  status: number;
  data?: unknown;
  headers?: Record<string, string>;
}

function ok<T>(data: T, meta?: unknown): AdapterResult {
  return {
    status: 200,
    data: { success: true, data, ...(meta !== undefined ? { meta } : {}) },
    headers: { "Content-Type": "application/json" },
  };
}

function errorResponse(status: number, code: string, message: string): AdapterResult {
  return {
    status,
    data: { success: false, error: { code, message } },
    headers: { "Content-Type": "application/json" },
  };
}

function networkError(config: InternalAxiosRequestConfig): never {
  throw new AxiosError("Network Error", AxiosError.ERR_NETWORK, config);
}

const AUTH_PAYLOAD = {
  user: {
    id: "user-1",
    firstName: "Ada",
    lastName: "Lovelace",
    email: "ada@example.com",
    role: "staff",
    departmentId: "dept-1",
  },
  permissions: ["tasks:view_assigned"],
  accessToken: "access-1",
  tokenType: "Bearer" as const,
  expiresIn: 900,
};

let requestLog: InternalAxiosRequestConfig[];
let adapterHandler: (config: InternalAxiosRequestConfig) => AdapterResult | Promise<AdapterResult>;

function mockAdapter(...results: AdapterResult[]): void {
  let index = 0;
  adapterHandler = () => results[Math.min(index++, results.length - 1)];
}

beforeEach(() => {
  resetApiClientForTests();
  requestLog = [];
  mockAdapter(ok(undefined));
  apiHttp.defaults.adapter = async (config) => {
    requestLog.push(config);
    const result = await adapterHandler(config);
    const response: AxiosResponse = {
      data: result.data,
      status: result.status,
      statusText: "",
      headers: new AxiosHeaders(result.headers ?? { "Content-Type": "application/json" }),
      config,
    };
    if (result.status >= 200 && result.status < 300) {
      return response;
    }
    throw new AxiosError(
      `Request failed with status code ${result.status}`,
      AxiosError.ERR_BAD_REQUEST,
      config,
      null,
      response,
    );
  };
});

afterEach(() => {
  resetApiClientForTests();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

describe("resolveApiBaseUrl", () => {
  it("defaults to the same-origin API path and normalizes configured URLs", () => {
    expect(resolveApiBaseUrl(undefined)).toBe("/api/v1");
    expect(resolveApiBaseUrl("")).toBe("/api/v1");
    expect(resolveApiBaseUrl("   ")).toBe("/api/v1");
    expect(resolveApiBaseUrl("/api/v1/")).toBe("/api/v1");
    expect(resolveApiBaseUrl("https://api.example.com/api/v1/")).toBe(
      "https://api.example.com/api/v1",
    );
    expect(resolveApiBaseUrl(" https://api.example.com ")).toBe(
      "https://api.example.com",
    );
  });

  it("configures the Axios client from VITE_API_BASE_URL", async () => {
    vi.resetModules();
    vi.stubEnv("VITE_API_BASE_URL", "https://api.example.com/api/v1/");

    const http = await import("@/lib/api/http");

    expect(http.API_BASE).toBe("https://api.example.com/api/v1");
    expect(http.apiHttp.defaults.baseURL).toBe(
      "https://api.example.com/api/v1",
    );
    expect(http.apiHttp.defaults.withCredentials).toBe(true);
  });
});

describe("buildQuery", () => {
  it("omits empty values and repeats arrays", () => {
    expect(buildQuery()).toBe("");
    expect(
      buildQuery({
        page: 2,
        search: "hello world",
        status: undefined,
        empty: "",
        nil: null,
        active: false,
        ids: ["a", "b"],
      }),
    ).toBe("?page=2&search=hello+world&active=false&ids=a&ids=b");
  });
});

describe("requestWithMeta", () => {
  it("sends JSON, parses envelopes and returns meta", async () => {
    mockAdapter(ok({ id: "task-1" }, { pagination: { total: 1 } }));
    setAccessToken("token-1");
    const result = await requestWithMeta<{ id: string }, { pagination: { total: number } }>(
      "/tasks/task-1",
      { query: { include: "assignments" } },
    );
    expect(result.data).toEqual({ id: "task-1" });
    expect(result.meta).toEqual({ pagination: { total: 1 } });
    const config = requestLog[0];
    expect(config.baseURL).toBe("/api/v1");
    expect(config.url).toBe("/tasks/task-1?include=assignments");
    expect(config.method).toBe("get");
    expect(config.withCredentials).toBe(true);
    expect(config.headers.get("Authorization")).toBe("Bearer token-1");
  });

  it("throws ApiError from error envelopes and network failures", async () => {
    mockAdapter(errorResponse(403, "FORBIDDEN", "Not allowed"));
    await expect(apiRequest("/tasks")).rejects.toMatchObject({
      name: "ApiError",
      status: 403,
      code: "FORBIDDEN",
      message: "Not allowed",
    });

    adapterHandler = networkError;
    await expect(apiRequest("/tasks")).rejects.toMatchObject({
      status: 0,
      code: "NETWORK_ERROR",
    });
  });

  it("serializes JSON request bodies and preserves FormData uploads", async () => {
    mockAdapter(ok({ id: "task-1" }), ok({ id: "file-1" }));
    await apiRequest("/tasks", { method: "POST", body: { title: "Plan" } });
    expect(requestLog[0].method).toBe("post");
    expect(requestLog[0].headers.get("Content-Type")).toBe("application/json");
    expect(requestLog[0].data).toBe(JSON.stringify({ title: "Plan" }));

    const formData = new FormData();
    formData.append("file", new Blob(["hello"], { type: "text/plain" }), "hello.txt");
    await apiRequest("/attachments", { method: "POST", body: formData });
    expect(requestLog[1].data).toBeInstanceOf(FormData);
    // The browser adapter clears this default for multipart FormData uploads.
    expect(requestLog[1].headers.get("Content-Type")).not.toBe("application/json");
  });
});

describe("login, logout and session restore", () => {
  it("keeps the access token in memory only", async () => {
    mockAdapter(ok(AUTH_PAYLOAD), ok({ id: "task-1" }));
    await loginRequest({ email: "ada@example.com", password: "secret" });

    expect(getAccessToken()).toBe("access-1");
    expect(window.localStorage.getItem("empts-ui")).toBeNull();
    expect(JSON.stringify(window.localStorage)).not.toContain("access-1");

    await apiRequest("/tasks/task-1");
    expect(requestLog[1].headers.get("Authorization")).toBe("Bearer access-1");
  });

  it("logout clears the in-memory token even when the server request fails", async () => {
    setAccessToken("token-1");
    adapterHandler = networkError;
    await logoutRequest();
    expect(getAccessToken()).toBeNull();
    expect(requestLog[0].baseURL).toBe("/api/v1");
    expect(requestLog[0].url).toBe("/auth/logout");
    expect(requestLog[0].method).toBe("post");
  });

  it("restoreSession returns null without emitting expiry when no cookie session exists", async () => {
    const onSessionExpired = vi.fn();
    configureSessionHandlers({ onSessionExpired });
    mockAdapter(errorResponse(401, "UNAUTHORIZED", "No refresh cookie"));
    const restored = await restoreSession();
    expect(restored).toBeNull();
    expect(getAccessToken()).toBeNull();
    expect(onSessionExpired).not.toHaveBeenCalled();
  });

  it("restoreSession stores the refreshed token and emits token refresh data", async () => {
    const onTokenRefreshed = vi.fn();
    configureSessionHandlers({ onTokenRefreshed });
    mockAdapter(ok(AUTH_PAYLOAD));
    const restored = await restoreSession();
    expect(restored?.accessToken).toBe("access-1");
    expect(getAccessToken()).toBe("access-1");
    expect(onTokenRefreshed).toHaveBeenCalledWith(
      expect.objectContaining({ accessToken: "access-1", permissions: ["tasks:view_assigned"] }),
    );
    const config = requestLog[0];
    expect(config.baseURL).toBe("/api/v1");
    expect(config.url).toBe("/auth/refresh");
    expect(config.method).toBe("post");
    expect(config.withCredentials).toBe(true);
  });
});

describe("downloadApiFile", () => {
  it("downloads a binary blob with its filename", async () => {
    adapterHandler = () => ({
      status: 200,
      data: new Blob(["hello"], { type: "application/pdf" }),
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": 'attachment; filename="report.pdf"',
      },
    });
    setAccessToken("token-1");

    const result = await downloadApiFile("/attachments/a/download");

    expect(result.blob).toBeInstanceOf(Blob);
    expect(await result.blob?.text()).toBe("hello");
    expect(result.fileName).toBe("report.pdf");
    expect(requestLog[0].url).toBe("/attachments/a/download");
    expect(requestLog[0].responseType).toBe("blob");
    expect(requestLog[0].headers.get("Authorization")).toBe("Bearer token-1");
  });

  it("resolves signed URL JSON envelopes", async () => {
    adapterHandler = () => ({
      status: 200,
      data: new Blob(
        [JSON.stringify({ success: true, data: { url: "https://files.example/report.pdf" } })],
        { type: "application/json" },
      ),
      headers: { "Content-Type": "application/json" },
    });

    await expect(downloadApiFile("/attachments/a/download")).resolves.toEqual({
      url: "https://files.example/report.pdf",
    });
  });

  it("refreshes and retries once when a download is unauthorized", async () => {
    setAccessToken("expired-token");
    let attempts = 0;
    adapterHandler = (config) => {
      if (config.url === "/auth/refresh") {
        return ok({ ...AUTH_PAYLOAD, accessToken: "fresh-token" });
      }
      attempts += 1;
      if (config.headers.get("Authorization") === "Bearer fresh-token") {
        return {
          status: 200,
          data: new Blob(["ok"], { type: "text/plain" }),
          headers: {
            "Content-Type": "text/plain",
            "Content-Disposition": 'attachment; filename="report.txt"',
          },
        };
      }
      return errorResponse(401, "UNAUTHORIZED", "Token expired");
    };

    const result = await downloadApiFile("/attachments/a/download");
    expect(await result.blob?.text()).toBe("ok");
    expect(attempts).toBe(2);
    expect(getAccessToken()).toBe("fresh-token");
  });
});

describe("401 refresh, single-flight and expiry", () => {
  it("refreshes once for concurrent 401s and retries both requests with the new token", async () => {
    setAccessToken("expired-token");
    const onTokenRefreshed = vi.fn();
    configureSessionHandlers({ onTokenRefreshed });

    let resolveRefresh!: (result: AdapterResult) => void;
    const refreshPromise = new Promise<AdapterResult>((resolve) => {
      resolveRefresh = resolve;
    });
    let refreshCalls = 0;

    adapterHandler = (config) => {
      if (config.url === "/auth/refresh") {
        refreshCalls += 1;
        return refreshPromise;
      }
      const authorization = config.headers.get("Authorization");
      if (authorization === "Bearer fresh-token") {
        return ok({ url: `/api/v1${config.url}` });
      }
      return errorResponse(401, "UNAUTHORIZED", "Token expired");
    };

    const first = apiRequest<{ url: string }>("/tasks/a");
    const second = apiRequest<{ url: string }>("/tasks/b");

    await vi.waitFor(() => expect(refreshCalls).toBe(1));
    resolveRefresh(ok({ ...AUTH_PAYLOAD, accessToken: "fresh-token" }));

    await expect(first).resolves.toEqual({ url: "/api/v1/tasks/a" });
    await expect(second).resolves.toEqual({ url: "/api/v1/tasks/b" });
    expect(refreshCalls).toBe(1);
    expect(onTokenRefreshed).toHaveBeenCalledTimes(1);
    expect(getAccessToken()).toBe("fresh-token");
  });

  it("expires the session when refresh is rejected", async () => {
    setAccessToken("expired-token");
    const onSessionExpired = vi.fn();
    configureSessionHandlers({ onSessionExpired });

    mockAdapter(
      errorResponse(401, "UNAUTHORIZED", "Expired"),
      errorResponse(401, "REFRESH_REVOKED", "Session revoked"),
    );

    await expect(apiRequest("/tasks")).rejects.toMatchObject({
      status: 401,
      code: "SESSION_EXPIRED",
    });
    expect(onSessionExpired).toHaveBeenCalledTimes(1);
    expect(getAccessToken()).toBeNull();
  });

  it("expires the session when the retried request is still unauthorized", async () => {
    setAccessToken("expired-token");
    const onSessionExpired = vi.fn();
    configureSessionHandlers({ onSessionExpired });

    mockAdapter(
      errorResponse(401, "UNAUTHORIZED", "Expired"),
      ok({ ...AUTH_PAYLOAD, accessToken: "fresh-token" }),
      errorResponse(401, "UNAUTHORIZED", "Still forbidden"),
    );

    await expect(apiRequest("/tasks")).rejects.toMatchObject({
      status: 401,
      code: "SESSION_EXPIRED",
    });
    expect(onSessionExpired).toHaveBeenCalledTimes(1);
    expect(getAccessToken()).toBeNull();
  });

  it("does not refresh on 401 when skipRefresh is set", async () => {
    const onSessionExpired = vi.fn();
    configureSessionHandlers({ onSessionExpired });
    mockAdapter(errorResponse(401, "UNAUTHORIZED", "No auth"));

    await expect(apiRequest("/auth/me", { skipRefresh: true })).rejects.toBeInstanceOf(ApiError);
    expect(requestLog).toHaveLength(1);
    expect(onSessionExpired).not.toHaveBeenCalled();
  });

  it("proactively refreshes ahead of token expiry and expires on failure", async () => {
    vi.useFakeTimers();
    const onSessionExpired = vi.fn();
    configureSessionHandlers({ onSessionExpired });
    mockAdapter(errorResponse(401, "UNAUTHORIZED", "Expired"));

    setAccessToken("short-lived", 100);
    await vi.advanceTimersByTimeAsync(70_000);
    await vi.waitFor(() => expect(onSessionExpired).toHaveBeenCalledTimes(1));
    expect(getAccessToken()).toBeNull();
    clearLocalSession();
  });
});
