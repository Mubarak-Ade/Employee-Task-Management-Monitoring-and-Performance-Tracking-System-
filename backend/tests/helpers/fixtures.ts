import { randomUUID } from "node:crypto";
import type { Express } from "express";
import { eq } from "drizzle-orm";
import request from "supertest";
import { db, pool } from "../../src/db/index.js";
import { departments, users } from "../../src/db/schema/index.js";

export const TEST_PASSWORD = "StrongPass123!";

export async function truncateOrganizationTables(): Promise<void> {
  await pool.query(
    "TRUNCATE TABLE performance_evaluations, email_deliveries, notifications, attachments, report_reviews, daily_report_entries, daily_report_versions, daily_reports, task_reports, time_adjustments, time_entries, reassignment_requests, task_history, task_assignments, tasks, account_tokens, sessions, users, departments RESTART IDENTITY CASCADE",
  );
}

export async function createTestDepartment(
  name: string,
  code: string,
): Promise<typeof departments.$inferSelect> {
  const [department] = await db
    .insert(departments)
    .values({ name, code })
    .returning();

  if (!department) {
    throw new Error("Failed to create test department");
  }

  return department;
}

export interface CreateTestUserInput
  extends Omit<Partial<typeof users.$inferInsert>, "passwordHash"> {
  passwordHash: string;
}

export async function createTestUser(
  input: CreateTestUserInput,
): Promise<typeof users.$inferSelect> {
  const [user] = await db
    .insert(users)
    .values({
      firstName: "Test",
      lastName: "User",
      email: `user-${randomUUID()}@example.com`,
      role: "staff",
      ...input,
    })
    .returning();

  if (!user) {
    throw new Error("Failed to create test user");
  }

  return user;
}

export interface LoginResponse {
  accessToken: string;
  user: {
    id: string;
    email: string;
    role: string;
    departmentId: string | null;
  };
}

export async function loginAs(
  app: Express,
  email: string,
  password = TEST_PASSWORD,
): Promise<LoginResponse> {
  const response = await request(app)
    .post("/api/v1/auth/login")
    .send({ email, password });

  if (response.status !== 200 || response.body.success !== true) {
    throw new Error(
      `Login failed for ${email}: ${response.status} ${JSON.stringify(response.body)}`,
    );
  }

  return response.body.data as LoginResponse;
}

export function bearer(token: string): string {
  return `Bearer ${token}`;
}

export async function findUserByEmail(email: string) {
  const [user] = await db
    .select()
    .from(users)
    .where(eq(users.email, email))
    .limit(1);
  return user;
}
