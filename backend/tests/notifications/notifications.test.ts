import request from "supertest";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../../src/app/app.js";
import { db, pool } from "../../src/db/index.js";
import {
  departments,
  emailDeliveries,
  notifications,
  taskAssignments,
  tasks,
  users,
} from "../../src/db/schema/index.js";
import { hashPassword } from "../../src/modules/auth/auth.password.js";
import { PERMISSIONS, roleHasPermission } from "../../src/modules/auth/auth.permissions.js";
import { processDeadlineReminders } from "../../src/modules/notifications/deadline-reminders.service.js";
import { processEmailDeliveries } from "../../src/modules/notifications/email-delivery.service.js";
import type {
  EmailMessage,
  EmailProvider,
} from "../../src/modules/notifications/email-provider.js";
import { createNotificationsForUsers } from "../../src/modules/notifications/notification-writer.js";
import {
  bearer,
  createTestDepartment,
  createTestUser,
  loginAs,
  TEST_PASSWORD,
  truncateOrganizationTables,
} from "../helpers/fixtures.js";

const app = createApp();
const DAY_MS = 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;

let deptA: typeof departments.$inferSelect;
let deptB: typeof departments.$inferSelect;
let superAdmin: typeof users.$inferSelect;
let supervisorA: typeof users.$inferSelect;
let supervisorB: typeof users.$inferSelect;
let staffA1: typeof users.$inferSelect;
let staffA2: typeof users.$inferSelect;
let staffB1: typeof users.$inferSelect;

let tokens: {
  superAdmin: string;
  supervisorA: string;
  supervisorB: string;
  staffA1: string;
  staffA2: string;
  staffB1: string;
};

function futureDeadline(days = 7): string {
  return new Date(Date.now() + days * DAY_MS).toISOString();
}

function todayUtc(): string {
  return new Date().toISOString().slice(0, 10);
}

function taskPayload(overrides: Record<string, unknown> = {}) {
  return {
    title: "Prepare shipment documents",
    description: "Collect and verify shipping documents",
    priority: "high",
    responsibilityMode: "individual",
    deadline: futureDeadline(),
    assignments: [{ employeeId: staffA1.id }],
    ...overrides,
  };
}

async function createTaskData(
  token: string,
  overrides: Record<string, unknown> = {},
) {
  const response = await request(app)
    .post("/api/v1/tasks")
    .set("Authorization", bearer(token))
    .send(taskPayload(overrides));
  expect(response.status).toBe(201);
  return response.body.data as {
    id: string;
    assignments: Array<{
      id: string;
      employeeId: string;
      status: string;
    }>;
  };
}

async function notificationsFor(userId: string) {
  return db
    .select()
    .from(notifications)
    .where(eq(notifications.userId, userId));
}

async function notificationsOfType(userId: string, type: string) {
  const rows = await notificationsFor(userId);
  return rows.filter((row) => row.type === type);
}

async function listNotifications(
  token: string,
  query: Record<string, unknown> = {},
) {
  return request(app)
    .get("/api/v1/notifications")
    .query(query)
    .set("Authorization", bearer(token));
}

beforeAll(async () => {
  await truncateOrganizationTables();

  deptA = await createTestDepartment("Notifications Department A", "NDA");
  deptB = await createTestDepartment("Notifications Department B", "NDB");
  const passwordHash = await hashPassword(TEST_PASSWORD);

  superAdmin = await createTestUser({
    passwordHash,
    firstName: "Super",
    lastName: "Admin",
    email: "notifications-superadmin@example.com",
    role: "super_admin",
    departmentId: null,
  });
  supervisorA = await createTestUser({
    passwordHash,
    firstName: "Supervisor",
    lastName: "Alpha",
    email: "notifications-supervisor-a@example.com",
    role: "supervisor",
    departmentId: deptA.id,
  });
  supervisorB = await createTestUser({
    passwordHash,
    firstName: "Supervisor",
    lastName: "Bravo",
    email: "notifications-supervisor-b@example.com",
    role: "supervisor",
    departmentId: deptB.id,
  });
  staffA1 = await createTestUser({
    passwordHash,
    firstName: "Staff",
    lastName: "Alpha One",
    email: "notifications-staff-a1@example.com",
    role: "staff",
    departmentId: deptA.id,
  });
  staffA2 = await createTestUser({
    passwordHash,
    firstName: "Staff",
    lastName: "Alpha Two",
    email: "notifications-staff-a2@example.com",
    role: "staff",
    departmentId: deptA.id,
  });
  staffB1 = await createTestUser({
    passwordHash,
    firstName: "Staff",
    lastName: "Bravo One",
    email: "notifications-staff-b1@example.com",
    role: "staff",
    departmentId: deptB.id,
  });

  await db
    .update(departments)
    .set({ managerId: supervisorA.id })
    .where(eq(departments.id, deptA.id));

  tokens = {
    superAdmin: (await loginAs(app, superAdmin.email)).accessToken,
    supervisorA: (await loginAs(app, supervisorA.email)).accessToken,
    supervisorB: (await loginAs(app, supervisorB.email)).accessToken,
    staffA1: (await loginAs(app, staffA1.email)).accessToken,
    staffA2: (await loginAs(app, staffA2.email)).accessToken,
    staffB1: (await loginAs(app, staffB1.email)).accessToken,
  };
});

beforeEach(async () => {
  await pool.query(
    "TRUNCATE TABLE email_deliveries, notifications, attachments, report_reviews, daily_report_entries, daily_report_versions, daily_reports, task_reports, time_adjustments, time_entries, reassignment_requests, task_history, task_assignments, tasks RESTART IDENTITY CASCADE",
  );
});

afterAll(async () => {
  await truncateOrganizationTables();
  await pool.end();
});

describe("notification API", () => {
  it("lists only the current user's notifications with filters, pagination and unread count", async () => {
    expect(
      roleHasPermission("super_admin", PERMISSIONS.NOTIFICATIONS_MANAGE_OWN),
    ).toBe(true);
    expect(
      roleHasPermission("supervisor", PERMISSIONS.NOTIFICATIONS_MANAGE_OWN),
    ).toBe(true);
    expect(
      roleHasPermission("staff", PERMISSIONS.NOTIFICATIONS_MANAGE_OWN),
    ).toBe(true);

    const base = Date.now();
    const [oldest, middle, newest, otherUser] = await db
      .insert(notifications)
      .values([
        {
          userId: staffA1.id,
          type: "task_assigned",
          title: "Old assignment",
          message: "Old assignment message",
          resourceType: "assignment",
          resourceId: "00000000-0000-4000-8000-000000000001",
          createdAt: new Date(base - 3_000),
        },
        {
          userId: staffA1.id,
          type: "task_report_reviewed",
          title: "Reviewed",
          message: "Reviewed message",
          readAt: new Date(base - 2_000),
          createdAt: new Date(base - 2_000),
        },
        {
          userId: staffA1.id,
          type: "task_assigned",
          title: "New assignment",
          message: "New assignment message",
          resourceType: "assignment",
          resourceId: "00000000-0000-4000-8000-000000000002",
          createdAt: new Date(base - 1_000),
        },
        {
          userId: staffA2.id,
          type: "task_assigned",
          title: "Other user",
          message: "Other user message",
          createdAt: new Date(base),
        },
      ])
      .returning();

    const unauthenticated = await request(app).get("/api/v1/notifications");
    expect(unauthenticated.status).toBe(401);

    const all = await listNotifications(tokens.staffA1);
    expect(all.status).toBe(200);
    expect(all.body.success).toBe(true);
    expect(all.body.data.notifications).toHaveLength(3);
    expect(all.body.data.notifications.map((item: { id: string }) => item.id)).toEqual([
      newest!.id,
      middle!.id,
      oldest!.id,
    ]);
    expect(all.body.data.notifications[0]).toMatchObject({
      type: "task_assigned",
      title: "New assignment",
      message: "New assignment message",
      resourceType: "assignment",
      resourceId: "00000000-0000-4000-8000-000000000002",
      readAt: null,
    });
    expect(all.body.data.notifications[0]).not.toHaveProperty("userId");
    expect(all.body.data.notifications[0]).not.toHaveProperty("dedupeKey");
    expect(all.body.data.unreadCount).toBe(2);
    expect(all.body.meta.pagination).toEqual({
      page: 1,
      limit: 20,
      total: 3,
      totalPages: 1,
    });

    const unread = await listNotifications(tokens.staffA1, {
      status: "unread",
    });
    expect(unread.status).toBe(200);
    expect(unread.body.data.notifications).toHaveLength(2);
    expect(unread.body.data.unreadCount).toBe(2);

    const read = await listNotifications(tokens.staffA1, { status: "read" });
    expect(read.status).toBe(200);
    expect(read.body.data.notifications).toHaveLength(1);
    expect(read.body.data.notifications[0].id).toBe(middle!.id);

    const byType = await listNotifications(tokens.staffA1, {
      type: "task_assigned",
    });
    expect(byType.status).toBe(200);
    expect(byType.body.data.notifications).toHaveLength(2);
    expect(byType.body.meta.pagination.total).toBe(2);

    const pageTwo = await listNotifications(tokens.staffA1, {
      page: 2,
      limit: 1,
    });
    expect(pageTwo.status).toBe(200);
    expect(pageTwo.body.data.notifications).toHaveLength(1);
    expect(pageTwo.body.data.notifications[0].id).toBe(middle!.id);
    expect(pageTwo.body.meta.pagination).toEqual({
      page: 2,
      limit: 1,
      total: 3,
      totalPages: 3,
    });

    const validOther = await listNotifications(tokens.staffA2);
    expect(validOther.body.data.notifications.map((item: { id: string }) => item.id)).toEqual([
      otherUser!.id,
    ]);

    const invalidLimit = await listNotifications(tokens.staffA1, { limit: 101 });
    expect(invalidLimit.status).toBe(400);
    expect(invalidLimit.body.error.code).toBe("VALIDATION_ERROR");

    const invalidStatus = await listNotifications(tokens.staffA1, {
      status: "archived",
    });
    expect(invalidStatus.status).toBe(400);
    expect(invalidStatus.body.error.code).toBe("VALIDATION_ERROR");
  });

  it("marks owned notifications read idempotently and hides foreign notifications", async () => {
    const [owned, foreign] = await db
      .insert(notifications)
      .values([
        {
          userId: staffA1.id,
          type: "task_assigned",
          title: "Owned",
          message: "Owned message",
        },
        {
          userId: staffA2.id,
          type: "task_assigned",
          title: "Foreign",
          message: "Foreign message",
        },
      ])
      .returning();

    const first = await request(app)
      .patch(`/api/v1/notifications/${owned!.id}/read`)
      .set("Authorization", bearer(tokens.staffA1));
    expect(first.status).toBe(200);
    expect(first.body.data.readAt).toEqual(expect.any(String));

    const readAt = first.body.data.readAt as string;
    const second = await request(app)
      .patch(`/api/v1/notifications/${owned!.id}/read`)
      .set("Authorization", bearer(tokens.staffA1));
    expect(second.status).toBe(200);
    expect(second.body.data.readAt).toBe(readAt);

    const foreignAttempt = await request(app)
      .patch(`/api/v1/notifications/${foreign!.id}/read`)
      .set("Authorization", bearer(tokens.staffA1));
    expect(foreignAttempt.status).toBe(404);
    expect(foreignAttempt.body.error.code).toBe("NOTIFICATION_NOT_FOUND");

    const [foreignAfter] = await db
      .select()
      .from(notifications)
      .where(eq(notifications.id, foreign!.id));
    expect(foreignAfter?.readAt).toBeNull();

    const missing = await request(app)
      .patch("/api/v1/notifications/00000000-0000-4000-8000-000000000099/read")
      .set("Authorization", bearer(tokens.staffA1));
    expect(missing.status).toBe(404);
    expect(missing.body.error.code).toBe("NOTIFICATION_NOT_FOUND");

    const invalid = await request(app)
      .patch("/api/v1/notifications/not-a-uuid/read")
      .set("Authorization", bearer(tokens.staffA1));
    expect(invalid.status).toBe(400);
    expect(invalid.body.error.code).toBe("VALIDATION_ERROR");
  });
});

describe("notification event integration", () => {
  it("notifies assignees on assignment, deadline change and task cancellation with queued emails", async () => {
    const task = await createTaskData(tokens.supervisorA);
    const assignmentId = task.assignments[0]!.id;

    const assigned = await notificationsOfType(staffA1.id, "task_assigned");
    expect(assigned).toHaveLength(1);
    expect(assigned[0]).toMatchObject({
      resourceType: "assignment",
      resourceId: assignmentId,
      title: "New task assigned",
    });
    expect(assigned[0]!.message).toContain("Prepare shipment documents");

    let deliveries = await db.select().from(emailDeliveries);
    expect(deliveries).toHaveLength(1);
    expect(deliveries[0]).toMatchObject({
      notificationId: assigned[0]!.id,
      recipient: staffA1.email,
      status: "pending",
      attempts: 0,
      sentAt: null,
    });

    const newDeadline = futureDeadline(10);
    const updated = await request(app)
      .patch(`/api/v1/tasks/${task.id}`)
      .set("Authorization", bearer(tokens.supervisorA))
      .send({ deadline: newDeadline, reason: "Extended deadline" });
    expect(updated.status).toBe(200);

    const deadlineNotifications = await notificationsOfType(
      staffA1.id,
      "task_deadline_changed",
    );
    expect(deadlineNotifications).toHaveLength(1);
    expect(deadlineNotifications[0]!.resourceId).toBe(assignmentId);
    expect(deadlineNotifications[0]!.message).toContain(newDeadline);

    const cancelled = await request(app)
      .post(`/api/v1/tasks/${task.id}/cancel`)
      .set("Authorization", bearer(tokens.supervisorA))
      .send({ reason: "Scope removed" });
    expect(cancelled.status).toBe(200);

    const cancelledNotifications = await notificationsOfType(
      staffA1.id,
      "task_cancelled",
    );
    expect(cancelledNotifications).toHaveLength(1);
    expect(cancelledNotifications[0]!.message).toContain("Scope removed");

    deliveries = await db.select().from(emailDeliveries);
    expect(deliveries).toHaveLength(3);
    expect(
      deliveries.every(
        (delivery) =>
          delivery.recipient === staffA1.email &&
          delivery.status === "pending" &&
          delivery.attempts === 0,
      ),
    ).toBe(true);
  });

  it("notifies added, reassigned and cancelled assignees", async () => {
    const task = await createTaskData(tokens.supervisorA);
    const originalAssignmentId = task.assignments[0]!.id;

    const added = await request(app)
      .post(`/api/v1/tasks/${task.id}/assignments`)
      .set("Authorization", bearer(tokens.supervisorA))
      .send({ assignments: [{ employeeId: staffA2.id }] });
    expect(added.status).toBe(201);
    const addedAssignmentId = added.body.data[0].id as string;

    expect(await notificationsOfType(staffA2.id, "task_assigned")).toHaveLength(1);

    const reassigned = await request(app)
      .post(`/api/v1/assignments/${originalAssignmentId}/reassign`)
      .set("Authorization", bearer(tokens.supervisorA))
      .send({ employeeId: staffB1.id, reason: "Reassign workload" });
    expect(reassigned.status).toBe(201);

    const newAssigneeNotifications = await notificationsOfType(
      staffB1.id,
      "task_assigned",
    );
    expect(newAssigneeNotifications).toHaveLength(1);
    expect(newAssigneeNotifications[0]).toMatchObject({
      title: "Task reassigned to you",
      resourceType: "assignment",
      resourceId: reassigned.body.data.id,
    });
    expect(newAssigneeNotifications[0]!.message).toContain(
      "following a reassignment",
    );

    const oldAssigneeNotifications = await notificationsOfType(
      staffA1.id,
      "assignment_reassigned",
    );
    expect(oldAssigneeNotifications).toHaveLength(1);
    expect(oldAssigneeNotifications[0]!.resourceId).toBe(originalAssignmentId);

    const cancelled = await request(app)
      .post(`/api/v1/assignments/${addedAssignmentId}/cancel`)
      .set("Authorization", bearer(tokens.supervisorA))
      .send({ reason: "No longer needed" });
    expect(cancelled.status).toBe(200);

    const cancelledNotifications = await notificationsOfType(
      staffA2.id,
      "assignment_cancelled",
    );
    expect(cancelledNotifications).toHaveLength(1);
    expect(cancelledNotifications[0]!.resourceId).toBe(addedAssignmentId);
    expect(cancelledNotifications[0]!.message).toContain("No longer needed");
  });

  it("notifies task report reviewers and report submitters of decisions", async () => {
    const task = await createTaskData(tokens.supervisorA);
    const assignmentId = task.assignments[0]!.id;

    const started = await request(app)
      .post(`/api/v1/assignments/${assignmentId}/start`)
      .set("Authorization", bearer(tokens.staffA1));
    expect(started.status).toBe(200);

    const submitted = await request(app)
      .post(`/api/v1/assignments/${assignmentId}/reports`)
      .set("Authorization", bearer(tokens.staffA1))
      .send({ workPerformed: "Prepared all shipment documents" });
    expect(submitted.status).toBe(201);
    const reportId = submitted.body.data.id as string;

    const reviewerNotifications = await notificationsOfType(
      supervisorA.id,
      "task_report_submitted",
    );
    expect(reviewerNotifications).toHaveLength(1);
    expect(reviewerNotifications[0]).toMatchObject({
      resourceType: "task_report",
      resourceId: reportId,
    });

    expect(
      await notificationsOfType(staffA1.id, "task_report_submitted"),
    ).toHaveLength(0);

    const reviewed = await request(app)
      .post(`/api/v1/task-reports/${reportId}/reviews`)
      .set("Authorization", bearer(tokens.supervisorA))
      .send({
        decision: "changes_requested",
        feedback: "Add container numbers",
      });
    expect(reviewed.status).toBe(201);

    const submitterNotifications = await notificationsOfType(
      staffA1.id,
      "task_report_reviewed",
    );
    expect(submitterNotifications).toHaveLength(1);
    expect(submitterNotifications[0]).toMatchObject({
      title: "Task report changes requested",
      resourceType: "task_report",
      resourceId: reportId,
    });
    expect(submitterNotifications[0]!.message).toContain(
      "Add container numbers",
    );
  });

  it("routes daily report notifications to the department manager or super_admin fallback", async () => {
    const reportDate = todayUtc();

    const reportA = await request(app)
      .post("/api/v1/daily-reports")
      .set("Authorization", bearer(tokens.staffA1))
      .send({
        reportDate,
        accomplishments: "Completed A department work",
      });
    expect(reportA.status).toBe(201);
    const submittedA = await request(app)
      .post(`/api/v1/daily-reports/${reportA.body.data.id}/submit`)
      .set("Authorization", bearer(tokens.staffA1));
    expect(submittedA.status).toBe(200);

    const managerNotifications = await notificationsOfType(
      supervisorA.id,
      "daily_report_submitted",
    );
    expect(managerNotifications).toHaveLength(1);
    expect(managerNotifications[0]).toMatchObject({
      resourceType: "daily_report",
      resourceId: reportA.body.data.id,
    });
    expect(
      await notificationsOfType(superAdmin.id, "daily_report_submitted"),
    ).toHaveLength(0);

    const reviewedA = await request(app)
      .post(`/api/v1/daily-reports/${reportA.body.data.id}/reviews`)
      .set("Authorization", bearer(tokens.supervisorA))
      .send({ decision: "approved" });
    expect(reviewedA.status).toBe(201);

    const authorNotifications = await notificationsOfType(
      staffA1.id,
      "daily_report_reviewed",
    );
    expect(authorNotifications).toHaveLength(1);
    expect(authorNotifications[0]).toMatchObject({
      title: "Daily report approved",
      resourceType: "daily_report",
      resourceId: reportA.body.data.id,
    });

    const reportB = await request(app)
      .post("/api/v1/daily-reports")
      .set("Authorization", bearer(tokens.staffB1))
      .send({
        reportDate,
        accomplishments: "Completed B department work",
      });
    expect(reportB.status).toBe(201);
    const submittedB = await request(app)
      .post(`/api/v1/daily-reports/${reportB.body.data.id}/submit`)
      .set("Authorization", bearer(tokens.staffB1));
    expect(submittedB.status).toBe(200);

    const fallbackNotifications = await notificationsOfType(
      superAdmin.id,
      "daily_report_submitted",
    );
    expect(fallbackNotifications).toHaveLength(1);
    expect(fallbackNotifications[0]!.resourceId).toBe(reportB.body.data.id);
    expect(
      await notificationsOfType(supervisorB.id, "daily_report_submitted"),
    ).toHaveLength(0);
  });

  it("notifies reassignment and time adjustment reviewers and requesters", async () => {
    const task = await createTaskData(tokens.supervisorA);
    const assignmentId = task.assignments[0]!.id;

    const reassignmentRequest = await request(app)
      .post("/api/v1/reassignment-requests")
      .set("Authorization", bearer(tokens.staffA1))
      .send({ assignmentId, reason: "Need assistance with workload" });
    expect(reassignmentRequest.status).toBe(201);
    const requestId = reassignmentRequest.body.data.id as string;

    const requestedNotifications = await notificationsOfType(
      supervisorA.id,
      "reassignment_requested",
    );
    expect(requestedNotifications).toHaveLength(1);
    expect(requestedNotifications[0]!.resourceId).toBe(requestId);

    const decidedRequest = await request(app)
      .patch(`/api/v1/reassignment-requests/${requestId}`)
      .set("Authorization", bearer(tokens.supervisorA))
      .send({ status: "approved", decisionNote: "Approved by manager" });
    expect(decidedRequest.status).toBe(200);

    const decidedNotifications = await notificationsOfType(
      staffA1.id,
      "reassignment_decided",
    );
    expect(decidedNotifications).toHaveLength(1);
    expect(decidedNotifications[0]).toMatchObject({
      title: "Reassignment request approved",
      resourceType: "reassignment_request",
      resourceId: requestId,
    });
    expect(decidedNotifications[0]!.message).toContain("Approved by manager");

    const now = Date.now();
    const entry = await request(app)
      .post(`/api/v1/assignments/${assignmentId}/time-entries`)
      .set("Authorization", bearer(tokens.staffA1))
      .send({
        startedAt: new Date(now - 2 * HOUR_MS).toISOString(),
        endedAt: new Date(now - HOUR_MS).toISOString(),
      });
    expect(entry.status).toBe(201);
    const entryId = entry.body.data.id as string;

    const adjustment = await request(app)
      .post(`/api/v1/time-entries/${entryId}/adjustments`)
      .set("Authorization", bearer(tokens.staffA1))
      .send({
        newStartedAt: new Date(now - 2 * HOUR_MS + 5 * 60_000).toISOString(),
        newEndedAt: new Date(now - HOUR_MS + 5 * 60_000).toISOString(),
        reason: "Correcting recorded interval",
      });
    expect(adjustment.status).toBe(201);
    const adjustmentId = adjustment.body.data.id as string;

    const adjustmentRequested = await notificationsOfType(
      supervisorA.id,
      "time_adjustment_requested",
    );
    expect(adjustmentRequested).toHaveLength(1);
    expect(adjustmentRequested[0]).toMatchObject({
      resourceType: "time_adjustment",
      resourceId: adjustmentId,
    });

    const adjusted = await request(app)
      .patch(`/api/v1/time-adjustments/${adjustmentId}`)
      .set("Authorization", bearer(tokens.supervisorA))
      .send({ status: "rejected", decisionNote: "Overlaps another entry" });
    expect(adjusted.status).toBe(200);

    const adjustmentDecided = await notificationsOfType(
      staffA1.id,
      "time_adjustment_decided",
    );
    expect(adjustmentDecided).toHaveLength(1);
    expect(adjustmentDecided[0]).toMatchObject({
      title: "Time adjustment rejected",
      resourceType: "time_adjustment",
      resourceId: adjustmentId,
    });
    expect(adjustmentDecided[0]!.message).toContain("Overlaps another entry");
  });
});

describe("email delivery worker", () => {
  async function seedNotification(userIds: string[]) {
    await db.transaction(async (tx) => {
      await createNotificationsForUsers(tx, {
        userIds,
        type: "task_assigned",
        title: "Worker notification",
        message: "Worker notification message",
      });
    });
  }

  it("delivers pending email and records provider reference without removing in-app notifications", async () => {
    await seedNotification([staffA1.id]);
    const sentMessages: EmailMessage[] = [];
    const provider: EmailProvider = {
      async send(message) {
        sentMessages.push(message);
        return { providerReference: "provider-message-1" };
      },
    };
    const now = new Date();

    const result = await processEmailDeliveries({ now, provider });
    expect(result).toEqual({
      claimed: 1,
      sent: 1,
      retried: 0,
      failed: 0,
    });
    expect(sentMessages).toEqual([
      {
        to: staffA1.email,
        subject: "Worker notification",
        text: "Worker notification message",
      },
    ]);

    const [delivery] = await db.select().from(emailDeliveries);
    expect(delivery).toMatchObject({
      recipient: staffA1.email,
      status: "sent",
      attempts: 1,
      providerReference: "provider-message-1",
      lastError: null,
    });
    expect(delivery?.sentAt?.toISOString()).toBe(now.toISOString());
    expect(await notificationsFor(staffA1.id)).toHaveLength(1);

    const list = await listNotifications(tokens.staffA1);
    expect(list.status).toBe(200);
    expect(list.body.data.notifications).toHaveLength(1);
  });

  it("retries failures with backoff, marks terminal failures, and isolates other recipients", async () => {
    await seedNotification([staffA1.id, staffA2.id]);
    const sentMessages: EmailMessage[] = [];
    const provider: EmailProvider = {
      async send(message) {
        if (message.to === staffA1.email) {
          throw new Error("SMTP unavailable");
        }
        sentMessages.push(message);
        return { providerReference: "provider-message-2" };
      },
    };

    const now = new Date();
    const first = await processEmailDeliveries({
      now,
      provider,
      maxAttempts: 2,
    });
    expect(first.claimed).toBe(2);
    expect(first.sent).toBe(1);
    expect(first.retried).toBe(1);
    expect(first.failed).toBe(0);
    expect(sentMessages).toHaveLength(1);
    expect(sentMessages[0]!.to).toBe(staffA2.email);

    const deliveries = await db.select().from(emailDeliveries);
    const failedDelivery = deliveries.find(
      (delivery) => delivery.recipient === staffA1.email,
    );
    const sentDelivery = deliveries.find(
      (delivery) => delivery.recipient === staffA2.email,
    );
    expect(sentDelivery).toMatchObject({
      status: "sent",
      attempts: 1,
      providerReference: "provider-message-2",
    });
    expect(failedDelivery).toMatchObject({
      status: "pending",
      attempts: 1,
      lastError: "SMTP unavailable",
      sentAt: null,
    });
    expect(failedDelivery?.nextAttemptAt.toISOString()).toBe(
      new Date(now.getTime() + 60_000).toISOString(),
    );

    const early = await processEmailDeliveries({
      now: new Date(now.getTime() + 59_000),
      provider,
      maxAttempts: 2,
    });
    expect(early.claimed).toBe(0);

    const second = await processEmailDeliveries({
      now: new Date(now.getTime() + 60_000),
      provider,
      maxAttempts: 2,
    });
    expect(second).toEqual({
      claimed: 1,
      sent: 0,
      retried: 0,
      failed: 1,
    });

    const [finalDelivery] = await db
      .select()
      .from(emailDeliveries)
      .where(eq(emailDeliveries.recipient, staffA1.email));
    expect(finalDelivery).toMatchObject({
      status: "failed",
      attempts: 2,
      lastError: "SMTP unavailable",
      sentAt: null,
    });

    expect(await notificationsFor(staffA1.id)).toHaveLength(1);
    expect(await notificationsFor(staffA2.id)).toHaveLength(1);

    const later = await processEmailDeliveries({
      now: new Date(now.getTime() + 24 * HOUR_MS),
      provider,
      maxAttempts: 2,
    });
    expect(later.claimed).toBe(0);
  });
});

describe("deadline reminders", () => {
  it("creates one upcoming and overdue reminder per assignment deadline, skips ineligible work, and reschedules on deadline change", async () => {
    const baseNow = new Date("2030-01-01T12:00:00.000Z");

    async function createTaskWithDeadline(deadline: string, title: string) {
      return createTaskData(tokens.supervisorA, {
        title,
        deadline,
      });
    }

    const upcomingTask = await createTaskWithDeadline(
      "2030-01-01T23:00:00.000Z",
      "Upcoming deadline task",
    );
    const overdueTask = await createTaskWithDeadline(
      "2030-01-01T11:00:00.000Z",
      "Overdue deadline task",
    );
    await createTaskWithDeadline(
      "2030-01-03T12:00:00.000Z",
      "Far future deadline task",
    );
    const submittedTask = await createTaskWithDeadline(
      "2030-01-01T23:00:00.000Z",
      "Submitted assignment task",
    );
    const cancelledTask = await createTaskWithDeadline(
      "2030-01-01T11:00:00.000Z",
      "Cancelled task",
    );

    await db
      .update(taskAssignments)
      .set({ status: "submitted" })
      .where(eq(taskAssignments.id, submittedTask.assignments[0]!.id));
    await db
      .update(tasks)
      .set({ status: "cancelled", cancelledAt: baseNow })
      .where(eq(tasks.id, cancelledTask.id));

    // Remove assignment notifications created while preparing fixtures.
    await pool.query("TRUNCATE TABLE email_deliveries, notifications CASCADE");

    const first = await processDeadlineReminders({
      now: baseNow,
      hoursBefore: 24,
    });
    expect(first).toEqual({ checked: 2, notified: 2 });

    let reminderRows = (await notificationsFor(staffA1.id)).sort((a, b) =>
      a.type.localeCompare(b.type),
    );
    expect(reminderRows).toHaveLength(2);

    const overdueReminder = reminderRows.find(
      (row) => row.type === "deadline_overdue",
    );
    const upcomingReminder = reminderRows.find(
      (row) => row.type === "deadline_reminder",
    );
    expect(overdueReminder).toMatchObject({
      resourceType: "assignment",
      resourceId: overdueTask.assignments[0]!.id,
      title: "Task overdue",
    });
    expect(overdueReminder?.message).toContain("2030-01-01T11:00:00.000Z");
    expect(overdueReminder?.dedupeKey).toBe(
      `deadline:${overdueTask.assignments[0]!.id}:2030-01-01T11:00:00.000Z:overdue:${staffA1.id}`,
    );

    expect(upcomingReminder).toMatchObject({
      resourceType: "assignment",
      resourceId: upcomingTask.assignments[0]!.id,
      title: "Task deadline approaching",
    });
    expect(upcomingReminder?.message).toContain("2030-01-01T23:00:00.000Z");
    expect(upcomingReminder?.dedupeKey).toBe(
      `deadline:${upcomingTask.assignments[0]!.id}:2030-01-01T23:00:00.000Z:upcoming_24h:${staffA1.id}`,
    );

    let deliveries = await db.select().from(emailDeliveries);
    expect(deliveries).toHaveLength(2);
    expect(
      deliveries.every(
        (delivery) =>
          delivery.recipient === staffA1.email &&
          delivery.status === "pending",
      ),
    ).toBe(true);

    const rerun = await processDeadlineReminders({
      now: baseNow,
      hoursBefore: 24,
    });
    expect(rerun).toEqual({ checked: 2, notified: 0 });
    expect(await notificationsFor(staffA1.id)).toHaveLength(2);
    deliveries = await db.select().from(emailDeliveries);
    expect(deliveries).toHaveLength(2);

    await db
      .update(tasks)
      .set({ currentDeadline: new Date("2030-01-02T08:00:00.000Z") })
      .where(eq(tasks.id, upcomingTask.id));

    const rescheduled = await processDeadlineReminders({
      now: baseNow,
      hoursBefore: 24,
    });
    expect(rescheduled).toEqual({ checked: 2, notified: 1 });

    reminderRows = await notificationsFor(staffA1.id);
    expect(reminderRows).toHaveLength(3);
    const newUpcoming = reminderRows.find(
      (row) =>
        row.type === "deadline_reminder" &&
        row.resourceId === upcomingTask.assignments[0]!.id &&
        row.message.includes("2030-01-02T08:00:00.000Z"),
    );
    expect(newUpcoming).toBeDefined();
    deliveries = await db.select().from(emailDeliveries);
    expect(deliveries).toHaveLength(3);
  });
});
