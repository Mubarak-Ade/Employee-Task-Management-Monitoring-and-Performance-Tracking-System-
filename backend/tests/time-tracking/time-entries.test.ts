import request from "supertest";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../../src/app/app.js";
import { db, pool } from "../../src/db/index.js";
import {
  departments,
  taskAssignments,
  taskHistory,
  tasks,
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

function listTimeEntries(
  token: string,
  assignmentId: string,
  query = "",
) {
  return request(app)
    .get(
      `/api/v1/assignments/${assignmentId}/time-entries${query ? `?${query}` : ""}`,
    )
    .set("Authorization", bearer(token));
}

function createManualEntry(
  token: string,
  assignmentId: string,
  startedAt: Date,
  endedAt: Date,
) {
  return request(app)
    .post(`/api/v1/assignments/${assignmentId}/time-entries`)
    .set("Authorization", bearer(token))
    .send({
      startedAt: startedAt.toISOString(),
      endedAt: endedAt.toISOString(),
    });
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
    email: "time-entries-superadmin@example.com",
    role: "super_admin",
    departmentId: null,
  });
  supervisorA = await createTestUser({
    passwordHash,
    firstName: "Supervisor",
    lastName: "Alpha",
    email: "time-entries-supervisor-a@example.com",
    role: "supervisor",
    departmentId: deptA.id,
  });
  supervisorB = await createTestUser({
    passwordHash,
    firstName: "Supervisor",
    lastName: "Bravo",
    email: "time-entries-supervisor-b@example.com",
    role: "supervisor",
    departmentId: deptB.id,
  });
  staffA1 = await createTestUser({
    passwordHash,
    firstName: "Staff",
    lastName: "Alpha One",
    email: "time-entries-staff-a1@example.com",
    role: "staff",
    departmentId: deptA.id,
  });
  staffA2 = await createTestUser({
    passwordHash,
    firstName: "Staff",
    lastName: "Alpha Two",
    email: "time-entries-staff-a2@example.com",
    role: "staff",
    departmentId: deptA.id,
  });
  staffB1 = await createTestUser({
    passwordHash,
    firstName: "Staff",
    lastName: "Bravo One",
    email: "time-entries-staff-b1@example.com",
    role: "staff",
    departmentId: deptB.id,
  });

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
    "TRUNCATE TABLE time_adjustments, time_entries, reassignment_requests, task_history, task_assignments, tasks RESTART IDENTITY CASCADE",
  );
});

afterAll(async () => {
  await truncateOrganizationTables();
  await pool.end();
});

describe("time entries", () => {
  it("creates manual entries, returns durations and paginated summaries including open timers", async () => {
    const task = await createTaskData(tokens.supervisorA);
    const assignmentId = task.assignments[0]!.id;
    const base = Date.now() - 10 * 60 * 60 * 1000;

    const first = await createManualEntry(
      tokens.staffA1,
      assignmentId,
      new Date(base),
      new Date(base + 60 * 60 * 1000),
    );
    expect(first.status).toBe(201);
    expect(first.body.data).toMatchObject({
      assignmentId,
      employeeId: staffA1.id,
      source: "manual",
      durationSeconds: 3600,
      elapsedSeconds: null,
    });
    expect(first.body.data.startedAt).toBe(new Date(base).toISOString());
    expect(first.body.data.endedAt).toBe(
      new Date(base + 60 * 60 * 1000).toISOString(),
    );

    const second = await createManualEntry(
      tokens.staffA1,
      assignmentId,
      new Date(base + 90 * 60 * 1000),
      new Date(base + 120 * 60 * 1000),
    );
    expect(second.status).toBe(201);

    const third = await createManualEntry(
      tokens.staffA1,
      assignmentId,
      new Date(base + 150 * 60 * 1000),
      new Date(base + 165 * 60 * 1000),
    );
    expect(third.status).toBe(201);

    const started = await request(app)
      .post(`/api/v1/assignments/${assignmentId}/start`)
      .set("Authorization", bearer(tokens.staffA1));
    expect(started.status).toBe(200);

    const pageOne = await listTimeEntries(
      tokens.supervisorA,
      assignmentId,
      "page=1&limit=2",
    );
    expect(pageOne.status).toBe(200);
    expect(pageOne.body.meta.pagination).toEqual({
      page: 1,
      limit: 2,
      total: 4,
      totalPages: 2,
    });
    expect(pageOne.body.data.entries).toHaveLength(2);
    const openEntry = pageOne.body.data.entries.find(
      (entry: { endedAt: string | null }) => entry.endedAt === null,
    );
    expect(openEntry).toMatchObject({
      assignmentId,
      employeeId: staffA1.id,
      source: "timer",
      endedAt: null,
      durationSeconds: null,
    });
    expect(typeof openEntry.elapsedSeconds).toBe("number");
    expect(openEntry.elapsedSeconds).toBeGreaterThanOrEqual(0);
    expect(pageOne.body.data.summary).toMatchObject({
      totalEntries: 4,
      closedEntries: 3,
      openEntries: 1,
      totalClosedDurationSeconds: 6300,
    });
    expect(pageOne.body.data.summary.totalDurationSeconds).toBe(
      pageOne.body.data.summary.totalClosedDurationSeconds +
        pageOne.body.data.summary.totalOpenElapsedSeconds,
    );

    const pageTwo = await listTimeEntries(
      tokens.staffA1,
      assignmentId,
      "page=2&limit=2",
    );
    expect(pageTwo.status).toBe(200);
    expect(pageTwo.body.meta.pagination).toEqual({
      page: 2,
      limit: 2,
      total: 4,
      totalPages: 2,
    });
    expect(pageTwo.body.data.entries).toHaveLength(2);
    expect(
      pageTwo.body.data.entries.map(
        (entry: { durationSeconds: number }) => entry.durationSeconds,
      ),
    ).toEqual([1800, 3600]);
    expect(pageTwo.body.data.summary.totalEntries).toBe(4);
    expect(pageTwo.body.data.summary.totalClosedDurationSeconds).toBe(6300);

    const history = await db
      .select()
      .from(taskHistory)
      .where(eq(taskHistory.taskId, task.id));
    const added = history.filter(
      (entry) => entry.action === "time_entry_added",
    );
    expect(added).toHaveLength(3);
    expect(added[0]).toMatchObject({
      assignmentId,
      actorId: staffA1.id,
      previousValues: null,
    });
    expect(added[0]!.newValues).toEqual(
      expect.objectContaining({
        assignmentId,
        employeeId: staffA1.id,
        source: "manual",
        startedAt: expect.any(String),
        endedAt: expect.any(String),
      }),
    );
  });

  it("validates manual intervals and rejects overlaps across all assignments and open timers", async () => {
    const firstTask = await createTaskData(tokens.supervisorA, {
      title: "First task",
    });
    const secondTask = await createTaskData(tokens.supervisorA, {
      title: "Second task",
    });
    const firstAssignmentId = firstTask.assignments[0]!.id;
    const secondAssignmentId = secondTask.assignments[0]!.id;
    const base = Date.now() - 8 * 60 * 60 * 1000;

    const equal = await createManualEntry(
      tokens.staffA1,
      firstAssignmentId,
      new Date(base),
      new Date(base),
    );
    expect(equal.status).toBe(400);
    expect(equal.body.error.code).toBe("TIME_ENTRY_INVALID_INTERVAL");

    const reversed = await createManualEntry(
      tokens.staffA1,
      firstAssignmentId,
      new Date(base + 60_000),
      new Date(base),
    );
    expect(reversed.status).toBe(400);
    expect(reversed.body.error.code).toBe("TIME_ENTRY_INVALID_INTERVAL");

    const future = await createManualEntry(
      tokens.staffA1,
      firstAssignmentId,
      new Date(Date.now() - 60 * 60 * 1000),
      new Date(Date.now() + 60 * 60 * 1000),
    );
    expect(future.status).toBe(400);
    expect(future.body.error.code).toBe("TIME_ENTRY_INVALID_INTERVAL");

    const invalidDate = await request(app)
      .post(`/api/v1/assignments/${firstAssignmentId}/time-entries`)
      .set("Authorization", bearer(tokens.staffA1))
      .send({ startedAt: "not-a-date", endedAt: new Date().toISOString() });
    expect(invalidDate.status).toBe(400);
    expect(invalidDate.body.error.code).toBe("VALIDATION_ERROR");

    const missingFields = await request(app)
      .post(`/api/v1/assignments/${firstAssignmentId}/time-entries`)
      .set("Authorization", bearer(tokens.staffA1))
      .send({ startedAt: new Date(base).toISOString() });
    expect(missingFields.status).toBe(400);
    expect(missingFields.body.error.code).toBe("VALIDATION_ERROR");

    const created = await createManualEntry(
      tokens.staffA1,
      firstAssignmentId,
      new Date(base),
      new Date(base + 60 * 60 * 1000),
    );
    expect(created.status).toBe(201);

    const overlapSameAssignment = await createManualEntry(
      tokens.staffA1,
      firstAssignmentId,
      new Date(base + 30 * 60 * 1000),
      new Date(base + 90 * 60 * 1000),
    );
    expect(overlapSameAssignment.status).toBe(409);
    expect(overlapSameAssignment.body.error.code).toBe("TIME_ENTRY_OVERLAP");

    const overlapOtherAssignment = await createManualEntry(
      tokens.staffA1,
      secondAssignmentId,
      new Date(base + 45 * 60 * 1000),
      new Date(base + 120 * 60 * 1000),
    );
    expect(overlapOtherAssignment.status).toBe(409);
    expect(overlapOtherAssignment.body.error.code).toBe(
      "TIME_ENTRY_OVERLAP",
    );

    const adjacent = await createManualEntry(
      tokens.staffA1,
      secondAssignmentId,
      new Date(base + 60 * 60 * 1000),
      new Date(base + 120 * 60 * 1000),
    );
    expect(adjacent.status).toBe(201);

    await db.insert(timeEntries).values({
      assignmentId: firstAssignmentId,
      employeeId: staffA1.id,
      startedAt: new Date(Date.now() - 30 * 60 * 1000),
      endedAt: null,
      source: "timer",
    });

    const overlapsOpenTimer = await createManualEntry(
      tokens.staffA1,
      firstAssignmentId,
      new Date(Date.now() - 20 * 60 * 1000),
      new Date(Date.now() - 10 * 60 * 1000),
    );
    expect(overlapsOpenTimer.status).toBe(409);
    expect(overlapsOpenTimer.body.error.code).toBe("TIME_ENTRY_OVERLAP");
  });

  it("serializes concurrent overlapping manual entries for the same employee", async () => {
    const firstTask = await createTaskData(tokens.supervisorA, {
      title: "Concurrent first task",
    });
    const secondTask = await createTaskData(tokens.supervisorA, {
      title: "Concurrent second task",
    });
    const base = Date.now() - 5 * 60 * 60 * 1000;

    const [first, second] = await Promise.all([
      createManualEntry(
        tokens.staffA1,
        firstTask.assignments[0]!.id,
        new Date(base),
        new Date(base + 60 * 60 * 1000),
      ),
      createManualEntry(
        tokens.staffA1,
        secondTask.assignments[0]!.id,
        new Date(base + 30 * 60 * 1000),
        new Date(base + 90 * 60 * 1000),
      ),
    ]);

    expect([first.status, second.status].sort()).toEqual([201, 409]);
    const rejected = first.status === 409 ? first : second;
    expect(rejected.body.error.code).toBe("TIME_ENTRY_OVERLAP");

    const entries = await db
      .select()
      .from(timeEntries)
      .where(eq(timeEntries.employeeId, staffA1.id));
    expect(entries).toHaveLength(1);
  });

  it("enforces authentication, view scoping, ownership, validation and task/assignment state", async () => {
    const task = await createTaskData(tokens.supervisorA, {
      assignments: [
        { employeeId: staffA1.id, responsibilityTitle: "Draft documents" },
        { employeeId: staffA2.id, responsibilityTitle: "Verify documents" },
      ],
    });
    const firstAssignmentId = task.assignments.find(
      (assignment) => assignment.employeeId === staffA1.id,
    )!.id;
    const base = Date.now() - 2 * 60 * 60 * 1000;

    const unauthenticatedList = await request(app).get(
      `/api/v1/assignments/${firstAssignmentId}/time-entries`,
    );
    expect(unauthenticatedList.status).toBe(401);

    const unauthenticatedCreate = await request(app)
      .post(`/api/v1/assignments/${firstAssignmentId}/time-entries`)
      .send({
        startedAt: new Date(base).toISOString(),
        endedAt: new Date(base + 60_000).toISOString(),
      });
    expect(unauthenticatedCreate.status).toBe(401);

    const ownerList = await listTimeEntries(
      tokens.staffA1,
      firstAssignmentId,
    );
    expect(ownerList.status).toBe(200);
    expect(ownerList.body.data.entries).toEqual([]);
    expect(ownerList.body.data.summary).toEqual({
      totalEntries: 0,
      closedEntries: 0,
      openEntries: 0,
      totalClosedDurationSeconds: 0,
      totalOpenElapsedSeconds: 0,
      totalDurationSeconds: 0,
    });

    expect(
      (await listTimeEntries(tokens.supervisorA, firstAssignmentId)).status,
    ).toBe(200);
    expect(
      (await listTimeEntries(tokens.superAdmin, firstAssignmentId)).status,
    ).toBe(200);

    const otherStaffView = await listTimeEntries(
      tokens.staffA2,
      firstAssignmentId,
    );
    expect(otherStaffView.status).toBe(403);

    const otherSupervisorView = await listTimeEntries(
      tokens.supervisorB,
      firstAssignmentId,
    );
    expect(otherSupervisorView.status).toBe(403);

    const supervisorCreate = await createManualEntry(
      tokens.supervisorA,
      firstAssignmentId,
      new Date(base),
      new Date(base + 60_000),
    );
    expect(supervisorCreate.status).toBe(403);

    const superAdminCreate = await createManualEntry(
      tokens.superAdmin,
      firstAssignmentId,
      new Date(base),
      new Date(base + 60_000),
    );
    expect(superAdminCreate.status).toBe(403);

    const otherStaffCreate = await createManualEntry(
      tokens.staffA2,
      firstAssignmentId,
      new Date(base),
      new Date(base + 60_000),
    );
    expect(otherStaffCreate.status).toBe(403);

    const unknownList = await listTimeEntries(
      tokens.staffA1,
      "00000000-0000-4000-8000-000000000000",
    );
    expect(unknownList.status).toBe(404);
    expect(unknownList.body.error.code).toBe("ASSIGNMENT_NOT_FOUND");

    const unknownCreate = await createManualEntry(
      tokens.staffA1,
      "00000000-0000-4000-8000-000000000000",
      new Date(base),
      new Date(base + 60_000),
    );
    expect(unknownCreate.status).toBe(404);
    expect(unknownCreate.body.error.code).toBe("ASSIGNMENT_NOT_FOUND");

    const invalidId = await listTimeEntries(tokens.staffA1, "not-a-uuid");
    expect(invalidId.status).toBe(400);
    expect(invalidId.body.error.code).toBe("VALIDATION_ERROR");

    const invalidPagination = await listTimeEntries(
      tokens.staffA1,
      firstAssignmentId,
      "page=0&limit=101",
    );
    expect(invalidPagination.status).toBe(400);
    expect(invalidPagination.body.error.code).toBe("VALIDATION_ERROR");

    await request(app)
      .post(`/api/v1/tasks/${task.id}/cancel`)
      .set("Authorization", bearer(tokens.supervisorA))
      .send({ reason: "No longer required" })
      .expect(200);

    const cancelledTaskCreate = await createManualEntry(
      tokens.staffA1,
      firstAssignmentId,
      new Date(base),
      new Date(base + 60_000),
    );
    expect(cancelledTaskCreate.status).toBe(409);
    expect(cancelledTaskCreate.body.error.code).toBe("TASK_NOT_ACTIVE");

    const cancelledTaskList = await listTimeEntries(
      tokens.staffA1,
      firstAssignmentId,
    );
    expect(cancelledTaskList.status).toBe(200);

    const activeTask = await createTaskData(tokens.supervisorA, {
      title: "Assignment cancellation task",
      assignments: [
        { employeeId: staffA1.id, responsibilityTitle: "Draft documents" },
        { employeeId: staffA2.id, responsibilityTitle: "Verify documents" },
      ],
    });
    const cancellableAssignmentId = activeTask.assignments.find(
      (assignment) => assignment.employeeId === staffA1.id,
    )!.id;
    const activeSecondAssignmentId = activeTask.assignments.find(
      (assignment) => assignment.employeeId === staffA2.id,
    )!.id;
    expect(
      (
        await request(app)
          .post(`/api/v1/assignments/${cancellableAssignmentId}/cancel`)
          .set("Authorization", bearer(tokens.supervisorA))
          .send({ reason: "Assignment no longer required" })
      ).status,
    ).toBe(200);

    const cancelledAssignmentCreate = await createManualEntry(
      tokens.staffA1,
      cancellableAssignmentId,
      new Date(base),
      new Date(base + 60_000),
    );
    expect(cancelledAssignmentCreate.status).toBe(409);
    expect(cancelledAssignmentCreate.body.error.code).toBe(
      "ASSIGNMENT_NOT_ACTIVE",
    );

    await db
      .update(taskAssignments)
      .set({ status: "completed" })
      .where(eq(taskAssignments.id, activeSecondAssignmentId));

    const completedAssignmentCreate = await createManualEntry(
      tokens.staffA2,
      activeSecondAssignmentId,
      new Date(base),
      new Date(base + 60_000),
    );
    expect(completedAssignmentCreate.status).toBe(409);
    expect(completedAssignmentCreate.body.error.code).toBe(
      "ASSIGNMENT_NOT_ACTIVE",
    );
  });

  it("closes open timers on reassignment/cancellation and keeps entries on the old assignment", async () => {
    const task = await createTaskData(tokens.supervisorA);
    const oldAssignmentId = task.assignments[0]!.id;
    const base = Date.now() - 120 * 60 * 1000;

    expect(
      (
        await createManualEntry(
          tokens.staffA1,
          oldAssignmentId,
          new Date(base),
          new Date(base + 30 * 60 * 1000),
        )
      ).status,
    ).toBe(201);
    expect(
      (
        await request(app)
          .post(`/api/v1/assignments/${oldAssignmentId}/start`)
          .set("Authorization", bearer(tokens.staffA1))
      ).status,
    ).toBe(200);

    const reassigned = await request(app)
      .post(`/api/v1/assignments/${oldAssignmentId}/reassign`)
      .set("Authorization", bearer(tokens.supervisorA))
      .send({
        employeeId: staffB1.id,
        reason: "Handed over to another employee",
      });
    expect(reassigned.status).toBe(201);
    const newAssignmentId = reassigned.body.data.id as string;

    const oldEntries = await db
      .select()
      .from(timeEntries)
      .where(eq(timeEntries.assignmentId, oldAssignmentId));
    expect(oldEntries).toHaveLength(2);
    expect(
      oldEntries.filter((entry) => entry.source === "manual"),
    ).toHaveLength(1);
    const oldTimer = oldEntries.find((entry) => entry.source === "timer");
    expect(oldTimer?.endedAt).not.toBeNull();

    const oldAssignmentList = await listTimeEntries(
      tokens.supervisorA,
      oldAssignmentId,
    );
    expect(oldAssignmentList.status).toBe(200);
    expect(oldAssignmentList.body.data.summary.openEntries).toBe(0);
    expect(oldAssignmentList.body.data.summary.closedEntries).toBe(2);
    expect(
      oldAssignmentList.body.data.summary.totalClosedDurationSeconds,
    ).toBeGreaterThanOrEqual(1800);

    const newAssignmentList = await listTimeEntries(
      tokens.staffB1,
      newAssignmentId,
    );
    expect(newAssignmentList.status).toBe(200);
    expect(newAssignmentList.body.data.entries).toEqual([]);
    expect(newAssignmentList.body.data.summary.totalEntries).toBe(0);

    const cancelTask = await createTaskData(tokens.supervisorA, {
      title: "Task to cancel",
    });
    const cancelAssignmentId = cancelTask.assignments[0]!.id;
    expect(
      (
        await request(app)
          .post(`/api/v1/assignments/${cancelAssignmentId}/start`)
          .set("Authorization", bearer(tokens.staffA1))
      ).status,
    ).toBe(200);

    expect(
      (
        await request(app)
          .post(`/api/v1/tasks/${cancelTask.id}/cancel`)
          .set("Authorization", bearer(tokens.supervisorA))
          .send({ reason: "Task cancelled" })
      ).status,
    ).toBe(200);

    const cancelledEntries = await db
      .select()
      .from(timeEntries)
      .where(eq(timeEntries.assignmentId, cancelAssignmentId));
    expect(cancelledEntries).toHaveLength(1);
    expect(cancelledEntries[0]!.endedAt).not.toBeNull();
  });
});
