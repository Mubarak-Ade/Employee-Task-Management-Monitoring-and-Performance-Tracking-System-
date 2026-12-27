import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../../src/app/app.js";
import { db, pool } from "../../src/db/index.js";
import { sessions, users } from "../../src/db/schema/index.js";
import { getRefreshCookieOptions } from "../../src/modules/auth/auth.cookie.js";
import { hashPassword } from "../../src/modules/auth/auth.password.js";
import { hashRefreshToken } from "../../src/modules/auth/auth.tokens.js";

const app = createApp();
const TEST_PASSWORD = "StrongPass123!";

async function createTestUser(
  overrides: Partial<typeof users.$inferInsert> = {},
) {
  const [user] = await db
    .insert(users)
    .values({
      firstName: "Test",
      lastName: "Supervisor",
      email: "supervisor@example.com",
      passwordHash: await hashPassword(TEST_PASSWORD),
      role: "supervisor",
      isActive: true,
      ...overrides,
    })
    .returning();

  if (!user) {
    throw new Error("Failed to create test user");
  }

  return user;
}

interface LoginResponseData {
  user: { id: string; email: string; role: string };
  accessToken: string;
  tokenType: string;
  expiresIn: number;
}

function getSetCookies(response: request.Response): string[] {
  const header = response.headers["set-cookie"];
  if (!header) {
    return [];
  }
  return Array.isArray(header) ? header : [header];
}

function getRefreshSetCookie(response: request.Response): string {
  const cookie = getSetCookies(response).find((value) =>
    value.startsWith("refresh_token="),
  );
  expect(cookie, "expected a refresh_token Set-Cookie header").toBeDefined();
  return cookie!;
}

function getCookieValue(setCookie: string): string {
  const pair = setCookie.split(";", 1)[0] ?? "";
  return decodeURIComponent(pair.slice("refresh_token=".length));
}

function expectRefreshCookieFlags(setCookie: string): void {
  expect(setCookie).toContain("HttpOnly");
  expect(setCookie).toMatch(/SameSite=Lax/i);
  expect(setCookie).toContain("Path=/api/v1/auth");
  expect(setCookie).toContain("Max-Age=3600");
  expect(setCookie).not.toContain("Secure");
}

function expectClearedRefreshCookie(response: request.Response): void {
  const setCookie = getRefreshSetCookie(response);
  expect(setCookie).toContain("refresh_token=;");
  expect(setCookie).toContain("Path=/api/v1/auth");
  expect(setCookie).toContain("HttpOnly");
  expect(setCookie).toMatch(/Expires=Thu, 01 Jan 1970 00:00:00 GMT/i);
}

async function login(email = "supervisor@example.com", password = TEST_PASSWORD) {
  const response = await request(app)
    .post("/api/v1/auth/login")
    .send({ email, password });

  expect(response.status).toBe(200);
  return {
    response,
    data: response.body.data as LoginResponseData,
    refreshToken: getCookieValue(getRefreshSetCookie(response)),
  };
}

beforeEach(async () => {
  await pool.query("TRUNCATE TABLE sessions, users RESTART IDENTITY CASCADE");
});

afterAll(async () => {
  await pool.end();
});

describe("refresh cookie options", () => {
  it("uses SameSite=Lax and non-Secure cookies outside production by default", () => {
    expect(
      getRefreshCookieOptions({ nodeEnv: "development", sameSite: "lax" }),
    ).toEqual({
      httpOnly: true,
      secure: false,
      sameSite: "lax",
      path: "/api/v1/auth",
    });
  });

  it("supports cross-site cookies with SameSite=None and Secure in production", () => {
    expect(
      getRefreshCookieOptions({ nodeEnv: "production", sameSite: "none" }),
    ).toEqual({
      httpOnly: true,
      secure: true,
      sameSite: "none",
      path: "/api/v1/auth",
    });
    expect(
      getRefreshCookieOptions({ nodeEnv: "production", sameSite: "lax" }),
    ).toMatchObject({ secure: true, sameSite: "lax" });
  });

  it("always marks SameSite=None cookies as Secure", () => {
    expect(
      getRefreshCookieOptions({ nodeEnv: "development", sameSite: "none" }),
    ).toMatchObject({ secure: true, sameSite: "none" });
  });
});

describe("POST /api/v1/auth/login", () => {
  it("logs in a user and sets the refresh token only in an HttpOnly cookie", async () => {
    const user = await createTestUser();

    const response = await request(app)
      .post("/api/v1/auth/login")
      .send({
        email: "  SUPERVISOR@Example.com ",
        password: TEST_PASSWORD,
      });

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      success: true,
      data: {
        user: {
          id: user.id,
          email: "supervisor@example.com",
          role: "supervisor",
        },
        tokenType: "Bearer",
        expiresIn: 900,
      },
    });
    expect(response.body.data.accessToken).toEqual(expect.any(String));
    expect(response.body.data).not.toHaveProperty("refreshToken");
    expect(response.body.data.permissions).toEqual(
      expect.arrayContaining(["tasks:create", "tasks:assign"]),
    );
    expect(response.body.data.user).not.toHaveProperty("passwordHash");

    const setCookie = getRefreshSetCookie(response);
    expectRefreshCookieFlags(setCookie);
    const refreshToken = getCookieValue(setCookie);
    expect(refreshToken.length).toBeGreaterThan(0);
    expect(JSON.stringify(response.body)).not.toContain(refreshToken);

    const storedSessions = await db.select().from(sessions);
    expect(storedSessions).toHaveLength(1);
    expect(storedSessions[0]?.userId).toBe(user.id);
    expect(storedSessions[0]?.refreshTokenHash).toBe(
      hashRefreshToken(refreshToken),
    );
    expect(storedSessions[0]?.refreshTokenHash).not.toBe(refreshToken);
    expect(storedSessions[0]?.revokedAt).toBeNull();
  });

  it("rejects invalid credentials with a generic error and no cookie", async () => {
    await createTestUser();

    const wrongPassword = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: "supervisor@example.com", password: "wrong-password" });

    expect(wrongPassword.status).toBe(401);
    expect(wrongPassword.body.error.code).toBe("INVALID_CREDENTIALS");
    expect(wrongPassword.headers["set-cookie"]).toBeUndefined();

    const unknownEmail = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: "nobody@example.com", password: TEST_PASSWORD });

    expect(unknownEmail.status).toBe(401);
    expect(unknownEmail.body.error.code).toBe("INVALID_CREDENTIALS");
    expect(unknownEmail.headers["set-cookie"]).toBeUndefined();
  });

  it("rejects inactive users", async () => {
    await createTestUser({ isActive: false });

    const response = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: "supervisor@example.com", password: TEST_PASSWORD });

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe("INVALID_CREDENTIALS");
    expect(response.headers["set-cookie"]).toBeUndefined();
  });

  it("validates the request body", async () => {
    const response = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: "not-an-email", password: "" });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("VALIDATION_ERROR");
  });
});

describe("GET /api/v1/auth/me", () => {
  it("returns the authenticated user", async () => {
    const user = await createTestUser();
    const { data } = await login();

    const response = await request(app)
      .get("/api/v1/auth/me")
      .set("Authorization", `Bearer ${data.accessToken}`);

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.data.user).toMatchObject({
      id: user.id,
      email: "supervisor@example.com",
      firstName: "Test",
      lastName: "Supervisor",
      role: "supervisor",
    });
    expect(response.body.data.permissions).toEqual(
      expect.arrayContaining(["tasks:create", "performance:view_team"]),
    );
  });

  it("rejects missing or invalid tokens", async () => {
    const missing = await request(app).get("/api/v1/auth/me");
    expect(missing.status).toBe(401);
    expect(missing.body.error.code).toBe("UNAUTHORIZED");

    const invalid = await request(app)
      .get("/api/v1/auth/me")
      .set("Authorization", "Bearer not-a-valid-token");
    expect(invalid.status).toBe(401);
    expect(invalid.body.error.code).toBe("UNAUTHORIZED");
  });
});

describe("POST /api/v1/auth/refresh", () => {
  it("rotates the refresh cookie and session", async () => {
    await createTestUser();
    const agent = request.agent(app);

    const loginResponse = await agent
      .post("/api/v1/auth/login")
      .send({ email: "supervisor@example.com", password: TEST_PASSWORD });
    expect(loginResponse.status).toBe(200);
    const initialCookie = getRefreshSetCookie(loginResponse);
    const initialRefreshToken = getCookieValue(initialCookie);
    const initialAccessToken = loginResponse.body.data.accessToken as string;

    const refreshed = await agent.post("/api/v1/auth/refresh");

    expect(refreshed.status).toBe(200);
    expect(refreshed.body.success).toBe(true);
    expect(refreshed.body.data.accessToken).toEqual(expect.any(String));
    expect(refreshed.body.data).not.toHaveProperty("refreshToken");

    const rotatedCookie = getRefreshSetCookie(refreshed);
    expectRefreshCookieFlags(rotatedCookie);
    const rotatedRefreshToken = getCookieValue(rotatedCookie);
    expect(rotatedRefreshToken).not.toBe(initialRefreshToken);
    expect(JSON.stringify(refreshed.body)).not.toContain(rotatedRefreshToken);

    const oldAccess = await request(app)
      .get("/api/v1/auth/me")
      .set("Authorization", `Bearer ${initialAccessToken}`);
    expect(oldAccess.status).toBe(401);

    const newAccess = await request(app)
      .get("/api/v1/auth/me")
      .set("Authorization", `Bearer ${refreshed.body.data.accessToken}`);
    expect(newAccess.status).toBe(200);

    const reuseOldCookie = await request(app)
      .post("/api/v1/auth/refresh")
      .set("Cookie", `refresh_token=${initialRefreshToken}`);
    expect(reuseOldCookie.status).toBe(401);
    expect(reuseOldCookie.body.error.code).toBe("INVALID_REFRESH_TOKEN");
    expectClearedRefreshCookie(reuseOldCookie);

    const rows = await db.select().from(sessions);
    expect(rows).toHaveLength(2);
    expect(rows.filter((row) => row.revokedAt !== null)).toHaveLength(1);
    const active = rows.find((row) => row.revokedAt === null);
    expect(active?.refreshTokenHash).toBe(hashRefreshToken(rotatedRefreshToken));
  });

  it("keeps rotating after the agent stores the new cookie", async () => {
    await createTestUser();
    const agent = request.agent(app);

    const loginResponse = await agent
      .post("/api/v1/auth/login")
      .send({ email: "supervisor@example.com", password: TEST_PASSWORD });
    expect(loginResponse.status).toBe(200);
    const firstToken = getCookieValue(getRefreshSetCookie(loginResponse));

    const firstRefresh = await agent.post("/api/v1/auth/refresh");
    expect(firstRefresh.status).toBe(200);
    const secondToken = getCookieValue(getRefreshSetCookie(firstRefresh));
    expect(secondToken).not.toBe(firstToken);

    const secondRefresh = await agent.post("/api/v1/auth/refresh");
    expect(secondRefresh.status).toBe(200);
    const thirdToken = getCookieValue(getRefreshSetCookie(secondRefresh));
    expect(thirdToken).not.toBe(secondToken);

    const rows = await db.select().from(sessions);
    expect(rows).toHaveLength(3);
    expect(rows.filter((row) => row.revokedAt === null)).toHaveLength(1);
  });

  it("rejects a missing refresh cookie and clears it", async () => {
    const response = await request(app).post("/api/v1/auth/refresh");

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe("INVALID_REFRESH_TOKEN");
    expectClearedRefreshCookie(response);
  });

  it("rejects a refresh token supplied in the body without a cookie", async () => {
    await createTestUser();
    const { refreshToken } = await login();

    const response = await request(app)
      .post("/api/v1/auth/refresh")
      .send({ refreshToken });

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe("INVALID_REFRESH_TOKEN");
    expectClearedRefreshCookie(response);
    const rows = await db.select().from(sessions);
    expect(rows.filter((row) => row.revokedAt === null)).toHaveLength(1);
  });

  it("rejects an unknown refresh cookie and clears it", async () => {
    const response = await request(app)
      .post("/api/v1/auth/refresh")
      .set("Cookie", "refresh_token=unknown-refresh-token");

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe("INVALID_REFRESH_TOKEN");
    expectClearedRefreshCookie(response);
  });
});

describe("POST /api/v1/auth/logout", () => {
  it("revokes the session, clears the cookie, and invalidates both tokens", async () => {
    await createTestUser();
    const { data, refreshToken } = await login();

    const logout = await request(app)
      .post("/api/v1/auth/logout")
      .set("Authorization", `Bearer ${data.accessToken}`);

    expect(logout.status).toBe(204);
    expect(logout.text).toBe("");
    expectClearedRefreshCookie(logout);

    const meAfterLogout = await request(app)
      .get("/api/v1/auth/me")
      .set("Authorization", `Bearer ${data.accessToken}`);
    expect(meAfterLogout.status).toBe(401);

    const refreshAfterLogout = await request(app)
      .post("/api/v1/auth/refresh")
      .set("Cookie", `refresh_token=${refreshToken}`);
    expect(refreshAfterLogout.status).toBe(401);
    expect(refreshAfterLogout.body.error.code).toBe("INVALID_REFRESH_TOKEN");
    expectClearedRefreshCookie(refreshAfterLogout);

    const rows = await db.select().from(sessions);
    expect(rows).toHaveLength(1);
    expect(rows[0]?.revokedAt).not.toBeNull();
  });

  it("requires authentication", async () => {
    const response = await request(app).post("/api/v1/auth/logout");
    expect(response.status).toBe(401);
  });
});
