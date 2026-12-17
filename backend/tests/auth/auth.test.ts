import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../../src/app/app.js";
import { db, pool } from "../../src/db/index.js";
import { sessions, users } from "../../src/db/schema/index.js";
import { hashPassword } from "../../src/modules/auth/auth.password.js";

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

async function login(email = "supervisor@example.com", password = TEST_PASSWORD) {
  const response = await request(app)
    .post("/api/v1/auth/login")
    .send({ email, password });

  expect(response.status).toBe(200);
  return response.body as {
    user: { id: string; email: string; role: string };
    accessToken: string;
    refreshToken: string;
    tokenType: string;
    expiresIn: number;
  };
}

beforeEach(async () => {
  await pool.query("TRUNCATE TABLE sessions, users RESTART IDENTITY CASCADE");
});

afterAll(async () => {
  await pool.end();
});

describe("POST /api/v1/auth/login", () => {
  it("logs in a user and creates a hashed refresh session", async () => {
    const user = await createTestUser();

    const response = await request(app)
      .post("/api/v1/auth/login")
      .send({
        email: "  SUPERVISOR@Example.com ",
        password: TEST_PASSWORD,
      });

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      user: {
        id: user.id,
        email: "supervisor@example.com",
        role: "supervisor",
      },
      tokenType: "Bearer",
      expiresIn: 900,
    });
    expect(response.body.accessToken).toEqual(expect.any(String));
    expect(response.body.refreshToken).toEqual(expect.any(String));
    expect(response.body.permissions).toEqual(
      expect.arrayContaining(["tasks:create", "tasks:assign"]),
    );
    expect(response.body.user).not.toHaveProperty("passwordHash");

    const storedSessions = await db.select().from(sessions);
    expect(storedSessions).toHaveLength(1);
    expect(storedSessions[0]?.userId).toBe(user.id);
    expect(storedSessions[0]?.refreshTokenHash).not.toBe(
      response.body.refreshToken,
    );
    expect(storedSessions[0]?.revokedAt).toBeNull();
  });

  it("rejects invalid credentials with a generic error", async () => {
    await createTestUser();

    const wrongPassword = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: "supervisor@example.com", password: "wrong-password" });

    expect(wrongPassword.status).toBe(401);
    expect(wrongPassword.body.error.code).toBe("INVALID_CREDENTIALS");

    const unknownEmail = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: "nobody@example.com", password: TEST_PASSWORD });

    expect(unknownEmail.status).toBe(401);
    expect(unknownEmail.body.error.code).toBe("INVALID_CREDENTIALS");
  });

  it("rejects inactive users", async () => {
    await createTestUser({ isActive: false });

    const response = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: "supervisor@example.com", password: TEST_PASSWORD });

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe("INVALID_CREDENTIALS");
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
    const tokens = await login();

    const response = await request(app)
      .get("/api/v1/auth/me")
      .set("Authorization", `Bearer ${tokens.accessToken}`);

    expect(response.status).toBe(200);
    expect(response.body.user).toMatchObject({
      id: user.id,
      email: "supervisor@example.com",
      firstName: "Test",
      lastName: "Supervisor",
      role: "supervisor",
    });
    expect(response.body.permissions).toEqual(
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
  it("rotates the refresh token and revokes the previous session", async () => {
    await createTestUser();
    const initial = await login();

    const refreshed = await request(app)
      .post("/api/v1/auth/refresh")
      .send({ refreshToken: initial.refreshToken });

    expect(refreshed.status).toBe(200);
    expect(refreshed.body.refreshToken).not.toBe(initial.refreshToken);
    expect(refreshed.body.accessToken).toEqual(expect.any(String));

    const oldAccess = await request(app)
      .get("/api/v1/auth/me")
      .set("Authorization", `Bearer ${initial.accessToken}`);
    expect(oldAccess.status).toBe(401);

    const newAccess = await request(app)
      .get("/api/v1/auth/me")
      .set("Authorization", `Bearer ${refreshed.body.accessToken}`);
    expect(newAccess.status).toBe(200);

    const reused = await request(app)
      .post("/api/v1/auth/refresh")
      .send({ refreshToken: initial.refreshToken });
    expect(reused.status).toBe(401);
    expect(reused.body.error.code).toBe("INVALID_REFRESH_TOKEN");

    const rows = await db.select().from(sessions);
    expect(rows).toHaveLength(2);
    expect(rows.filter((row) => row.revokedAt !== null)).toHaveLength(1);
  });

  it("rejects unknown refresh tokens", async () => {
    const response = await request(app)
      .post("/api/v1/auth/refresh")
      .send({ refreshToken: "unknown-refresh-token" });

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe("INVALID_REFRESH_TOKEN");
  });
});

describe("POST /api/v1/auth/logout", () => {
  it("revokes the current session and tokens", async () => {
    await createTestUser();
    const tokens = await login();

    const logout = await request(app)
      .post("/api/v1/auth/logout")
      .set("Authorization", `Bearer ${tokens.accessToken}`);

    expect(logout.status).toBe(204);

    const meAfterLogout = await request(app)
      .get("/api/v1/auth/me")
      .set("Authorization", `Bearer ${tokens.accessToken}`);
    expect(meAfterLogout.status).toBe(401);

    const refreshAfterLogout = await request(app)
      .post("/api/v1/auth/refresh")
      .send({ refreshToken: tokens.refreshToken });
    expect(refreshAfterLogout.status).toBe(401);
  });

  it("requires authentication", async () => {
    const response = await request(app).post("/api/v1/auth/logout");
    expect(response.status).toBe(401);
  });
});
