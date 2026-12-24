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
      progressPercent: number;
      startedAt: string | null;
    }>;
  };
}

function executeAssignment(
  token: string,
  assignmentId: string,
  action: "start" | "pause" | "resume",
) {
  return request(app)
    .post(`/api/v1/assignments/${assignmentId}/${action}`)
    .set("Authorization", bearer(token));
}

function updateProgress(
  token: string,
  assignmentId: string,
  body: Record<string, unknown>,
) {
  return request(app)
    .patch(`/api/v1/assignments/${assignmentId}/progress`)
    .set("Authorization", bearer(token))
    .send(body);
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
    email: "execution-superadmin@example.com",
    role: "super_admin",
    departmentId: null,
  });
  supervisorA = await createTestUser({
    passwordHash,
    firstName: "Supervisor",
    lastName: "Alpha",
    email: "execution-supervisor-a@example.com",
    role: "supervisor",
    departmentId: deptA.id,
  });
  supervisorB = await createTestUser({
    passwordHash,
    firstName: "Supervisor",
    lastName: "Bravo",
    email: "execution-supervisor-b@example.com",
    role: "supervisor",
    departmentId: deptB.id,
  });
  staffA1 = await createTestUser({
    passwordHash,
    firstName: "Staff",
    lastName: "Alpha One",
    email: "execution-staff-a1@example.com",
    role: "staff",
    departmentId: deptA.id,
  });
  staffA2 = await createTestUser({
    passwordHash,
    firstName: "Staff",
    lastName: "Alpha Two",
    email: "execution-staff-a2@example.com",
    role: "staff",
    departmentId: deptA.id,
  });
  staffB1 = await createTestUser({
    passwordHash,
    firstName: "Staff",
    lastName: "Bravo One",
    email: "execution-staff-b1@example.com",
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

describe("assignment execution lifecycle", () => {
  it("starts, updates progress, pauses, resumes and records timers and history", async () => {
    const task = await createTaskData(tokens.supervisorA);
    const assignmentId = task.assignments[0]!.id;

    const beforeStart = Date.now();
    const started = await executeAssignment(
      tokens.staffA1,
      assignmentId,
      "start",
    );
    const afterStart = Date.now();

    expect(started.status).toBe(200);
    expect(started.body.data).toMatchObject({
      id: assignmentId,
      status: "in_progress",
      progressPercent: 0,
      employeeId: staffA1.id,
    });
    expect(started.body.data.startedAt).toEqual(expect.any(String));

    const firstTaskState = (
      await db.select().from(tasks).where(eq(tasks.id, task.id))
    )[0]!;
    expect(firstTaskState.startedAt).toBeInstanceOf(Date);
    const taskStartedAt = firstTaskState.startedAt!.getTime();
    expect(taskStartedAt).toBeGreaterThanOrEqual(beforeStart - 1000);
    expect(taskStartedAt).toBeLessThanOrEqual(afterStart + 1000);

    const progress = await updateProgress(tokens.staffA1, assignmentId, {
      progressPercent: 40,
      note: "Documents drafted",
    });
    expect(progress.status).toBe(200);
    expect(progress.body.data.progressPercent).toBe(40);
    expect(progress.body.data.status).toBe("in_progress");

    const taskDetail = await request(app)
      .get(`/api/v1/tasks/${task.id}`)
      .set("Authorization", bearer(tokens.supervisorA));
    expect(taskDetail.status).toBe(200);
    expect(taskDetail.body.data.assignments[0].progressPercent).toBe(40);

    const taskList = await request(app)
      .get("/api/v1/tasks")
      .set("Authorization", bearer(tokens.supervisorA));
    expect(taskList.status).toBe(200);
    expect(taskList.body.data[0].assignments[0].progressPercent).toBe(40);

    const paused = await executeAssignment(
      tokens.staffA1,
      assignmentId,
      "pause",
    );
    expect(paused.status).toBe(200);
    expect(paused.body.data.status).toBe("paused");

    const resumed = await executeAssignment(
      tokens.staffA1,
      assignmentId,
      "resume",
    );
    expect(resumed.status).toBe(200);
    expect(resumed.body.data.status).toBe("in_progress");

    const secondTaskState = (
      await db.select().from(tasks).where(eq(tasks.id, task.id))
    )[0]!;
    expect(secondTaskState.startedAt?.getTime()).toBe(taskStartedAt);

    const timers = await db
      .select()
      .from(timeEntries)
      .where(eq(timeEntries.assignmentId, assignmentId));
    expect(timers).toHaveLength(2);
    const closedTimer = timers.find((timer) => timer.endedAt !== null);
    const openTimer = timers.find((timer) => timer.endedAt === null);
    expect(closedTimer?.source).toBe("timer");
    expect(closedTimer?.employeeId).toBe(staffA1.id);
    expect(closedTimer?.endedAt!.getTime()).toBeGreaterThan(
      closedTimer!.startedAt.getTime(),
    );
    expect(openTimer?.source).toBe("timer");
    expect(openTimer?.endedAt).toBeNull();
    expect(timers.every((timer) => timer.createdAt instanceof Date)).toBe(true);

    const history = await db
      .select()
      .from(taskHistory)
      .where(eq(taskHistory.taskId, task.id));
    const actions = history.map((entry) => entry.action);
    expect(actions.filter((action) => action === "task_started")).toHaveLength(
      1,
    );
    expect(actions).toEqual(
      expect.arrayContaining([
        "assignment_started",
        "assignment_progress_updated",
        "assignment_paused",
        "assignment_resumed",
      ]),
    );

    const startedEntry = history.find(
      (entry) => entry.action === "assignment_started",
    );
    expect(startedEntry).toMatchObject({
      assignmentId,
      actorId: staffA1.id,
      previousValues: expect.objectContaining({ status: "assigned" }),
      newValues: expect.objectContaining({
        status: "in_progress",
        timerId: expect.any(String),
      }),
    });

    const progressEntry = history.find(
      (entry) => entry.action === "assignment_progress_updated",
    );
    expect(progressEntry).toMatchObject({
      assignmentId,
      actorId: staffA1.id,
      previousValues: { progressPercent: 0 },
      newValues: { progressPercent: 40, note: "Documents drafted" },
    });

    const pausedEntry = history.find(
      (entry) => entry.action === "assignment_paused",
    );
    expect(pausedEntry).toMatchObject({
      assignmentId,
      actorId: staffA1.id,
      previousValues: expect.objectContaining({ status: "in_progress" }),
      newValues: expect.objectContaining({
        status: "paused",
        timerId: closedTimer!.id,
      }),
    });

    const resumedEntry = history.find(
      (entry) => entry.action === "assignment_resumed",
    );
    expect(resumedEntry).toMatchObject({
      assignmentId,
      actorId: staffA1.id,
      previousValues: expect.objectContaining({ status: "paused" }),
      newValues: expect.objectContaining({
        status: "in_progress",
        timerId: openTimer!.id,
      }),
    });
  });

  it("enforces authentication, role, ownership, transitions and input validation", async () => {
    const task = await createTaskData(tokens.supervisorA, {
      assignments: [
        { employeeId: staffA1.id, responsibilityTitle: "Draft documents" },
        { employeeId: staffA2.id, responsibilityTitle: "Verify documents" },
      ],
    });
    const assignmentId = task.assignments[0]!.id;

    const unauthenticated = await request(app).post(
      `/api/v1/assignments/${assignmentId}/start`,
    );
    expect(unauthenticated.status).toBe(401);

    const supervisorAttempt = await executeAssignment(
      tokens.supervisorA,
      assignmentId,
      "start",
    );
    expect(supervisorAttempt.status).toBe(403);

    const superAdminAttempt = await executeAssignment(
      tokens.superAdmin,
      assignmentId,
      "start",
    );
    expect(superAdminAttempt.status).toBe(403);

    const otherStaffAttempt = await executeAssignment(
      tokens.staffA2,
      assignmentId,
      "start",
    );
    expect(otherStaffAttempt.status).toBe(403);
    expect(otherStaffAttempt.body.error.code).toBe("FORBIDDEN");

    const pauseEarly = await executeAssignment(
      tokens.staffA1,
      assignmentId,
      "pause",
    );
    expect(pauseEarly.status).toBe(409);
    expect(pauseEarly.body.error.code).toBe("INVALID_ASSIGNMENT_TRANSITION");

    const resumeEarly = await executeAssignment(
      tokens.staffA1,
      assignmentId,
      "resume",
    );
    expect(resumeEarly.status).toBe(409);
    expect(resumeEarly.body.error.code).toBe("INVALID_ASSIGNMENT_TRANSITION");

    const progressEarly = await updateProgress(tokens.staffA1, assignmentId, {
      progressPercent: 25,
    });
    expect(progressEarly.status).toBe(409);
    expect(progressEarly.body.error.code).toBe("INVALID_ASSIGNMENT_TRANSITION");

    const progressByWrongStaff = await updateProgress(
      tokens.staffA2,
      assignmentId,
      { progressPercent: 25 },
    );
    expect(progressByWrongStaff.status).toBe(403);

    const progressBySupervisor = await updateProgress(
      tokens.supervisorA,
      assignmentId,
      { progressPercent: 25 },
    );
    expect(progressBySupervisor.status).toBe(403);

    const started = await executeAssignment(
      tokens.staffA1,
      assignmentId,
      "start",
    );
    expect(started.status).toBe(200);

    const startAgain = await executeAssignment(
      tokens.staffA1,
      assignmentId,
      "start",
    );
    expect(startAgain.status).toBe(409);
    expect(startAgain.body.error.code).toBe("INVALID_ASSIGNMENT_TRANSITION");

    for (const body of [
      { progressPercent: 101 },
      { progressPercent: -1 },
      { progressPercent: 12.5 },
      { progressPercent: 50, note: "x".repeat(2001) },
      {},
    ]) {
      const invalid = await updateProgress(
        tokens.staffA1,
        assignmentId,
        body,
      );
      expect(invalid.status).toBe(400);
      expect(invalid.body.error.code).toBe("VALIDATION_ERROR");
    }

    const unknown = await executeAssignment(
      tokens.staffA1,
      "00000000-0000-4000-8000-000000000000",
      "start",
    );
    expect(unknown.status).toBe(404);
    expect(unknown.body.error.code).toBe("ASSIGNMENT_NOT_FOUND");

    const invalidId = await executeAssignment(
      tokens.staffA1,
      "not-a-uuid",
      "start",
    );
    expect(invalidId.status).toBe(400);
    expect(invalidId.body.error.code).toBe("VALIDATION_ERROR");
  });

  it("rejects execution and progress after the task is cancelled", async () => {
    const task = await createTaskData(tokens.supervisorA);
    const assignmentId = task.assignments[0]!.id;

    const cancel = await request(app)
      .post(`/api/v1/tasks/${task.id}/cancel`)
      .set("Authorization", bearer(tokens.supervisorA))
      .send({ reason: "Task no longer needed" });
    expect(cancel.status).toBe(200);

    const start = await executeAssignment(
      tokens.staffA1,
      assignmentId,
      "start",
    );
    expect(start.status).toBe(409);
    expect(start.body.error.code).toBe("TASK_NOT_ACTIVE");

    const progress = await updateProgress(tokens.staffA1, assignmentId, {
      progressPercent: 10,
    });
    expect(progress.status).toBe(409);
    expect(progress.body.error.code).toBe("TASK_NOT_ACTIVE");
  });

  it("enforces a single open timer per employee across assignments", async () => {
    const firstTask = await createTaskData(tokens.supervisorA, {
      title: "First task",
    });
    const secondTask = await createTaskData(tokens.supervisorA, {
      title: "Second task",
    });
    const firstAssignmentId = firstTask.assignments[0]!.id;
    const secondAssignmentId = secondTask.assignments[0]!.id;

    const firstStart = await executeAssignment(
      tokens.staffA1,
      firstAssignmentId,
      "start",
    );
    expect(firstStart.status).toBe(200);

    const conflict = await executeAssignment(
      tokens.staffA1,
      secondAssignmentId,
      "start",
    );
    expect(conflict.status).toBe(409);
    expect(conflict.body.error.code).toBe("ACTIVE_TIMER_EXISTS");

    const secondAfterConflict = (
      await db
        .select()
        .from(taskAssignments)
        .where(eq(taskAssignments.id, secondAssignmentId))
    )[0]!;
    expect(secondAfterConflict.status).toBe("assigned");

    const openAfterConflict = await db
      .select()
      .from(timeEntries)
      .where(eq(timeEntries.employeeId, staffA1.id));
    expect(openAfterConflict).toHaveLength(1);
    expect(openAfterConflict[0]!.assignmentId).toBe(firstAssignmentId);

    const pauseFirst = await executeAssignment(
      tokens.staffA1,
      firstAssignmentId,
      "pause",
    );
    expect(pauseFirst.status).toBe(200);

    const secondStart = await executeAssignment(
      tokens.staffA1,
      secondAssignmentId,
      "start",
    );
    expect(secondStart.status).toBe(200);

    const allTimers = await db
      .select()
      .from(timeEntries)
      .where(eq(timeEntries.employeeId, staffA1.id));
    expect(allTimers).toHaveLength(2);
    expect(allTimers.filter((timer) => timer.endedAt === null)).toHaveLength(
      1,
    );
  });

  it("auto-closes open timers when assignments are cancelled, reassigned or the task is cancelled", async () => {
    const cancelTaskData = await createTaskData(tokens.supervisorA, {
      title: "Cancel assignment task",
    });
    const cancelAssignmentId = cancelTaskData.assignments[0]!.id;
    expect(
      (
        await executeAssignment(
          tokens.staffA1,
          cancelAssignmentId,
          "start",
        )
      ).status,
    ).toBe(200);

    const cancelAssignmentResponse = await request(app)
      .post(`/api/v1/assignments/${cancelAssignmentId}/cancel`)
      .set("Authorization", bearer(tokens.supervisorA))
      .send({ reason: "No longer required" });
    expect(cancelAssignmentResponse.status).toBe(200);

    const cancelledTimers = await db
      .select()
      .from(timeEntries)
      .where(eq(timeEntries.assignmentId, cancelAssignmentId));
    expect(cancelledTimers).toHaveLength(1);
    expect(cancelledTimers[0]!.endedAt).not.toBeNull();

    const reassignTaskData = await createTaskData(tokens.supervisorA, {
      title: "Reassign assignment task",
    });
    const reassignAssignmentId = reassignTaskData.assignments[0]!.id;
    expect(
      (
        await executeAssignment(
          tokens.staffA1,
          reassignAssignmentId,
          "start",
        )
      ).status,
    ).toBe(200);

    const reassignResponse = await request(app)
      .post(`/api/v1/assignments/${reassignAssignmentId}/reassign`)
      .set("Authorization", bearer(tokens.supervisorA))
      .send({
        employeeId: staffB1.id,
        reason: "Reassigned to another employee",
      });
    expect(reassignResponse.status).toBe(201);
    expect(reassignResponse.body.data.status).toBe("assigned");
    expect(reassignResponse.body.data.progressPercent).toBe(0);

    const reassignedTimers = await db
      .select()
      .from(timeEntries)
      .where(eq(timeEntries.assignmentId, reassignAssignmentId));
    expect(reassignedTimers).toHaveLength(1);
    expect(reassignedTimers[0]!.endedAt).not.toBeNull();

    const taskCancelData = await createTaskData(tokens.supervisorA, {
      title: "Cancel task",
      assignments: [
        { employeeId: staffA1.id, responsibilityTitle: "Draft documents" },
        { employeeId: staffA2.id, responsibilityTitle: "Verify documents" },
      ],
    });
    const firstAssignmentId = taskCancelData.assignments.find(
      (assignment) => assignment.employeeId === staffA1.id,
    )!.id;
    const secondAssignmentId = taskCancelData.assignments.find(
      (assignment) => assignment.employeeId === staffA2.id,
    )!.id;
    expect(
      (await executeAssignment(tokens.staffA1, firstAssignmentId, "start"))
        .status,
    ).toBe(200);
    expect(
      (await executeAssignment(tokens.staffA2, secondAssignmentId, "start"))
        .status,
    ).toBe(200);

    const cancelTaskResponse = await request(app)
      .post(`/api/v1/tasks/${taskCancelData.id}/cancel`)
      .set("Authorization", bearer(tokens.supervisorA))
      .send({ reason: "Task cancelled" });
    expect(cancelTaskResponse.status).toBe(200);

    const taskTimers = await db
      .select()
      .from(timeEntries)
      .where(eq(timeEntries.employeeId, staffA1.id));
    const matching = taskTimers.filter(
      (timer) => timer.assignmentId === firstAssignmentId,
    );
    expect(matching).toHaveLength(1);
    expect(matching[0]!.endedAt).not.toBeNull();

    const secondTimers = await db
      .select()
      .from(timeEntries)
      .where(eq(timeEntries.employeeId, staffA2.id));
    expect(secondTimers).toHaveLength(1);
    expect(secondTimers[0]!.endedAt).not.toBeNull();
  });
});
