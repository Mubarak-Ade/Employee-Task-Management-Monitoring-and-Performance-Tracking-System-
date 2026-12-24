import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../../src/app/app.js";
import { db, pool } from "../../src/db/index.js";
import { departments, taskAssignments, tasks, users } from "../../src/db/schema/index.js";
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

describe("POST /api/v1/tasks", () => {
  it("requires authentication and forbids non-supervisor roles", async () => {
    const unauthenticated = await request(app)
      .post("/api/v1/tasks")
      .send(taskPayload());
    expect(unauthenticated.status).toBe(401);

    const staffAttempt = await createTask(tokens.staffA1);
    expect(staffAttempt.status).toBe(403);

    const superAdminAttempt = await createTask(tokens.superAdmin);
    expect(superAdminAttempt.status).toBe(403);
    expect(superAdminAttempt.body.error.code).toBe("FORBIDDEN");
  });

  it("allows a supervisor to create an individual task with assignments", async () => {
    const response = await request(app)
      .post("/api/v1/tasks")
      .set("Authorization", bearer(tokens.supervisorA))
      .send(
        taskPayload({
          clientReference: "CLIENT-42",
          shipmentReference: "SHIP-7",
          containerNumber: "CONT-123",
          warehouseReference: "WHS-A",
          assignments: [
            {
              employeeId: staffA1.id,
              responsibilityTitle: "Draft documents",
            },
            {
              employeeId: staffA2.id,
              responsibilityTitle: "Verify documents",
              responsibilityDescription: "Check invoice and packing list",
            },
          ],
        }),
      );

    expect(response.status).toBe(201);
    expect(response.body.success).toBe(true);
    expect(response.body.data).toMatchObject({
      title: "Prepare shipment documents",
      description: "Collect and verify shipping documents",
      priority: "high",
      status: "active",
      responsibilityMode: "individual",
      createdBy: supervisorA.id,
      clientReference: "CLIENT-42",
      shipmentReference: "SHIP-7",
      containerNumber: "CONT-123",
      warehouseReference: "WHS-A",
      startedAt: null,
      completedAt: null,
      cancelledAt: null,
      cancellationReason: null,
    });
    expect(response.body.data.originalDeadline).toEqual(
      response.body.data.currentDeadline,
    );
    expect(response.body.data.assignments).toHaveLength(2);
    expect(response.body.data.assignments[0]).toMatchObject({
      employeeId: staffA1.id,
      assignedBy: supervisorA.id,
      assignmentType: "individual",
      status: "assigned",
      progressPercent: 0,
      responsibilityTitle: "Draft documents",
      startedAt: null,
      completedAt: null,
      employee: {
        id: staffA1.id,
        firstName: staffA1.firstName,
        lastName: staffA1.lastName,
        email: staffA1.email,
      },
    });

    const storedTasks = await db.select().from(tasks);
    expect(storedTasks).toHaveLength(1);
    const storedAssignments = await db.select().from(taskAssignments);
    expect(storedAssignments).toHaveLength(2);
    expect(storedAssignments.every((assignment) => assignment.status === "assigned")).toBe(
      true,
    );
  });

  it("allows cross-department staff assignments", async () => {
    const response = await createTask(tokens.supervisorA, {
      assignments: [{ employeeId: staffB1.id }],
    });

    expect(response.status).toBe(201);
    expect(response.body.data.assignments[0].employeeId).toBe(staffB1.id);
  });

  it("derives or accepts assignment types for shared and mixed tasks", async () => {
    const shared = await createTask(tokens.supervisorA, {
      responsibilityMode: "shared",
      assignments: [
        { employeeId: staffA1.id },
        { employeeId: staffA2.id },
      ],
    });
    expect(shared.status).toBe(201);
    expect(
      shared.body.data.assignments.every(
        (assignment: { assignmentType: string }) =>
          assignment.assignmentType === "shared",
      ),
    ).toBe(true);

    const mixed = await createTask(tokens.supervisorA, {
      responsibilityMode: "mixed",
      assignments: [
        { employeeId: staffA1.id, assignmentType: "shared" },
        { employeeId: staffA2.id, assignmentType: "individual" },
      ],
    });
    expect(mixed.status).toBe(201);
    expect(
      mixed.body.data.assignments.map(
        (assignment: { assignmentType: string }) => assignment.assignmentType,
      ),
    ).toEqual(["shared", "individual"]);
  });

  it("validates the request body and assignment rules", async () => {
    const invalidBody = await createTask(tokens.supervisorA, {
      title: "",
      deadline: new Date(Date.now() - DAY_MS).toISOString(),
    });
    expect(invalidBody.status).toBe(400);
    expect(invalidBody.body.error.code).toBe("VALIDATION_ERROR");

    const noAssignments = await createTask(tokens.supervisorA, {
      assignments: [],
    });
    expect(noAssignments.status).toBe(400);
    expect(noAssignments.body.error.code).toBe("VALIDATION_ERROR");

    const duplicate = await createTask(tokens.supervisorA, {
      assignments: [
        { employeeId: staffA1.id },
        { employeeId: staffA1.id },
      ],
    });
    expect(duplicate.status).toBe(400);
    expect(duplicate.body.error.code).toBe("DUPLICATE_ASSIGNEE");

    const inactive = await createTask(tokens.supervisorA, {
      assignments: [{ employeeId: inactiveStaff.id }],
    });
    expect(inactive.status).toBe(400);
    expect(inactive.body.error.code).toBe("INVALID_ASSIGNEE");

    const supervisorAsAssignee = await createTask(tokens.supervisorA, {
      assignments: [{ employeeId: supervisorB.id }],
    });
    expect(supervisorAsAssignee.status).toBe(400);
    expect(supervisorAsAssignee.body.error.code).toBe("INVALID_ASSIGNEE");

    const unknownEmployee = await createTask(tokens.supervisorA, {
      assignments: [{ employeeId: "00000000-0000-4000-8000-000000000000" }],
    });
    expect(unknownEmployee.status).toBe(400);
    expect(unknownEmployee.body.error.code).toBe("INVALID_ASSIGNEE");

    const mixedMissingType = await createTask(tokens.supervisorA, {
      responsibilityMode: "mixed",
      assignments: [{ employeeId: staffA1.id }],
    });
    expect(mixedMissingType.status).toBe(400);
    expect(mixedMissingType.body.error.code).toBe("INVALID_ASSIGNMENT");

    const individualMismatch = await createTask(tokens.supervisorA, {
      responsibilityMode: "individual",
      assignments: [{ employeeId: staffA1.id, assignmentType: "shared" }],
    });
    expect(individualMismatch.status).toBe(400);
    expect(individualMismatch.body.error.code).toBe("INVALID_ASSIGNMENT");

    const sharedMismatch = await createTask(tokens.supervisorA, {
      responsibilityMode: "shared",
      assignments: [{ employeeId: staffA1.id, assignmentType: "individual" }],
    });
    expect(sharedMismatch.status).toBe(400);
    expect(sharedMismatch.body.error.code).toBe("INVALID_ASSIGNMENT");
  });
});

describe("GET /api/v1/tasks", () => {
  it("requires authentication and validates query parameters", async () => {
    const unauthenticated = await request(app).get("/api/v1/tasks");
    expect(unauthenticated.status).toBe(401);

    const invalid = await request(app)
      .get("/api/v1/tasks?page=0&status=bogus")
      .set("Authorization", bearer(tokens.supervisorA));
    expect(invalid.status).toBe(400);
    expect(invalid.body.error.code).toBe("VALIDATION_ERROR");
  });

  it("scopes task listings by role and supports filters and pagination", async () => {
    const taskOne = await createTask(tokens.supervisorA, {
      title: "Alpha task",
    });
    const taskTwo = await createTask(tokens.supervisorA, {
      title: "Beta task",
      priority: "low",
      description: "Warehouse inventory check",
      assignments: [{ employeeId: staffB1.id }],
    });
    await createTask(tokens.supervisorB, {
      title: "Gamma task",
      assignments: [{ employeeId: staffA1.id }],
    });

    const all = await request(app)
      .get("/api/v1/tasks?limit=100")
      .set("Authorization", bearer(tokens.superAdmin));
    expect(all.status).toBe(200);
    expect(all.body.data).toHaveLength(3);
    expect(all.body.meta.pagination).toEqual({
      page: 1,
      limit: 100,
      total: 3,
      totalPages: 1,
    });

    const searched = await request(app)
      .get("/api/v1/tasks?search=Warehouse")
      .set("Authorization", bearer(tokens.superAdmin));
    expect(searched.status).toBe(200);
    expect(searched.body.data).toHaveLength(1);
    expect(searched.body.data[0].id).toBe(taskTwo.body.data.id);

    const lowPriority = await request(app)
      .get("/api/v1/tasks?priority=low")
      .set("Authorization", bearer(tokens.superAdmin));
    expect(lowPriority.status).toBe(200);
    expect(lowPriority.body.data).toHaveLength(1);
    expect(lowPriority.body.data[0].id).toBe(taskTwo.body.data.id);

    const paginated = await request(app)
      .get("/api/v1/tasks?page=1&limit=2")
      .set("Authorization", bearer(tokens.superAdmin));
    expect(paginated.status).toBe(200);
    expect(paginated.body.data).toHaveLength(2);
    expect(paginated.body.meta.pagination).toEqual({
      page: 1,
      limit: 2,
      total: 3,
      totalPages: 2,
    });

    const supervisorTasks = await request(app)
      .get("/api/v1/tasks")
      .set("Authorization", bearer(tokens.supervisorA));
    expect(supervisorTasks.status).toBe(200);
    expect(
      supervisorTasks.body.data.map((task: { id: string }) => task.id).sort(),
    ).toEqual([taskOne.body.data.id, taskTwo.body.data.id].sort());
    expect(supervisorTasks.body.data[0].assignments).toEqual(
      expect.any(Array),
    );

    const staffTasks = await request(app)
      .get("/api/v1/tasks")
      .set("Authorization", bearer(tokens.staffA1));
    expect(staffTasks.status).toBe(200);
    expect(staffTasks.body.data).toHaveLength(2);
    expect(
      staffTasks.body.data.some(
        (task: { id: string }) => task.id === taskTwo.body.data.id,
      ),
    ).toBe(false);

    const noTasks = await request(app)
      .get("/api/v1/tasks")
      .set("Authorization", bearer(tokens.staffA2));
    expect(noTasks.status).toBe(200);
    expect(noTasks.body.data).toEqual([]);
    expect(noTasks.body.meta.pagination.total).toBe(0);
  });

  it("filters by status including cancelled tasks", async () => {
    const created = await createTask(tokens.supervisorA);
    await request(app)
      .post(`/api/v1/tasks/${created.body.data.id}/cancel`)
      .set("Authorization", bearer(tokens.supervisorA))
      .send({ reason: "No longer needed" });

    const cancelled = await request(app)
      .get("/api/v1/tasks?status=cancelled")
      .set("Authorization", bearer(tokens.superAdmin));
    expect(cancelled.status).toBe(200);
    expect(cancelled.body.data).toHaveLength(1);
    expect(cancelled.body.data[0].id).toBe(created.body.data.id);
  });
});

describe("GET /api/v1/tasks/:id", () => {
  it("applies scoped task viewing across roles", async () => {
    const created = await createTask(tokens.supervisorA, {
      assignments: [{ employeeId: staffA1.id }],
    });
    const taskId = created.body.data.id;

    const superAdminView = await request(app)
      .get(`/api/v1/tasks/${taskId}`)
      .set("Authorization", bearer(tokens.superAdmin));
    expect(superAdminView.status).toBe(200);

    const creatorView = await request(app)
      .get(`/api/v1/tasks/${taskId}`)
      .set("Authorization", bearer(tokens.supervisorA));
    expect(creatorView.status).toBe(200);
    expect(creatorView.body.data.assignments).toHaveLength(1);

    const otherSupervisorView = await request(app)
      .get(`/api/v1/tasks/${taskId}`)
      .set("Authorization", bearer(tokens.supervisorB));
    expect(otherSupervisorView.status).toBe(403);
    expect(otherSupervisorView.body.error.code).toBe("FORBIDDEN");

    const assignedStaffView = await request(app)
      .get(`/api/v1/tasks/${taskId}`)
      .set("Authorization", bearer(tokens.staffA1));
    expect(assignedStaffView.status).toBe(200);

    const unassignedStaffView = await request(app)
      .get(`/api/v1/tasks/${taskId}`)
      .set("Authorization", bearer(tokens.staffA2));
    expect(unassignedStaffView.status).toBe(403);

    const unauthenticated = await request(app).get(`/api/v1/tasks/${taskId}`);
    expect(unauthenticated.status).toBe(401);
  });

  it("returns 404 for unknown tasks and 400 for invalid ids", async () => {
    const unknown = await request(app)
      .get("/api/v1/tasks/00000000-0000-4000-8000-000000000000")
      .set("Authorization", bearer(tokens.superAdmin));
    expect(unknown.status).toBe(404);
    expect(unknown.body.error.code).toBe("TASK_NOT_FOUND");

    const invalid = await request(app)
      .get("/api/v1/tasks/not-a-uuid")
      .set("Authorization", bearer(tokens.superAdmin));
    expect(invalid.status).toBe(400);
    expect(invalid.body.error.code).toBe("VALIDATION_ERROR");
  });
});

describe("PATCH /api/v1/tasks/:id", () => {
  it("allows the assigning supervisor to update an active task while preserving the original deadline", async () => {
    const created = await createTask(tokens.supervisorA);
    const originalDeadline = created.body.data.originalDeadline;
    const newDeadline = futureDeadline(14);

    const response = await request(app)
      .patch(`/api/v1/tasks/${created.body.data.id}`)
      .set("Authorization", bearer(tokens.supervisorA))
      .send({
        title: "Updated title",
        description: "Updated description",
        priority: "critical",
        deadline: newDeadline,
        reason: "Shipment delayed by two days",
        clientReference: "CLIENT-9",
      });

    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({
      title: "Updated title",
      description: "Updated description",
      priority: "critical",
      clientReference: "CLIENT-9",
    });
    expect(response.body.data.originalDeadline).toBe(originalDeadline);
    expect(response.body.data.currentDeadline).toBe(newDeadline);
  });

  it("rejects unauthorized updates, invalid payloads and non-active tasks", async () => {
    const created = await createTask(tokens.supervisorA);
    const taskId = created.body.data.id;

    const otherSupervisor = await request(app)
      .patch(`/api/v1/tasks/${taskId}`)
      .set("Authorization", bearer(tokens.supervisorB))
      .send({ title: "Other update" });
    expect(otherSupervisor.status).toBe(403);

    const superAdmin = await request(app)
      .patch(`/api/v1/tasks/${taskId}`)
      .set("Authorization", bearer(tokens.superAdmin))
      .send({ title: "Admin update" });
    expect(superAdmin.status).toBe(403);

    const staff = await request(app)
      .patch(`/api/v1/tasks/${taskId}`)
      .set("Authorization", bearer(tokens.staffA1))
      .send({ title: "Staff update" });
    expect(staff.status).toBe(403);

    const empty = await request(app)
      .patch(`/api/v1/tasks/${taskId}`)
      .set("Authorization", bearer(tokens.supervisorA))
      .send({});
    expect(empty.status).toBe(400);
    expect(empty.body.error.code).toBe("VALIDATION_ERROR");

    const pastDeadline = await request(app)
      .patch(`/api/v1/tasks/${taskId}`)
      .set("Authorization", bearer(tokens.supervisorA))
      .send({
        deadline: new Date(Date.now() - DAY_MS).toISOString(),
        reason: "Invalid past deadline",
      });
    expect(pastDeadline.status).toBe(400);
    expect(pastDeadline.body.error.code).toBe("VALIDATION_ERROR");

    const deadlineWithoutReason = await request(app)
      .patch(`/api/v1/tasks/${taskId}`)
      .set("Authorization", bearer(tokens.supervisorA))
      .send({ deadline: futureDeadline(10) });
    expect(deadlineWithoutReason.status).toBe(400);
    expect(deadlineWithoutReason.body.error.code).toBe("VALIDATION_ERROR");

    const unknown = await request(app)
      .patch("/api/v1/tasks/00000000-0000-4000-8000-000000000000")
      .set("Authorization", bearer(tokens.supervisorA))
      .send({ title: "Missing" });
    expect(unknown.status).toBe(404);
    expect(unknown.body.error.code).toBe("TASK_NOT_FOUND");

    const invalidId = await request(app)
      .patch("/api/v1/tasks/not-a-uuid")
      .set("Authorization", bearer(tokens.supervisorA))
      .send({ title: "Invalid" });
    expect(invalidId.status).toBe(400);

    await request(app)
      .post(`/api/v1/tasks/${taskId}/cancel`)
      .set("Authorization", bearer(tokens.supervisorA))
      .send({ reason: "Cancelled before update" });

    const afterCancel = await request(app)
      .patch(`/api/v1/tasks/${taskId}`)
      .set("Authorization", bearer(tokens.supervisorA))
      .send({ title: "Too late" });
    expect(afterCancel.status).toBe(409);
    expect(afterCancel.body.error.code).toBe("TASK_NOT_ACTIVE");
  });
});

describe("POST /api/v1/tasks/:id/cancel", () => {
  it("allows the assigning supervisor to cancel with a reason and cancels assignments", async () => {
    const created = await createTask(tokens.supervisorA, {
      assignments: [
        { employeeId: staffA1.id },
        { employeeId: staffA2.id },
      ],
    });
    const taskId = created.body.data.id;

    const response = await request(app)
      .post(`/api/v1/tasks/${taskId}/cancel`)
      .set("Authorization", bearer(tokens.supervisorA))
      .send({ reason: "Duplicate request" });

    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({
      status: "cancelled",
      cancellationReason: "Duplicate request",
    });
    expect(response.body.data.cancelledAt).toEqual(expect.any(String));
    expect(
      response.body.data.assignments.every(
        (assignment: { status: string }) => assignment.status === "cancelled",
      ),
    ).toBe(true);

    const storedAssignments = await db.select().from(taskAssignments);
    expect(
      storedAssignments.every((assignment) => assignment.status === "cancelled"),
    ).toBe(true);
  });

  it("allows super_admin to cancel any active task", async () => {
    const created = await createTask(tokens.supervisorA);

    const response = await request(app)
      .post(`/api/v1/tasks/${created.body.data.id}/cancel`)
      .set("Authorization", bearer(tokens.superAdmin))
      .send({ reason: "Oversight intervention" });

    expect(response.status).toBe(200);
    expect(response.body.data.status).toBe("cancelled");
  });

  it("rejects unauthorized cancellations, missing reasons, inactive tasks and unknown ids", async () => {
    const created = await createTask(tokens.supervisorA, {
      assignments: [{ employeeId: staffA1.id }],
    });
    const taskId = created.body.data.id;

    const otherSupervisor = await request(app)
      .post(`/api/v1/tasks/${taskId}/cancel`)
      .set("Authorization", bearer(tokens.supervisorB))
      .send({ reason: "Not mine" });
    expect(otherSupervisor.status).toBe(403);

    const staff = await request(app)
      .post(`/api/v1/tasks/${taskId}/cancel`)
      .set("Authorization", bearer(tokens.staffA1))
      .send({ reason: "Not allowed" });
    expect(staff.status).toBe(403);

    const missingReason = await request(app)
      .post(`/api/v1/tasks/${taskId}/cancel`)
      .set("Authorization", bearer(tokens.supervisorA))
      .send({});
    expect(missingReason.status).toBe(400);
    expect(missingReason.body.error.code).toBe("VALIDATION_ERROR");

    const firstCancel = await request(app)
      .post(`/api/v1/tasks/${taskId}/cancel`)
      .set("Authorization", bearer(tokens.supervisorA))
      .send({ reason: "First cancellation" });
    expect(firstCancel.status).toBe(200);

    const secondCancel = await request(app)
      .post(`/api/v1/tasks/${taskId}/cancel`)
      .set("Authorization", bearer(tokens.supervisorA))
      .send({ reason: "Second cancellation" });
    expect(secondCancel.status).toBe(409);
    expect(secondCancel.body.error.code).toBe("TASK_NOT_ACTIVE");

    const unknown = await request(app)
      .post("/api/v1/tasks/00000000-0000-4000-8000-000000000000/cancel")
      .set("Authorization", bearer(tokens.supervisorA))
      .send({ reason: "Missing task" });
    expect(unknown.status).toBe(404);
    expect(unknown.body.error.code).toBe("TASK_NOT_FOUND");

    const invalidId = await request(app)
      .post("/api/v1/tasks/not-a-uuid/cancel")
      .set("Authorization", bearer(tokens.supervisorA))
      .send({ reason: "Invalid id" });
    expect(invalidId.status).toBe(400);

    const unauthenticated = await request(app)
      .post(`/api/v1/tasks/${taskId}/cancel`)
      .send({ reason: "No auth" });
    expect(unauthenticated.status).toBe(401);
  });
});
