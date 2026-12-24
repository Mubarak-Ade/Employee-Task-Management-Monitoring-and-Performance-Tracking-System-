import request from "supertest";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../../src/app/app.js";
import { db, pool } from "../../src/db/index.js";
import {
  departments,
  taskHistory,
  timeAdjustments,
  timeEntries,
  users,
} from "../../src/db/schema/index.js";
import { hashPassword } from "../../src/modules/auth/auth.password.js";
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
const MINUTE_MS = 60 * 1000;

let deptA: typeof departments.$inferSelect;
let deptB: typeof departments.$inferSelect;
let superAdmin: typeof users.$inferSelect;
let supervisorA: typeof users.$inferSelect;
let supervisorB: typeof users.$inferSelect;
let staffA1: typeof users.$inferSelect;
let staffA2: typeof users.$inferSelect;

let tokens: {
  superAdmin: string;
  supervisorA: string;
  supervisorB: string;
  staffA1: string;
  staffA2: string;
};

function futureDeadline(days = 7): string {
  return new Date(Date.now() + days * DAY_MS).toISOString();
}

function taskPayload(overrides: Record<string, unknown> = {}) {
  return {
    title: "Prepare shipment documents",
    description: "Collect and verify shipping documents",
    priority: "high",
    responsibilityMode: "individual",
    deadline: futureDeadline(),
    assignments: [
      { employeeId: staffA1.id, responsibilityTitle: "Draft documents" },
    ],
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

async function createManualEntry(
  token: string,
  assignmentId: string,
  startedAt: Date,
  endedAt: Date,
) {
  const response = await request(app)
    .post(`/api/v1/assignments/${assignmentId}/time-entries`)
    .set("Authorization", bearer(token))
    .send({
      startedAt: startedAt.toISOString(),
      endedAt: endedAt.toISOString(),
    });
  expect(response.status).toBe(201);
  return response.body.data as {
    id: string;
    assignmentId: string;
    employeeId: string;
    startedAt: string;
    endedAt: string;
  };
}

async function createClosedEntry(
  base: number,
  durationMs = HOUR_MS,
  overrides: Record<string, unknown> = {},
) {
  const task = await createTaskData(tokens.supervisorA, overrides);
  const assignmentId = task.assignments[0]!.id;
  const entry = await createManualEntry(
    tokens.staffA1,
    assignmentId,
    new Date(base),
    new Date(base + durationMs),
  );
  return { task, assignmentId, entry };
}

function requestAdjustment(
  token: string,
  entryId: string,
  newStartedAt: Date | string,
  newEndedAt: Date | string,
  reason = "Correcting the recorded interval",
) {
  return request(app)
    .post(`/api/v1/time-entries/${entryId}/adjustments`)
    .set("Authorization", bearer(token))
    .send({
      newStartedAt:
        typeof newStartedAt === "string"
          ? newStartedAt
          : newStartedAt.toISOString(),
      newEndedAt:
        typeof newEndedAt === "string"
          ? newEndedAt
          : newEndedAt.toISOString(),
      reason,
    });
}

function decideAdjustment(
  token: string,
  adjustmentId: string,
  status: "approved" | "rejected" | "withdrawn",
  decisionNote?: string,
) {
  return request(app)
    .patch(`/api/v1/time-adjustments/${adjustmentId}`)
    .set("Authorization", bearer(token))
    .send({ status, ...(decisionNote ? { decisionNote } : {}) });
}

function listAdjustments(token: string, entryId: string) {
  return request(app)
    .get(`/api/v1/time-entries/${entryId}/adjustments`)
    .set("Authorization", bearer(token));
}

function listTimeEntries(token: string, assignmentId: string) {
  return request(app)
    .get(`/api/v1/assignments/${assignmentId}/time-entries`)
    .set("Authorization", bearer(token));
}

beforeAll(async () => {
  await truncateOrganizationTables();

  deptA = await createTestDepartment("Department A", "DEPA");
  deptB = await createTestDepartment("Department B", "DEPB");
  const passwordHash = await hashPassword(TEST_PASSWORD);

  superAdmin = await createTestUser({
    passwordHash,
    firstName: "Super",
    lastName: "Admin",
    email: "time-adjustments-superadmin@example.com",
    role: "super_admin",
    departmentId: null,
  });
  supervisorA = await createTestUser({
    passwordHash,
    firstName: "Supervisor",
    lastName: "Alpha",
    email: "time-adjustments-supervisor-a@example.com",
    role: "supervisor",
    departmentId: deptA.id,
  });
  supervisorB = await createTestUser({
    passwordHash,
    firstName: "Supervisor",
    lastName: "Bravo",
    email: "time-adjustments-supervisor-b@example.com",
    role: "supervisor",
    departmentId: deptB.id,
  });
  staffA1 = await createTestUser({
    passwordHash,
    firstName: "Staff",
    lastName: "Alpha One",
    email: "time-adjustments-staff-a1@example.com",
    role: "staff",
    departmentId: deptA.id,
  });
  staffA2 = await createTestUser({
    passwordHash,
    firstName: "Staff",
    lastName: "Alpha Two",
    email: "time-adjustments-staff-a2@example.com",
    role: "staff",
    departmentId: deptA.id,
  });
  tokens = {
    superAdmin: (await loginAs(app, superAdmin.email)).accessToken,
    supervisorA: (await loginAs(app, supervisorA.email)).accessToken,
    supervisorB: (await loginAs(app, supervisorB.email)).accessToken,
    staffA1: (await loginAs(app, staffA1.email)).accessToken,
    staffA2: (await loginAs(app, staffA2.email)).accessToken,
  };
});

beforeEach(async () => {
  await pool.query(
    "TRUNCATE TABLE time_adjustments, time_entries, reassignment_requests, task_history, task_assignments, tasks RESTART IDENTITY CASCADE",
  );
});

afterAll(async () => {
  await truncateOrganizationTables();
  await pool.end();
});

describe("time adjustments", () => {
  it("records a pending owner request, lists history, and applies an approval", async () => {
    const base = Date.now() - 12 * HOUR_MS;
    const { task, assignmentId, entry } = await createClosedEntry(base);
    const newStartedAt = new Date(base + 10 * MINUTE_MS);
    const newEndedAt = new Date(base + 70 * MINUTE_MS);

    const requested = await requestAdjustment(
      tokens.staffA1,
      entry.id,
      newStartedAt,
      newEndedAt,
      "Corrected work interval",
    );
    expect(requested.status).toBe(201);
    expect(requested.body.data).toMatchObject({
      timeEntryId: entry.id,
      requestedBy: staffA1.id,
      reviewedBy: null,
      reviewedAt: null,
      status: "pending",
      reason: "Corrected work interval",
      decisionNote: null,
      previousStartedAt: entry.startedAt,
      previousEndedAt: entry.endedAt,
      newStartedAt: newStartedAt.toISOString(),
      newEndedAt: newEndedAt.toISOString(),
    });
    const adjustmentId = requested.body.data.id as string;

    const duplicate = await requestAdjustment(
      tokens.staffA1,
      entry.id,
      new Date(base + 20 * MINUTE_MS),
      new Date(base + 80 * MINUTE_MS),
      "Second pending request",
    );
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.error.code).toBe("TIME_ADJUSTMENT_EXISTS");

    const beforeApproval = await listTimeEntries(
      tokens.staffA1,
      assignmentId,
    );
    expect(beforeApproval.status).toBe(200);
    expect(beforeApproval.body.data.entries[0]).toMatchObject({
      id: entry.id,
      startedAt: entry.startedAt,
      endedAt: entry.endedAt,
    });

    const ownerHistory = await listAdjustments(
      tokens.staffA1,
      entry.id,
    );
    expect(ownerHistory.status).toBe(200);
    expect(ownerHistory.body.data).toHaveLength(1);
    expect(ownerHistory.body.data[0].id).toBe(adjustmentId);
    expect(ownerHistory.body.data[0].status).toBe("pending");

    expect(
      (await listAdjustments(tokens.supervisorA, entry.id)).status,
    ).toBe(200);
    expect(
      (await listAdjustments(tokens.superAdmin, entry.id)).status,
    ).toBe(200);

    const approved = await decideAdjustment(
      tokens.supervisorA,
      adjustmentId,
      "approved",
      "Approved correction",
    );
    expect(approved.status).toBe(200);
    expect(approved.body.data).toMatchObject({
      id: adjustmentId,
      status: "approved",
      reviewedBy: supervisorA.id,
      decisionNote: "Approved correction",
      previousStartedAt: entry.startedAt,
      previousEndedAt: entry.endedAt,
      newStartedAt: newStartedAt.toISOString(),
      newEndedAt: newEndedAt.toISOString(),
    });
    expect(typeof approved.body.data.reviewedAt).toBe("string");

    const afterApproval = await listTimeEntries(
      tokens.staffA1,
      assignmentId,
    );
    expect(afterApproval.status).toBe(200);
    expect(afterApproval.body.data.entries[0]).toMatchObject({
      id: entry.id,
      startedAt: newStartedAt.toISOString(),
      endedAt: newEndedAt.toISOString(),
      durationSeconds: 3600,
    });

    const history = await db
      .select()
      .from(taskHistory)
      .where(eq(taskHistory.taskId, task.id));
    const requestedHistory = history.find(
      (row) => row.action === "time_adjustment_requested",
    );
    const approvedHistory = history.find(
      (row) => row.action === "time_adjustment_approved",
    );
    expect(requestedHistory).toMatchObject({
      assignmentId,
      actorId: staffA1.id,
      reason: "Corrected work interval",
      previousValues: {
        startedAt: entry.startedAt,
        endedAt: entry.endedAt,
      },
    });
    expect(requestedHistory?.newValues).toMatchObject({
      id: adjustmentId,
      status: "pending",
      previousStartedAt: entry.startedAt,
      previousEndedAt: entry.endedAt,
      newStartedAt: newStartedAt.toISOString(),
      newEndedAt: newEndedAt.toISOString(),
    });
    expect(approvedHistory).toMatchObject({
      assignmentId,
      actorId: supervisorA.id,
      reason: "Approved correction",
      previousValues: {
        startedAt: entry.startedAt,
        endedAt: entry.endedAt,
      },
    });
    expect(approvedHistory?.newValues).toMatchObject({
      id: adjustmentId,
      status: "approved",
      startedAt: newStartedAt.toISOString(),
      endedAt: newEndedAt.toISOString(),
      newStartedAt: newStartedAt.toISOString(),
      newEndedAt: newEndedAt.toISOString(),
    });

    const finalHistory = await listAdjustments(tokens.staffA1, entry.id);
    expect(finalHistory.status).toBe(200);
    expect(finalHistory.body.data).toHaveLength(1);
    expect(finalHistory.body.data[0].status).toBe("approved");
  });

  it("supports rejection and withdrawal while leaving the entry unchanged", async () => {
    const base = Date.now() - 12 * HOUR_MS;
    const { task, assignmentId, entry } = await createClosedEntry(base);

    const firstRequest = await requestAdjustment(
      tokens.staffA1,
      entry.id,
      new Date(base + 15 * MINUTE_MS),
      new Date(base + 45 * MINUTE_MS),
      "First correction",
    );
    expect(firstRequest.status).toBe(201);
    const firstId = firstRequest.body.data.id as string;

    const rejected = await decideAdjustment(
      tokens.supervisorA,
      firstId,
      "rejected",
      "Insufficient detail",
    );
    expect(rejected.status).toBe(200);
    expect(rejected.body.data).toMatchObject({
      id: firstId,
      status: "rejected",
      reviewedBy: supervisorA.id,
      decisionNote: "Insufficient detail",
    });
    expect(typeof rejected.body.data.reviewedAt).toBe("string");

    const rejectAgain = await decideAdjustment(
      tokens.supervisorA,
      firstId,
      "approved",
    );
    expect(rejectAgain.status).toBe(409);
    expect(rejectAgain.body.error.code).toBe("TIME_ADJUSTMENT_NOT_PENDING");

    const secondRequest = await requestAdjustment(
      tokens.staffA1,
      entry.id,
      new Date(base + 10 * MINUTE_MS),
      new Date(base + 50 * MINUTE_MS),
      "Second correction",
    );
    expect(secondRequest.status).toBe(201);
    const secondId = secondRequest.body.data.id as string;

    const otherStaffWithdraw = await decideAdjustment(
      tokens.staffA2,
      secondId,
      "withdrawn",
    );
    expect(otherStaffWithdraw.status).toBe(403);

    const supervisorWithdraw = await decideAdjustment(
      tokens.supervisorA,
      secondId,
      "withdrawn",
    );
    expect(supervisorWithdraw.status).toBe(403);

    const ownerApprove = await decideAdjustment(
      tokens.staffA1,
      secondId,
      "approved",
    );
    expect(ownerApprove.status).toBe(403);

    const otherSupervisorApprove = await decideAdjustment(
      tokens.supervisorB,
      secondId,
      "approved",
    );
    expect(otherSupervisorApprove.status).toBe(403);

    const withdrawn = await decideAdjustment(
      tokens.staffA1,
      secondId,
      "withdrawn",
      "No longer needed",
    );
    expect(withdrawn.status).toBe(200);
    expect(withdrawn.body.data).toMatchObject({
      id: secondId,
      status: "withdrawn",
      reviewedBy: null,
      reviewedAt: null,
      decisionNote: "No longer needed",
    });

    const withdrawAgain = await decideAdjustment(
      tokens.staffA1,
      secondId,
      "withdrawn",
    );
    expect(withdrawAgain.status).toBe(409);
    expect(withdrawAgain.body.error.code).toBe(
      "TIME_ADJUSTMENT_NOT_PENDING",
    );

    const entries = await listTimeEntries(tokens.staffA1, assignmentId);
    expect(entries.status).toBe(200);
    expect(entries.body.data.entries[0]).toMatchObject({
      id: entry.id,
      startedAt: entry.startedAt,
      endedAt: entry.endedAt,
    });

    const history = await db
      .select()
      .from(taskHistory)
      .where(eq(taskHistory.taskId, task.id));
    expect(
      history.find(
        (row) => row.action === "time_adjustment_rejected",
      ),
    ).toMatchObject({
      actorId: supervisorA.id,
      reason: "Insufficient detail",
      newValues: expect.objectContaining({ status: "rejected" }),
    });
    expect(
      history.find(
        (row) => row.action === "time_adjustment_withdrawn",
      ),
    ).toMatchObject({
      actorId: staffA1.id,
      reason: "No longer needed",
      newValues: expect.objectContaining({ status: "withdrawn" }),
    });
  });

  it("applies direct supervisor and super_admin adjustments and detects stale requests", async () => {
    const base = Date.now() - 12 * HOUR_MS;
    const { task, assignmentId, entry } = await createClosedEntry(base);

    const pending = await requestAdjustment(
      tokens.staffA1,
      entry.id,
      new Date(base + 2 * HOUR_MS),
      new Date(base + 3 * HOUR_MS),
      "Requested correction",
    );
    expect(pending.status).toBe(201);
    const pendingId = pending.body.data.id as string;

    const directStart = new Date(base + 4 * HOUR_MS);
    const directEnd = new Date(base + 5 * HOUR_MS);
    const direct = await requestAdjustment(
      tokens.supervisorA,
      entry.id,
      directStart,
      directEnd,
      "Manager correction",
    );
    expect(direct.status).toBe(201);
    expect(direct.body.data).toMatchObject({
      timeEntryId: entry.id,
      requestedBy: supervisorA.id,
      reviewedBy: supervisorA.id,
      status: "approved",
      reason: "Manager correction",
      decisionNote: null,
      previousStartedAt: entry.startedAt,
      previousEndedAt: entry.endedAt,
      newStartedAt: directStart.toISOString(),
      newEndedAt: directEnd.toISOString(),
    });
    expect(typeof direct.body.data.reviewedAt).toBe("string");

    const afterDirect = await listTimeEntries(
      tokens.staffA1,
      assignmentId,
    );
    expect(afterDirect.status).toBe(200);
    expect(afterDirect.body.data.entries[0]).toMatchObject({
      id: entry.id,
      startedAt: directStart.toISOString(),
      endedAt: directEnd.toISOString(),
    });

    const stale = await decideAdjustment(
      tokens.supervisorA,
      pendingId,
      "approved",
    );
    expect(stale.status).toBe(409);
    expect(stale.body.error.code).toBe("TIME_ADJUSTMENT_STALE");

    const stillDirect = await listTimeEntries(
      tokens.staffA1,
      assignmentId,
    );
    expect(stillDirect.body.data.entries[0]).toMatchObject({
      startedAt: directStart.toISOString(),
      endedAt: directEnd.toISOString(),
    });

    const staleAdjustment = await db
      .select()
      .from(timeAdjustments)
      .where(eq(timeAdjustments.id, pendingId));
    expect(staleAdjustment[0]?.status).toBe("pending");

    const rejectedStale = await decideAdjustment(
      tokens.supervisorA,
      pendingId,
      "rejected",
      "Superseded by direct adjustment",
    );
    expect(rejectedStale.status).toBe(200);
    expect(rejectedStale.body.data.status).toBe("rejected");

    const adminStart = new Date(base + 6 * HOUR_MS);
    const adminEnd = new Date(base + 7 * HOUR_MS);
    const adminDirect = await requestAdjustment(
      tokens.superAdmin,
      entry.id,
      adminStart,
      adminEnd,
      "Administrative intervention",
    );
    expect(adminDirect.status).toBe(201);
    expect(adminDirect.body.data).toMatchObject({
      requestedBy: superAdmin.id,
      reviewedBy: superAdmin.id,
      status: "approved",
      previousStartedAt: directStart.toISOString(),
      previousEndedAt: directEnd.toISOString(),
      newStartedAt: adminStart.toISOString(),
      newEndedAt: adminEnd.toISOString(),
    });

    const secondRequest = await requestAdjustment(
      tokens.staffA1,
      entry.id,
      new Date(base + 8 * HOUR_MS),
      new Date(base + 9 * HOUR_MS),
      "Another employee correction",
    );
    expect(secondRequest.status).toBe(201);
    const approvedByAdmin = await decideAdjustment(
      tokens.superAdmin,
      secondRequest.body.data.id as string,
      "approved",
      "Admin approval",
    );
    expect(approvedByAdmin.status).toBe(200);
    expect(approvedByAdmin.body.data).toMatchObject({
      status: "approved",
      reviewedBy: superAdmin.id,
      decisionNote: "Admin approval",
    });

    const finalEntry = await listTimeEntries(tokens.staffA1, assignmentId);
    expect(finalEntry.body.data.entries[0]).toMatchObject({
      startedAt: new Date(base + 8 * HOUR_MS).toISOString(),
      endedAt: new Date(base + 9 * HOUR_MS).toISOString(),
    });

    const history = await db
      .select()
      .from(taskHistory)
      .where(eq(taskHistory.taskId, task.id));
    const directHistory = history.find(
      (row) =>
        row.action === "time_adjustment_approved" &&
        row.reason === "Manager correction",
    );
    expect(directHistory).toMatchObject({
      actorId: supervisorA.id,
      previousValues: {
        startedAt: entry.startedAt,
        endedAt: entry.endedAt,
      },
      newValues: expect.objectContaining({
        status: "approved",
        startedAt: directStart.toISOString(),
        endedAt: directEnd.toISOString(),
      }),
    });
  });

  it("validates intervals and overlaps, rejects open entries, and revalidates overlap on approval", async () => {
    const base = Date.now() - 12 * HOUR_MS;
    const { entry } = await createClosedEntry(base);

    const future = await requestAdjustment(
      tokens.staffA1,
      entry.id,
      new Date(Date.now() - HOUR_MS),
      new Date(Date.now() + HOUR_MS),
      "Future interval",
    );
    expect(future.status).toBe(400);
    expect(future.body.error.code).toBe("TIME_ENTRY_INVALID_INTERVAL");

    const equal = await requestAdjustment(
      tokens.staffA1,
      entry.id,
      new Date(base + 10 * MINUTE_MS),
      new Date(base + 10 * MINUTE_MS),
      "Equal interval",
    );
    expect(equal.status).toBe(400);
    expect(equal.body.error.code).toBe("TIME_ENTRY_INVALID_INTERVAL");

    const reversed = await requestAdjustment(
      tokens.staffA1,
      entry.id,
      new Date(base + 20 * MINUTE_MS),
      new Date(base + 10 * MINUTE_MS),
      "Reversed interval",
    );
    expect(reversed.status).toBe(400);
    expect(reversed.body.error.code).toBe("TIME_ENTRY_INVALID_INTERVAL");

    const missingReason = await request(app)
      .post(`/api/v1/time-entries/${entry.id}/adjustments`)
      .set("Authorization", bearer(tokens.staffA1))
      .send({
        newStartedAt: new Date(base + 10 * MINUTE_MS).toISOString(),
        newEndedAt: new Date(base + 30 * MINUTE_MS).toISOString(),
      });
    expect(missingReason.status).toBe(400);
    expect(missingReason.body.error.code).toBe("VALIDATION_ERROR");

    const invalidDate = await requestAdjustment(
      tokens.staffA1,
      entry.id,
      "not-a-date",
      new Date(base + 30 * MINUTE_MS),
      "Invalid date",
    );
    expect(invalidDate.status).toBe(400);
    expect(invalidDate.body.error.code).toBe("VALIDATION_ERROR");

    // The target entry itself is excluded from overlap validation.
    const contained = await requestAdjustment(
      tokens.staffA1,
      entry.id,
      new Date(base + 10 * MINUTE_MS),
      new Date(base + 50 * MINUTE_MS),
      "Contained correction",
    );
    expect(contained.status).toBe(201);
    expect(
      (
        await decideAdjustment(
          tokens.staffA1,
          contained.body.data.id as string,
          "withdrawn",
        )
      ).status,
    ).toBe(200);

    const otherTask = await createTaskData(tokens.supervisorA, {
      title: "Overlapping task",
    });
    const otherAssignmentId = otherTask.assignments[0]!.id;
    await createManualEntry(
      tokens.staffA1,
      otherAssignmentId,
      new Date(base + 2 * HOUR_MS),
      new Date(base + 3 * HOUR_MS),
    );

    const overlapping = await requestAdjustment(
      tokens.staffA1,
      entry.id,
      new Date(base + 2 * HOUR_MS + 30 * MINUTE_MS),
      new Date(base + 2 * HOUR_MS + 45 * MINUTE_MS),
      "Overlaps another task",
    );
    expect(overlapping.status).toBe(409);
    expect(overlapping.body.error.code).toBe("TIME_ENTRY_OVERLAP");

    // Build a pending adjustment whose interval is initially clear, then create
    // an overlapping entry before approval to exercise revalidation.
    const revalidationTask = await createTaskData(tokens.supervisorA, {
      title: "Revalidation task",
    });
    const revalidationEntry = await createManualEntry(
      tokens.staffA1,
      revalidationTask.assignments[0]!.id,
      new Date(base + 5 * HOUR_MS),
      new Date(base + 6 * HOUR_MS),
    );
    const proposedStart = new Date(base + 7 * HOUR_MS);
    const proposedEnd = new Date(base + 8 * HOUR_MS);
    const pending = await requestAdjustment(
      tokens.staffA1,
      revalidationEntry.id,
      proposedStart,
      proposedEnd,
      "Later adjustment",
    );
    expect(pending.status).toBe(201);
    const pendingId = pending.body.data.id as string;

    await createManualEntry(
      tokens.staffA1,
      otherAssignmentId,
      new Date(base + 7 * HOUR_MS + 30 * MINUTE_MS),
      new Date(base + 8 * HOUR_MS + 30 * MINUTE_MS),
    );

    const blockedApproval = await decideAdjustment(
      tokens.supervisorA,
      pendingId,
      "approved",
    );
    expect(blockedApproval.status).toBe(409);
    expect(blockedApproval.body.error.code).toBe("TIME_ENTRY_OVERLAP");

    const unchanged = await db
      .select()
      .from(timeEntries)
      .where(eq(timeEntries.id, revalidationEntry.id));
    expect(unchanged[0]).toMatchObject({
      startedAt: new Date(base + 5 * HOUR_MS),
      endedAt: new Date(base + 6 * HOUR_MS),
    });
    const stillPending = await db
      .select()
      .from(timeAdjustments)
      .where(eq(timeAdjustments.id, pendingId));
    expect(stillPending[0]?.status).toBe("pending");

    const rejected = await decideAdjustment(
      tokens.supervisorA,
      pendingId,
      "rejected",
      "Conflicts with another entry",
    );
    expect(rejected.status).toBe(200);
    expect(rejected.body.data.status).toBe("rejected");

    const openTask = await createTaskData(tokens.supervisorA, {
      title: "Open timer task",
    });
    const openAssignmentId = openTask.assignments[0]!.id;
    const started = await request(app)
      .post(`/api/v1/assignments/${openAssignmentId}/start`)
      .set("Authorization", bearer(tokens.staffA1));
    expect(started.status).toBe(200);
    const [openEntry] = await db
      .select()
      .from(timeEntries)
      .where(eq(timeEntries.assignmentId, openAssignmentId));
    expect(openEntry?.endedAt).toBeNull();

    const openRequest = await requestAdjustment(
      tokens.staffA1,
      openEntry!.id,
      new Date(Date.now() - 2 * HOUR_MS),
      new Date(Date.now() - HOUR_MS),
      "Adjust open timer",
    );
    expect(openRequest.status).toBe(409);
    expect(openRequest.body.error.code).toBe("TIME_ENTRY_OPEN");

    const openDirect = await requestAdjustment(
      tokens.supervisorA,
      openEntry!.id,
      new Date(Date.now() - 2 * HOUR_MS),
      new Date(Date.now() - HOUR_MS),
      "Manager adjust open timer",
    );
    expect(openDirect.status).toBe(409);
    expect(openDirect.body.error.code).toBe("TIME_ENTRY_OPEN");

  });

  it("enforces authentication, scoping, validation and decisions after task cancellation", async () => {
    const base = Date.now() - 12 * HOUR_MS;
    const { task, assignmentId, entry } = await createClosedEntry(base);

    expect((await listAdjustments(tokens.staffA1, entry.id)).status).toBe(
      200,
    );
    const unauthList = await request(app).get(
      `/api/v1/time-entries/${entry.id}/adjustments`,
    );
    expect(unauthList.status).toBe(401);

    const unauthCreate = await request(app)
      .post(`/api/v1/time-entries/${entry.id}/adjustments`)
      .send({
        newStartedAt: new Date(base + 10 * MINUTE_MS).toISOString(),
        newEndedAt: new Date(base + 20 * MINUTE_MS).toISOString(),
        reason: "Unauthenticated",
      });
    expect(unauthCreate.status).toBe(401);

    expect(
      (await listAdjustments(tokens.staffA2, entry.id)).status,
    ).toBe(403);
    expect(
      (await listAdjustments(tokens.supervisorB, entry.id)).status,
    ).toBe(403);

    const otherStaffCreate = await requestAdjustment(
      tokens.staffA2,
      entry.id,
      new Date(base + 10 * MINUTE_MS),
      new Date(base + 20 * MINUTE_MS),
      "Not my entry",
    );
    expect(otherStaffCreate.status).toBe(403);

    const otherSupervisorCreate = await requestAdjustment(
      tokens.supervisorB,
      entry.id,
      new Date(base + 10 * MINUTE_MS),
      new Date(base + 20 * MINUTE_MS),
      "Not my task",
    );
    expect(otherSupervisorCreate.status).toBe(403);

    const pending = await requestAdjustment(
      tokens.staffA1,
      entry.id,
      new Date(base + 30 * MINUTE_MS),
      new Date(base + 40 * MINUTE_MS),
      "Own request",
    );
    expect(pending.status).toBe(201);
    const pendingId = pending.body.data.id as string;

    const unauthDecision = await request(app)
      .patch(`/api/v1/time-adjustments/${pendingId}`)
      .send({ status: "approved" });
    expect(unauthDecision.status).toBe(401);

    expect(
      (await decideAdjustment(tokens.staffA1, pendingId, "approved"))
        .status,
    ).toBe(403);
    expect(
      (await decideAdjustment(tokens.staffA2, pendingId, "approved"))
        .status,
    ).toBe(403);
    expect(
      (await decideAdjustment(tokens.supervisorB, pendingId, "approved"))
        .status,
    ).toBe(403);

    const unknownEntry = "00000000-0000-4000-8000-000000000000";
    const unknownEntryList = await listAdjustments(
      tokens.staffA1,
      unknownEntry,
    );
    expect(unknownEntryList.status).toBe(404);
    expect(unknownEntryList.body.error.code).toBe("TIME_ENTRY_NOT_FOUND");

    const unknownEntryCreate = await requestAdjustment(
      tokens.staffA1,
      unknownEntry,
      new Date(base + 10 * MINUTE_MS),
      new Date(base + 20 * MINUTE_MS),
    );
    expect(unknownEntryCreate.status).toBe(404);
    expect(unknownEntryCreate.body.error.code).toBe("TIME_ENTRY_NOT_FOUND");

    const invalidEntryId = await listAdjustments(tokens.staffA1, "bad-id");
    expect(invalidEntryId.status).toBe(400);
    expect(invalidEntryId.body.error.code).toBe("VALIDATION_ERROR");

    const unknownAdjustment = await decideAdjustment(
      tokens.supervisorA,
      unknownEntry,
      "approved",
    );
    expect(unknownAdjustment.status).toBe(404);
    expect(unknownAdjustment.body.error.code).toBe(
      "TIME_ADJUSTMENT_NOT_FOUND",
    );

    const invalidAdjustmentId = await decideAdjustment(
      tokens.supervisorA,
      "bad-id",
      "approved",
    );
    expect(invalidAdjustmentId.status).toBe(400);
    expect(invalidAdjustmentId.body.error.code).toBe("VALIDATION_ERROR");

    const cancelled = await request(app)
      .post(`/api/v1/tasks/${task.id}/cancel`)
      .set("Authorization", bearer(tokens.supervisorA))
      .send({ reason: "No longer required" });
    expect(cancelled.status).toBe(200);

    expect(
      (await decideAdjustment(tokens.supervisorB, pendingId, "approved"))
        .status,
    ).toBe(403);

    const approvedAfterCancel = await decideAdjustment(
      tokens.supervisorA,
      pendingId,
      "approved",
      "Still valid after cancellation",
    );
    expect(approvedAfterCancel.status).toBe(200);
    expect(approvedAfterCancel.body.data.status).toBe("approved");

    const entries = await listTimeEntries(tokens.staffA1, assignmentId);
    expect(entries.status).toBe(200);
    expect(entries.body.data.entries[0]).toMatchObject({
      id: entry.id,
      startedAt: new Date(base + 30 * MINUTE_MS).toISOString(),
      endedAt: new Date(base + 40 * MINUTE_MS).toISOString(),
    });

    const historyAfterCancel = await listAdjustments(
      tokens.supervisorA,
      entry.id,
    );
    expect(historyAfterCancel.status).toBe(200);
    expect(historyAfterCancel.body.data[0].status).toBe("approved");
  });

  it("serializes concurrent pending requests and overlapping approvals", async () => {
    const base = Date.now() - 12 * HOUR_MS;
    const { entry } = await createClosedEntry(base);

    const [first, second] = await Promise.all([
      requestAdjustment(
        tokens.staffA1,
        entry.id,
        new Date(base + 10 * MINUTE_MS),
        new Date(base + 30 * MINUTE_MS),
        "Concurrent request one",
      ),
      requestAdjustment(
        tokens.staffA1,
        entry.id,
        new Date(base + 20 * MINUTE_MS),
        new Date(base + 40 * MINUTE_MS),
        "Concurrent request two",
      ),
    ]);
    expect([first.status, second.status].sort()).toEqual([201, 409]);
    const rejected = first.status === 409 ? first : second;
    expect(rejected.body.error.code).toBe("TIME_ADJUSTMENT_EXISTS");

    const firstTask = await createTaskData(tokens.supervisorA, {
      title: "Concurrent approval one",
    });
    const secondTask = await createTaskData(tokens.supervisorA, {
      title: "Concurrent approval two",
    });
    const firstEntry = await createManualEntry(
      tokens.staffA1,
      firstTask.assignments[0]!.id,
      new Date(base + 5 * HOUR_MS),
      new Date(base + 6 * HOUR_MS),
    );
    const secondEntry = await createManualEntry(
      tokens.staffA1,
      secondTask.assignments[0]!.id,
      new Date(base + 8 * HOUR_MS),
      new Date(base + 9 * HOUR_MS),
    );

    const firstPending = await requestAdjustment(
      tokens.staffA1,
      firstEntry.id,
      new Date(base + 2 * HOUR_MS),
      new Date(base + 3 * HOUR_MS),
      "Concurrent approval request one",
    );
    const secondPending = await requestAdjustment(
      tokens.staffA1,
      secondEntry.id,
      new Date(base + 2 * HOUR_MS + 30 * MINUTE_MS),
      new Date(base + 3 * HOUR_MS + 30 * MINUTE_MS),
      "Concurrent approval request two",
    );
    expect(firstPending.status).toBe(201);
    expect(secondPending.status).toBe(201);

    const [approveFirst, approveSecond] = await Promise.all([
      decideAdjustment(
        tokens.supervisorA,
        firstPending.body.data.id as string,
        "approved",
      ),
      decideAdjustment(
        tokens.supervisorA,
        secondPending.body.data.id as string,
        "approved",
      ),
    ]);
    expect([approveFirst.status, approveSecond.status].sort()).toEqual([
      200, 409,
    ]);
    const conflict =
      approveFirst.status === 409 ? approveFirst : approveSecond;
    expect(conflict.body.error.code).toBe("TIME_ENTRY_OVERLAP");

  });
});
