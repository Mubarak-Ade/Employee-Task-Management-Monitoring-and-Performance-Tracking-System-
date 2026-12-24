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
let inactiveStaff: typeof users.$inferSelect;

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

function createTask(token: string, overrides: Record<string, unknown> = {}) {
  return request(app)
    .post("/api/v1/tasks")
    .set("Authorization", bearer(token))
    .send(taskPayload(overrides));
}

async function createTaskData(
  token: string,
  overrides: Record<string, unknown> = {},
) {
  const response = await createTask(token, overrides);
  expect(response.status).toBe(201);
  return response.body.data as {
    id: string;
    assignments: Array<{
      id: string;
      employeeId: string;
      status: string;
      assignmentType: string;
      responsibilityTitle: string | null;
      responsibilityDescription: string | null;
    }>;
  };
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
    email: "superadmin@example.com",
    role: "super_admin",
    departmentId: null,
  });
  supervisorA = await createTestUser({
    passwordHash,
    firstName: "Supervisor",
    lastName: "Alpha",
    email: "supervisor-a@example.com",
    role: "supervisor",
    departmentId: deptA.id,
  });
  supervisorB = await createTestUser({
    passwordHash,
    firstName: "Supervisor",
    lastName: "Bravo",
    email: "supervisor-b@example.com",
    role: "supervisor",
    departmentId: deptB.id,
  });
  staffA1 = await createTestUser({
    passwordHash,
    firstName: "Staff",
    lastName: "Alpha One",
    email: "staff-a1@example.com",
    role: "staff",
    departmentId: deptA.id,
  });
  staffA2 = await createTestUser({
    passwordHash,
    firstName: "Staff",
    lastName: "Alpha Two",
    email: "staff-a2@example.com",
    role: "staff",
    departmentId: deptA.id,
  });
  staffB1 = await createTestUser({
    passwordHash,
    firstName: "Staff",
    lastName: "Bravo One",
    email: "staff-b1@example.com",
    role: "staff",
    departmentId: deptB.id,
  });
  inactiveStaff = await createTestUser({
    passwordHash,
    firstName: "Inactive",
    lastName: "Staff",
    email: "inactive-staff@example.com",
    role: "staff",
    departmentId: deptA.id,
    isActive: false,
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
    "TRUNCATE TABLE reassignment_requests, task_history, task_assignments, tasks RESTART IDENTITY CASCADE",
  );
});

afterAll(async () => {
  await truncateOrganizationTables();
  await pool.end();
});

describe("POST /api/v1/tasks/:id/assignments", () => {
  it("allows the creating supervisor to add assignments to an active task", async () => {
    const task = await createTaskData(tokens.supervisorA);

    const response = await request(app)
      .post(`/api/v1/tasks/${task.id}/assignments`)
      .set("Authorization", bearer(tokens.supervisorA))
      .send({
        assignments: [
          {
            employeeId: staffA2.id,
            responsibilityTitle: "Second duty",
            responsibilityDescription: "Verify invoices",
          },
          { employeeId: staffB1.id, responsibilityTitle: "Cross-department duty" },
        ],
      });

    expect(response.status).toBe(201);
    expect(response.body.success).toBe(true);
    expect(response.body.data).toHaveLength(2);
    expect(response.body.data).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          employeeId: staffA2.id,
          assignedBy: supervisorA.id,
          assignmentType: "individual",
          status: "assigned",
          responsibilityTitle: "Second duty",
          responsibilityDescription: "Verify invoices",
          employee: expect.objectContaining({
            id: staffA2.id,
            email: staffA2.email,
          }),
        }),
        expect.objectContaining({
          employeeId: staffB1.id,
          assignmentType: "individual",
          status: "assigned",
        }),
      ]),
    );

    const stored = await db.select().from(taskAssignments);
    expect(stored).toHaveLength(3);
    expect(stored.every((row) => row.status === "assigned")).toBe(true);

    const history = await db.select().from(taskHistory);
    expect(
      history.filter((entry) => entry.action === "employee_assigned"),
    ).toHaveLength(3);
  });

  it("derives or requires assignment types for shared and mixed responsibilities", async () => {
    const sharedTask = await createTaskData(tokens.supervisorA, {
      responsibilityMode: "shared",
    });

    const sharedAssignments = await request(app)
      .post(`/api/v1/tasks/${sharedTask.id}/assignments`)
      .set("Authorization", bearer(tokens.supervisorA))
      .send({ assignments: [{ employeeId: staffA2.id }] });
    expect(sharedAssignments.status).toBe(201);
    expect(sharedAssignments.body.data[0].assignmentType).toBe("shared");

    const sharedMismatch = await request(app)
      .post(`/api/v1/tasks/${sharedTask.id}/assignments`)
      .set("Authorization", bearer(tokens.supervisorA))
      .send({
        assignments: [
          { employeeId: staffB1.id, assignmentType: "individual" },
        ],
      });
    expect(sharedMismatch.status).toBe(400);
    expect(sharedMismatch.body.error.code).toBe("INVALID_ASSIGNMENT");

    const mixedTask = await createTaskData(tokens.supervisorA, {
      responsibilityMode: "mixed",
      assignments: [
        { employeeId: staffA1.id, assignmentType: "shared" },
      ],
    });

    const mixedMissingType = await request(app)
      .post(`/api/v1/tasks/${mixedTask.id}/assignments`)
      .set("Authorization", bearer(tokens.supervisorA))
      .send({ assignments: [{ employeeId: staffA2.id }] });
    expect(mixedMissingType.status).toBe(400);
    expect(mixedMissingType.body.error.code).toBe("INVALID_ASSIGNMENT");

    const mixedOk = await request(app)
      .post(`/api/v1/tasks/${mixedTask.id}/assignments`)
      .set("Authorization", bearer(tokens.supervisorA))
      .send({
        assignments: [
          { employeeId: staffA2.id, assignmentType: "individual" },
          { employeeId: staffB1.id, assignmentType: "shared" },
        ],
      });
    expect(mixedOk.status).toBe(201);
    expect(
      mixedOk.body.data.map(
        (assignment: { assignmentType: string }) => assignment.assignmentType,
      ),
    ).toEqual(["individual", "shared"]);
  });

  it("enforces permissions, task ownership, active status and assignee validation", async () => {
    const task = await createTaskData(tokens.supervisorA);
    const url = `/api/v1/tasks/${task.id}/assignments`;
    const body = {
      assignments: [{ employeeId: staffA2.id }],
    };

    const unauthenticated = await request(app).post(url).send(body);
    expect(unauthenticated.status).toBe(401);

    const superAdminAttempt = await request(app)
      .post(url)
      .set("Authorization", bearer(tokens.superAdmin))
      .send(body);
    expect(superAdminAttempt.status).toBe(403);

    const staffAttempt = await request(app)
      .post(url)
      .set("Authorization", bearer(tokens.staffA1))
      .send(body);
    expect(staffAttempt.status).toBe(403);

    const otherSupervisor = await request(app)
      .post(url)
      .set("Authorization", bearer(tokens.supervisorB))
      .send(body);
    expect(otherSupervisor.status).toBe(403);

    const empty = await request(app)
      .post(url)
      .set("Authorization", bearer(tokens.supervisorA))
      .send({ assignments: [] });
    expect(empty.status).toBe(400);
    expect(empty.body.error.code).toBe("VALIDATION_ERROR");

    const unknownTask = await request(app)
      .post("/api/v1/tasks/00000000-0000-4000-8000-000000000000/assignments")
      .set("Authorization", bearer(tokens.supervisorA))
      .send(body);
    expect(unknownTask.status).toBe(404);
    expect(unknownTask.body.error.code).toBe("TASK_NOT_FOUND");

    const invalidTaskId = await request(app)
      .post("/api/v1/tasks/not-a-uuid/assignments")
      .set("Authorization", bearer(tokens.supervisorA))
      .send(body);
    expect(invalidTaskId.status).toBe(400);
    expect(invalidTaskId.body.error.code).toBe("VALIDATION_ERROR");

    const alreadyActive = await request(app)
      .post(url)
      .set("Authorization", bearer(tokens.supervisorA))
      .send({ assignments: [{ employeeId: staffA1.id }] });
    expect(alreadyActive.status).toBe(400);
    expect(alreadyActive.body.error.code).toBe("DUPLICATE_ASSIGNEE");

    const duplicateInPayload = await request(app)
      .post(url)
      .set("Authorization", bearer(tokens.supervisorA))
      .send({
        assignments: [
          { employeeId: staffA2.id },
          { employeeId: staffA2.id },
        ],
      });
    expect(duplicateInPayload.status).toBe(400);
    expect(duplicateInPayload.body.error.code).toBe("DUPLICATE_ASSIGNEE");

    const inactive = await request(app)
      .post(url)
      .set("Authorization", bearer(tokens.supervisorA))
      .send({ assignments: [{ employeeId: inactiveStaff.id }] });
    expect(inactive.status).toBe(400);
    expect(inactive.body.error.code).toBe("INVALID_ASSIGNEE");

    const supervisorAsAssignee = await request(app)
      .post(url)
      .set("Authorization", bearer(tokens.supervisorA))
      .send({ assignments: [{ employeeId: supervisorB.id }] });
    expect(supervisorAsAssignee.status).toBe(400);
    expect(supervisorAsAssignee.body.error.code).toBe("INVALID_ASSIGNEE");

    const unknownEmployee = await request(app)
      .post(url)
      .set("Authorization", bearer(tokens.supervisorA))
      .send({
        assignments: [
          { employeeId: "00000000-0000-4000-8000-000000000000" },
        ],
      });
    expect(unknownEmployee.status).toBe(400);
    expect(unknownEmployee.body.error.code).toBe("INVALID_ASSIGNEE");

    await request(app)
      .post(`/api/v1/tasks/${task.id}/cancel`)
      .set("Authorization", bearer(tokens.supervisorA))
      .send({ reason: "Cancelled before assignment" });

    const inactiveTask = await request(app)
      .post(url)
      .set("Authorization", bearer(tokens.supervisorA))
      .send(body);
    expect(inactiveTask.status).toBe(409);
    expect(inactiveTask.body.error.code).toBe("TASK_NOT_ACTIVE");
  });
});

describe("PATCH /api/v1/assignments/:id", () => {
  it("allows the creating supervisor to update responsibility details and type", async () => {
    const task = await createTaskData(tokens.supervisorA, {
      responsibilityMode: "mixed",
      assignments: [
        {
          employeeId: staffA1.id,
          assignmentType: "shared",
          responsibilityTitle: "Old title",
        },
      ],
    });
    const assignmentId = task.assignments[0]!.id;

    const response = await request(app)
      .patch(`/api/v1/assignments/${assignmentId}`)
      .set("Authorization", bearer(tokens.supervisorA))
      .send({
        responsibilityTitle: "New title",
        responsibilityDescription: "New description",
        assignmentType: "individual",
        reason: "Responsibility scope changed",
      });

    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({
      id: assignmentId,
      responsibilityTitle: "New title",
      responsibilityDescription: "New description",
      assignmentType: "individual",
      status: "assigned",
      progressPercent: 0,
    });

    const historyRows = await db
      .select()
      .from(taskHistory)
      .where(eq(taskHistory.action, "assignment_updated"));
    expect(historyRows).toHaveLength(1);
    expect(historyRows[0]).toMatchObject({
      taskId: task.id,
      assignmentId,
      actorId: supervisorA.id,
      reason: "Responsibility scope changed",
      previousValues: {
        responsibilityTitle: "Old title",
        assignmentType: "shared",
      },
      newValues: {
        responsibilityTitle: "New title",
        responsibilityDescription: "New description",
        assignmentType: "individual",
      },
    });

    const cleared = await request(app)
      .patch(`/api/v1/assignments/${assignmentId}`)
      .set("Authorization", bearer(tokens.supervisorA))
      .send({ responsibilityTitle: null });
    expect(cleared.status).toBe(200);
    expect(cleared.body.data.responsibilityTitle).toBeNull();
  });

  it("rejects unauthorized updates, incompatible types and inactive records", async () => {
    const sharedTask = await createTaskData(tokens.supervisorA, {
      responsibilityMode: "shared",
      assignments: [{ employeeId: staffA1.id, assignmentType: "shared" }],
    });
    const assignmentId = sharedTask.assignments[0]!.id;

    const unauthenticated = await request(app)
      .patch(`/api/v1/assignments/${assignmentId}`)
      .send({ responsibilityTitle: "Nope" });
    expect(unauthenticated.status).toBe(401);

    const staffAttempt = await request(app)
      .patch(`/api/v1/assignments/${assignmentId}`)
      .set("Authorization", bearer(tokens.staffA1))
      .send({ responsibilityTitle: "Nope" });
    expect(staffAttempt.status).toBe(403);

    const superAdminAttempt = await request(app)
      .patch(`/api/v1/assignments/${assignmentId}`)
      .set("Authorization", bearer(tokens.superAdmin))
      .send({ responsibilityTitle: "Nope" });
    expect(superAdminAttempt.status).toBe(403);

    const otherSupervisor = await request(app)
      .patch(`/api/v1/assignments/${assignmentId}`)
      .set("Authorization", bearer(tokens.supervisorB))
      .send({ responsibilityTitle: "Nope" });
    expect(otherSupervisor.status).toBe(403);

    const empty = await request(app)
      .patch(`/api/v1/assignments/${assignmentId}`)
      .set("Authorization", bearer(tokens.supervisorA))
      .send({});
    expect(empty.status).toBe(400);
    expect(empty.body.error.code).toBe("VALIDATION_ERROR");

    const reasonOnly = await request(app)
      .patch(`/api/v1/assignments/${assignmentId}`)
      .set("Authorization", bearer(tokens.supervisorA))
      .send({ reason: "No field" });
    expect(reasonOnly.status).toBe(400);

    const invalidType = await request(app)
      .patch(`/api/v1/assignments/${assignmentId}`)
      .set("Authorization", bearer(tokens.supervisorA))
      .send({ assignmentType: "individual" });
    expect(invalidType.status).toBe(400);
    expect(invalidType.body.error.code).toBe("INVALID_ASSIGNMENT");

    const unknown = await request(app)
      .patch("/api/v1/assignments/00000000-0000-4000-8000-000000000000")
      .set("Authorization", bearer(tokens.supervisorA))
      .send({ responsibilityTitle: "Missing" });
    expect(unknown.status).toBe(404);
    expect(unknown.body.error.code).toBe("ASSIGNMENT_NOT_FOUND");

    const invalidId = await request(app)
      .patch("/api/v1/assignments/not-a-uuid")
      .set("Authorization", bearer(tokens.supervisorA))
      .send({ responsibilityTitle: "Bad id" });
    expect(invalidId.status).toBe(400);
    expect(invalidId.body.error.code).toBe("VALIDATION_ERROR");

    const noOp = await request(app)
      .patch(`/api/v1/assignments/${assignmentId}`)
      .set("Authorization", bearer(tokens.supervisorA))
      .send({ responsibilityTitle: null });
    expect(noOp.status).toBe(200);

    await request(app)
      .post(`/api/v1/assignments/${assignmentId}/cancel`)
      .set("Authorization", bearer(tokens.supervisorA))
      .send({ reason: "No longer required" });

    const cancelledAssignment = await request(app)
      .patch(`/api/v1/assignments/${assignmentId}`)
      .set("Authorization", bearer(tokens.supervisorA))
      .send({ responsibilityTitle: "Too late" });
    expect(cancelledAssignment.status).toBe(409);
    expect(cancelledAssignment.body.error.code).toBe("ASSIGNMENT_NOT_ACTIVE");

    const secondTask = await createTaskData(tokens.supervisorA);
    const secondAssignmentId = secondTask.assignments[0]!.id;
    await request(app)
      .post(`/api/v1/tasks/${secondTask.id}/cancel`)
      .set("Authorization", bearer(tokens.supervisorA))
      .send({ reason: "Task cancelled" });

    const cancelledTask = await request(app)
      .patch(`/api/v1/assignments/${secondAssignmentId}`)
      .set("Authorization", bearer(tokens.supervisorA))
      .send({ responsibilityTitle: "Too late" });
    expect(cancelledTask.status).toBe(409);
    expect(cancelledTask.body.error.code).toBe("TASK_NOT_ACTIVE");
  });
});

describe("POST /api/v1/assignments/:id/cancel", () => {
  it("cancels an active assignment without cancelling the parent task", async () => {
    const task = await createTaskData(tokens.supervisorA, {
      assignments: [
        { employeeId: staffA1.id },
        { employeeId: staffA2.id },
      ],
    });
    const assignmentId = task.assignments[0]!.id;

    const response = await request(app)
      .post(`/api/v1/assignments/${assignmentId}/cancel`)
      .set("Authorization", bearer(tokens.supervisorA))
      .send({ reason: "Workload moved to another employee" });

    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({
      id: assignmentId,
      status: "cancelled",
    });

    const storedTask = (await db.select().from(tasks))[0]!;
    expect(storedTask.status).toBe("active");
    const storedAssignments = await db.select().from(taskAssignments);
    expect(
      storedAssignments.find((row) => row.id === assignmentId)?.status,
    ).toBe("cancelled");
    expect(
      storedAssignments.find((row) => row.employeeId === staffA2.id)?.status,
    ).toBe("assigned");

    const historyRows = await db.select().from(taskHistory);
    const cancelEntry = historyRows.find(
      (entry) => entry.action === "assignment_cancelled",
    );
    expect(cancelEntry).toMatchObject({
      taskId: task.id,
      assignmentId,
      actorId: supervisorA.id,
      reason: "Workload moved to another employee",
      newValues: expect.objectContaining({ status: "cancelled" }),
    });
  });

  it("allows super_admin oversight to cancel assignments", async () => {
    const task = await createTaskData(tokens.supervisorA);
    const assignmentId = task.assignments[0]!.id;

    const response = await request(app)
      .post(`/api/v1/assignments/${assignmentId}/cancel`)
      .set("Authorization", bearer(tokens.superAdmin))
      .send({ reason: "Owner intervention" });

    expect(response.status).toBe(200);
    expect(response.body.data.status).toBe("cancelled");
  });

  it("enforces authorization, reason, active state and identifiers", async () => {
    const task = await createTaskData(tokens.supervisorA);
    const assignmentId = task.assignments[0]!.id;
    const url = `/api/v1/assignments/${assignmentId}/cancel`;

    const unauthenticated = await request(app).post(url).send({ reason: "No auth" });
    expect(unauthenticated.status).toBe(401);

    const otherSupervisor = await request(app)
      .post(url)
      .set("Authorization", bearer(tokens.supervisorB))
      .send({ reason: "Not mine" });
    expect(otherSupervisor.status).toBe(403);

    const staffAttempt = await request(app)
      .post(url)
      .set("Authorization", bearer(tokens.staffA1))
      .send({ reason: "Not allowed" });
    expect(staffAttempt.status).toBe(403);

    const missingReason = await request(app)
      .post(url)
      .set("Authorization", bearer(tokens.supervisorA))
      .send({});
    expect(missingReason.status).toBe(400);
    expect(missingReason.body.error.code).toBe("VALIDATION_ERROR");

    const unknown = await request(app)
      .post("/api/v1/assignments/00000000-0000-4000-8000-000000000000/cancel")
      .set("Authorization", bearer(tokens.supervisorA))
      .send({ reason: "Missing" });
    expect(unknown.status).toBe(404);
    expect(unknown.body.error.code).toBe("ASSIGNMENT_NOT_FOUND");

    const invalidId = await request(app)
      .post("/api/v1/assignments/not-a-uuid/cancel")
      .set("Authorization", bearer(tokens.supervisorA))
      .send({ reason: "Bad id" });
    expect(invalidId.status).toBe(400);
    expect(invalidId.body.error.code).toBe("VALIDATION_ERROR");

    await request(app)
      .post(url)
      .set("Authorization", bearer(tokens.supervisorA))
      .send({ reason: "First cancel" });

    const secondCancel = await request(app)
      .post(url)
      .set("Authorization", bearer(tokens.supervisorA))
      .send({ reason: "Second cancel" });
    expect(secondCancel.status).toBe(409);
    expect(secondCancel.body.error.code).toBe("ASSIGNMENT_NOT_ACTIVE");
  });
});

describe("POST /api/v1/assignments/:id/reassign", () => {
  it("preserves the old assignment, creates a replacement and records history", async () => {
    const task = await createTaskData(tokens.supervisorA);
    const oldAssignmentId = task.assignments[0]!.id;

    const response = await request(app)
      .post(`/api/v1/assignments/${oldAssignmentId}/reassign`)
      .set("Authorization", bearer(tokens.supervisorA))
      .send({
        employeeId: staffB1.id,
        responsibilityTitle: "Replacement duty",
        reason: "Original assignee moved to another shipment",
      });

    expect(response.status).toBe(201);
    expect(response.body.data).toMatchObject({
      taskId: task.id,
      employeeId: staffB1.id,
      assignedBy: supervisorA.id,
      responsibilityTitle: "Replacement duty",
      assignmentType: "individual",
      status: "assigned",
      employee: {
        id: staffB1.id,
        firstName: staffB1.firstName,
        lastName: staffB1.lastName,
        email: staffB1.email,
      },
    });
    expect(response.body.data.id).not.toBe(oldAssignmentId);

    const storedAssignments = await db.select().from(taskAssignments);
    expect(storedAssignments).toHaveLength(2);
    expect(
      storedAssignments.find((row) => row.id === oldAssignmentId)?.status,
    ).toBe("cancelled");
    expect(
      storedAssignments.find((row) => row.id === response.body.data.id)?.status,
    ).toBe("assigned");

    const taskDetail = await request(app)
      .get(`/api/v1/tasks/${task.id}`)
      .set("Authorization", bearer(tokens.supervisorA));
    expect(taskDetail.status).toBe(200);
    expect(taskDetail.body.data.assignments).toHaveLength(2);
    expect(
      taskDetail.body.data.assignments.map(
        (assignment: { status: string }) => assignment.status,
      ),
    ).toEqual(expect.arrayContaining(["cancelled", "assigned"]));

    const history = await request(app)
      .get(`/api/v1/tasks/${task.id}/history`)
      .set("Authorization", bearer(tokens.supervisorA));
    expect(history.status).toBe(200);
    const reassigned = history.body.data.find(
      (entry: { action: string }) => entry.action === "assignment_reassigned",
    );
    expect(reassigned).toMatchObject({
      taskId: task.id,
      assignmentId: oldAssignmentId,
      actorId: supervisorA.id,
      reason: "Original assignee moved to another shipment",
      previousValues: expect.objectContaining({
        employeeId: staffA1.id,
        status: "assigned",
      }),
      newValues: expect.objectContaining({
        id: response.body.data.id,
        employeeId: staffB1.id,
        status: "assigned",
        replacedAssignmentId: oldAssignmentId,
      }),
    });
  });

  it("allows super_admin intervention and enforces reassignment rules", async () => {
    const task = await createTaskData(tokens.supervisorA, {
      assignments: [
        { employeeId: staffA1.id },
        { employeeId: staffA2.id },
      ],
    });
    const sourceId = task.assignments[0]!.id;
    const url = `/api/v1/assignments/${sourceId}/reassign`;

    const unauthenticated = await request(app)
      .post(url)
      .send({ employeeId: staffB1.id, reason: "No auth" });
    expect(unauthenticated.status).toBe(401);

    const otherSupervisor = await request(app)
      .post(url)
      .set("Authorization", bearer(tokens.supervisorB))
      .send({ employeeId: staffB1.id, reason: "Not mine" });
    expect(otherSupervisor.status).toBe(403);

    const staffAttempt = await request(app)
      .post(url)
      .set("Authorization", bearer(tokens.staffA1))
      .send({ employeeId: staffB1.id, reason: "Not allowed" });
    expect(staffAttempt.status).toBe(403);

    const missingReason = await request(app)
      .post(url)
      .set("Authorization", bearer(tokens.supervisorA))
      .send({ employeeId: staffB1.id });
    expect(missingReason.status).toBe(400);
    expect(missingReason.body.error.code).toBe("VALIDATION_ERROR");

    const sameEmployee = await request(app)
      .post(url)
      .set("Authorization", bearer(tokens.supervisorA))
      .send({ employeeId: staffA1.id, reason: "Same person" });
    expect(sameEmployee.status).toBe(400);
    expect(sameEmployee.body.error.code).toBe("INVALID_ASSIGNEE");

    const alreadyActive = await request(app)
      .post(url)
      .set("Authorization", bearer(tokens.supervisorA))
      .send({ employeeId: staffA2.id, reason: "Already on task" });
    expect(alreadyActive.status).toBe(400);
    expect(alreadyActive.body.error.code).toBe("DUPLICATE_ASSIGNEE");

    const inactive = await request(app)
      .post(url)
      .set("Authorization", bearer(tokens.supervisorA))
      .send({ employeeId: inactiveStaff.id, reason: "Inactive" });
    expect(inactive.status).toBe(400);
    expect(inactive.body.error.code).toBe("INVALID_ASSIGNEE");

    const supervisorAsReplacement = await request(app)
      .post(url)
      .set("Authorization", bearer(tokens.supervisorA))
      .send({ employeeId: supervisorB.id, reason: "Not staff" });
    expect(supervisorAsReplacement.status).toBe(400);
    expect(supervisorAsReplacement.body.error.code).toBe("INVALID_ASSIGNEE");

    const unknown = await request(app)
      .post("/api/v1/assignments/00000000-0000-4000-8000-000000000000/reassign")
      .set("Authorization", bearer(tokens.supervisorA))
      .send({ employeeId: staffB1.id, reason: "Missing" });
    expect(unknown.status).toBe(404);
    expect(unknown.body.error.code).toBe("ASSIGNMENT_NOT_FOUND");

    const invalidId = await request(app)
      .post("/api/v1/assignments/not-a-uuid/reassign")
      .set("Authorization", bearer(tokens.supervisorA))
      .send({ employeeId: staffB1.id, reason: "Bad id" });
    expect(invalidId.status).toBe(400);

    const storedAfterFailures = await db.select().from(taskAssignments);
    expect(
      storedAfterFailures.find((row) => row.id === sourceId)?.status,
    ).toBe("assigned");
    expect(storedAfterFailures).toHaveLength(2);

    const superAdminReassign = await request(app)
      .post(`/api/v1/assignments/${sourceId}/reassign`)
      .set("Authorization", bearer(tokens.superAdmin))
      .send({ employeeId: staffB1.id, reason: "Owner intervention" });
    expect(superAdminReassign.status).toBe(201);
    expect(superAdminReassign.body.data.employeeId).toBe(staffB1.id);

    const cancelledSource = await request(app)
      .post(url)
      .set("Authorization", bearer(tokens.supervisorA))
      .send({ employeeId: staffB1.id, reason: "Source already cancelled" });
    expect(cancelledSource.status).toBe(409);
    expect(cancelledSource.body.error.code).toBe("ASSIGNMENT_NOT_ACTIVE");
  });

  it("refuses reassignment when the parent task is not active", async () => {
    const task = await createTaskData(tokens.supervisorA);
    const assignmentId = task.assignments[0]!.id;
    await request(app)
      .post(`/api/v1/tasks/${task.id}/cancel`)
      .set("Authorization", bearer(tokens.supervisorA))
      .send({ reason: "Task cancelled" });

    const response = await request(app)
      .post(`/api/v1/assignments/${assignmentId}/reassign`)
      .set("Authorization", bearer(tokens.supervisorA))
      .send({ employeeId: staffB1.id, reason: "Too late" });
    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe("TASK_NOT_ACTIVE");
  });
});

describe("task history and deadline changes", () => {
  it("records task creation, assignment, update and deadline extension history", async () => {
    const created = await createTask(tokens.supervisorA);
    expect(created.status).toBe(201);
    const taskId = created.body.data.id;
    const originalDeadline = created.body.data.originalDeadline;
    const newDeadline = futureDeadline(14);

    const update = await request(app)
      .patch(`/api/v1/tasks/${taskId}`)
      .set("Authorization", bearer(tokens.supervisorA))
      .send({
        title: "Updated shipment documents",
        deadline: newDeadline,
        reason: "Client requested additional documents",
      });
    expect(update.status).toBe(200);
    expect(update.body.data.originalDeadline).toBe(originalDeadline);
    expect(update.body.data.currentDeadline).toBe(newDeadline);

    const history = await request(app)
      .get(`/api/v1/tasks/${taskId}/history`)
      .set("Authorization", bearer(tokens.supervisorA));
    expect(history.status).toBe(200);
    expect(history.body.success).toBe(true);
    expect(history.body.data.map((entry: { action: string }) => entry.action))
      .toEqual(
        expect.arrayContaining([
          "task_created",
          "employee_assigned",
          "task_updated",
          "deadline_extended",
        ]),
      );

    const createdEntry = history.body.data.find(
      (entry: { action: string }) => entry.action === "task_created",
    );
    expect(createdEntry).toMatchObject({
      taskId,
      assignmentId: null,
      actorId: supervisorA.id,
      previousValues: null,
      actor: {
        id: supervisorA.id,
        email: supervisorA.email,
      },
    });
    expect(createdEntry.newValues).toMatchObject({
      id: taskId,
      title: "Prepare shipment documents",
      status: "active",
    });

    const assignedEntry = history.body.data.find(
      (entry: { action: string }) => entry.action === "employee_assigned",
    );
    expect(assignedEntry).toMatchObject({
      taskId,
      assignmentId: created.body.data.assignments[0].id,
      actorId: supervisorA.id,
      newValues: expect.objectContaining({
        employeeId: staffA1.id,
        status: "assigned",
      }),
    });

    const updatedEntry = history.body.data.find(
      (entry: { action: string }) => entry.action === "task_updated",
    );
    expect(updatedEntry).toMatchObject({
      reason: "Client requested additional documents",
      previousValues: { title: "Prepare shipment documents" },
      newValues: { title: "Updated shipment documents" },
    });

    const deadlineEntry = history.body.data.find(
      (entry: { action: string }) => entry.action === "deadline_extended",
    );
    expect(deadlineEntry).toMatchObject({
      reason: "Client requested additional documents",
      previousValues: {
        originalDeadline,
      },
      newValues: {
        currentDeadline: newDeadline,
        originalDeadline,
      },
    });
  });

  it("requires a reason for deadline changes and enforces history view scope", async () => {
    const created = await createTaskData(tokens.supervisorA);

    const missingReason = await request(app)
      .patch(`/api/v1/tasks/${created.id}`)
      .set("Authorization", bearer(tokens.supervisorA))
      .send({ deadline: futureDeadline(10) });
    expect(missingReason.status).toBe(400);
    expect(missingReason.body.error.code).toBe("VALIDATION_ERROR");

    const unchanged = await request(app)
      .patch(`/api/v1/tasks/${created.id}`)
      .set("Authorization", bearer(tokens.supervisorA))
      .send({ deadline: created.originalDeadline, reason: "Same deadline" });
    expect(unchanged.status).toBe(400);
    expect(unchanged.body.error.code).toBe("VALIDATION_ERROR");

    const unauthenticated = await request(app).get(
      `/api/v1/tasks/${created.id}/history`,
    );
    expect(unauthenticated.status).toBe(401);

    const assignedView = await request(app)
      .get(`/api/v1/tasks/${created.id}/history`)
      .set("Authorization", bearer(tokens.staffA1));
    expect(assignedView.status).toBe(200);

    const unassignedView = await request(app)
      .get(`/api/v1/tasks/${created.id}/history`)
      .set("Authorization", bearer(tokens.staffA2));
    expect(unassignedView.status).toBe(403);

    const otherSupervisor = await request(app)
      .get(`/api/v1/tasks/${created.id}/history`)
      .set("Authorization", bearer(tokens.supervisorB));
    expect(otherSupervisor.status).toBe(403);

    const superAdminView = await request(app)
      .get(`/api/v1/tasks/${created.id}/history`)
      .set("Authorization", bearer(tokens.superAdmin));
    expect(superAdminView.status).toBe(200);

    const unknown = await request(app)
      .get("/api/v1/tasks/00000000-0000-4000-8000-000000000000/history")
      .set("Authorization", bearer(tokens.superAdmin));
    expect(unknown.status).toBe(404);
    expect(unknown.body.error.code).toBe("TASK_NOT_FOUND");

    const invalid = await request(app)
      .get("/api/v1/tasks/not-a-uuid/history")
      .set("Authorization", bearer(tokens.superAdmin));
    expect(invalid.status).toBe(400);
  });
});
