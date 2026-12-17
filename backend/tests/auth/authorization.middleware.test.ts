import express from "express";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../../src/app/app.js";
import { errorHandler } from "../../src/app/middleware/error-handler.js";
import { db, pool } from "../../src/db/index.js";
import { sessions, users } from "../../src/db/schema/index.js";
import {
  requireAnyPermission,
  requireAuth,
  requirePermission,
  requireRole,
} from "../../src/modules/auth/auth.middleware.js";
import { PERMISSIONS } from "../../src/modules/auth/auth.permissions.js";
import { hashPassword } from "../../src/modules/auth/auth.password.js";

const authApp = createApp();
const protectedApp = express();
protectedApp.get(
  "/tasks/create",
  requireAuth,
  requirePermission(PERMISSIONS.TASKS_CREATE),
  (_req, res) => {
    res.json({ ok: true });
  },
);
protectedApp.get(
  "/any-permission",
  requireAuth,
  requireAnyPermission(
    PERMISSIONS.TASKS_CREATE,
    PERMISSIONS.EMPLOYEES_VIEW_SELF,
  ),
  (_req, res) => {
    res.json({ ok: true });
  },
);
protectedApp.get(
  "/supervisor-area",
  requireAuth,
  requireRole("supervisor"),
  (_req, res) => {
    res.json({ ok: true });
  },
);
protectedApp.use(errorHandler);

const TEST_PASSWORD = "StrongPass123!";
const tokens: Partial<Record<"super_admin" | "supervisor" | "staff", string>> = {};

async function loginAs(email: string): Promise<string> {
  const response = await request(authApp)
    .post("/api/v1/auth/login")
    .send({ email, password: TEST_PASSWORD });

  expect(response.status).toBe(200);
  return response.body.data.accessToken as string;
}

beforeAll(async () => {
  await pool.query("TRUNCATE TABLE sessions, users RESTART IDENTITY CASCADE");
  const passwordHash = await hashPassword(TEST_PASSWORD);

  await db.insert(users).values([
    {
      firstName: "Super",
      lastName: "Admin",
      email: "superadmin@example.com",
      passwordHash,
      role: "super_admin",
    },
    {
      firstName: "Dept",
      lastName: "Supervisor",
      email: "supervisor@example.com",
      passwordHash,
      role: "supervisor",
    },
    {
      firstName: "Staff",
      lastName: "Member",
      email: "staff@example.com",
      passwordHash,
      role: "staff",
    },
  ]);

  tokens.super_admin = await loginAs("superadmin@example.com");
  tokens.supervisor = await loginAs("supervisor@example.com");
  tokens.staff = await loginAs("staff@example.com");
});

afterAll(async () => {
  await pool.query("TRUNCATE TABLE sessions, users RESTART IDENTITY CASCADE");
  await pool.end();
});

describe("requirePermission", () => {
  it("rejects unauthenticated requests with 401", async () => {
    const response = await request(protectedApp).get("/tasks/create");
    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe("UNAUTHORIZED");
  });

  it("allows a supervisor with tasks:create", async () => {
    const response = await request(protectedApp)
      .get("/tasks/create")
      .set("Authorization", `Bearer ${tokens.supervisor}`);
    expect(response.status).toBe(200);
  });

  it("forbids staff from creating tasks", async () => {
    const response = await request(protectedApp)
      .get("/tasks/create")
      .set("Authorization", `Bearer ${tokens.staff}`);
    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe("FORBIDDEN");
  });

  it("forbids super_admin from routine task creation", async () => {
    const response = await request(protectedApp)
      .get("/tasks/create")
      .set("Authorization", `Bearer ${tokens.super_admin}`);
    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe("FORBIDDEN");
  });
});

describe("requireRole", () => {
  it("allows only the named role", async () => {
    const allowed = await request(protectedApp)
      .get("/supervisor-area")
      .set("Authorization", `Bearer ${tokens.supervisor}`);
    expect(allowed.status).toBe(200);

    const staffDenied = await request(protectedApp)
      .get("/supervisor-area")
      .set("Authorization", `Bearer ${tokens.staff}`);
    expect(staffDenied.status).toBe(403);

    const superAdminDenied = await request(protectedApp)
      .get("/supervisor-area")
      .set("Authorization", `Bearer ${tokens.super_admin}`);
    expect(superAdminDenied.status).toBe(403);
  });
});

describe("requireAnyPermission", () => {
  it("allows any matching permission and denies roles with none", async () => {
    const supervisor = await request(protectedApp)
      .get("/any-permission")
      .set("Authorization", `Bearer ${tokens.supervisor}`);
    expect(supervisor.status).toBe(200);

    const staff = await request(protectedApp)
      .get("/any-permission")
      .set("Authorization", `Bearer ${tokens.staff}`);
    expect(staff.status).toBe(200);

    const superAdmin = await request(protectedApp)
      .get("/any-permission")
      .set("Authorization", `Bearer ${tokens.super_admin}`);
    expect(superAdmin.status).toBe(403);
    expect(superAdmin.body.error.code).toBe("FORBIDDEN");
  });
});
