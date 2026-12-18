import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../../src/app/app.js";
import { db, pool } from "../../src/db/index.js";
import {
  departments,
  reassignmentRequests,
  taskAssignments,
  taskHistory,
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

async function createTask(
  token: string,
  employeeId: string,
  title = "Prepare shipment documents",
) {
  const response = await request(app)
    .post("/api/v1/tasks")
    .set("Authorization", bearer(token))
    .send({
      title,
      description: "Collect and verify shipping documents",
      priority: "high",
      responsibilityMode: "individual",
      deadline: futureDeadline(),
      assignments: [{ employeeId }],
    });
  expect(response.status).toBe(201);
  return response.body.data as {
    id: string;
    assignments: Array<{ id: string; employeeId: string; status: string }>;
  };
}

function createRequest(token: string, assignmentId: string, reason = "Workload conflict") {
  return request(app)
    .post("/api/v1/reassignment-requests")
    .set("Authorization", bearer(token))
    .send({ assignmentId, reason });
}

function decideRequest(
  token: string,
  requestId: string,
  status: "approved" | "rejected" | "withdrawn",
  decisionNote?: string,
) {
  return request(app)
    .patch(`/api/v1/reassignment-requests/${requestId}`)
    .set("Authorization", bearer(token))
    .send({ status, ...(decisionNote ? { decisionNote } : {}) });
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

describe("POST /api/v1/reassignment-requests", () => {
  it("allows an assigned employee to request reassignment and records history", async () => {
    const task = await createTask(tokens.supervisorA, staffA1.id);
    const assignmentId = task.assignments[0]!.id;

    const response = await createRequest(
      tokens.staffA1,
      assignmentId,
      "Conflicting urgent shipment",
    );

    expect(response.status).toBe(201);
    expect(response.body.success).toBe(true);
    expect(response.body.data).toMatchObject({
      assignmentId,
      requestedBy: staffA1.id,
      reason: "Conflicting urgent shipment",
      status: "pending",
      reviewedBy: null,
      reviewedAt: null,
      decisionNote: null,
      assignment: {
        id: assignmentId,
        taskId: task.id,
        employeeId: staffA1.id,
        status: "assigned",
        assignmentType: "individual",
        task: {
          id: task.id,
          title: "Prepare shipment documents",
          status: "active",
          createdBy: supervisorA.id,
        },
      },
    });

    const stored = await db.select().from(reassignmentRequests);
    expect(stored).toHaveLength(1);
    expect(stored[0]).toMatchObject({
      assignmentId,
      requestedBy: staffA1.id,
      status: "pending",
    });

    const history = await db.select().from(taskHistory);
    const requestedEntry = history.find(
      (entry) => entry.action === "reassignment_requested",
    );
    expect(requestedEntry).toMatchObject({
      taskId: task.id,
      assignmentId,
      actorId: staffA1.id,
      reason: "Conflicting urgent shipment",
      newValues: { requestId: response.body.data.id, status: "pending" },
    });

    const duplicate = await createRequest(tokens.staffA1, assignmentId);
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.error.code).toBe("REASSIGNMENT_REQUEST_EXISTS");
    expect(await db.select().from(reassignmentRequests)).toHaveLength(1);
  });

  it("enforces role, ownership, validation and active-state rules", async () => {
    const task = await createTask(tokens.supervisorA, staffA1.id);
    const assignmentId = task.assignments[0]!.id;
    const url = "/api/v1/reassignment-requests";

    const unauthenticated = await request(app)
      .post(url)
      .send({ assignmentId, reason: "No auth" });
    expect(unauthenticated.status).toBe(401);

    const supervisorAttempt = await createRequest(tokens.supervisorA, assignmentId);
    expect(supervisorAttempt.status).toBe(403);

    const superAdminAttempt = await createRequest(tokens.superAdmin, assignmentId);
    expect(superAdminAttempt.status).toBe(403);

    const otherStaff = await createRequest(tokens.staffA2, assignmentId);
    expect(otherStaff.status).toBe(403);

    const missingReason = await request(app)
      .post(url)
      .set("Authorization", bearer(tokens.staffA1))
      .send({ assignmentId });
    expect(missingReason.status).toBe(400);
    expect(missingReason.body.error.code).toBe("VALIDATION_ERROR");

    const invalidAssignmentId = await request(app)
      .post(url)
      .set("Authorization", bearer(tokens.staffA1))
      .send({ assignmentId: "not-a-uuid", reason: "Bad id" });
    expect(invalidAssignmentId.status).toBe(400);

    const unknownAssignment = await createRequest(
      tokens.staffA1,
      "00000000-0000-4000-8000-000000000000",
    );
    expect(unknownAssignment.status).toBe(404);
    expect(unknownAssignment.body.error.code).toBe("ASSIGNMENT_NOT_FOUND");

    await request(app)
      .post(`/api/v1/assignments/${assignmentId}/cancel`)
      .set("Authorization", bearer(tokens.supervisorA))
      .send({ reason: "No longer needed" });

    const cancelledAssignment = await createRequest(tokens.staffA1, assignmentId);
    expect(cancelledAssignment.status).toBe(409);
    expect(cancelledAssignment.body.error.code).toBe("ASSIGNMENT_NOT_ACTIVE");

    const secondTask = await createTask(tokens.supervisorA, staffA1.id);
    const secondAssignmentId = secondTask.assignments[0]!.id;
    await request(app)
      .post(`/api/v1/tasks/${secondTask.id}/cancel`)
      .set("Authorization", bearer(tokens.supervisorA))
      .send({ reason: "Task cancelled" });

    const cancelledTask = await createRequest(tokens.staffA1, secondAssignmentId);
    expect(cancelledTask.status).toBe(409);
    expect(cancelledTask.body.error.code).toBe("TASK_NOT_ACTIVE");
  });
});

describe("GET /api/v1/reassignment-requests", () => {
  it("scopes listings by role and supports status filters and pagination", async () => {
    const taskA = await createTask(tokens.supervisorA, staffA1.id, "Task A");
    const taskB = await createTask(tokens.supervisorB, staffB1.id, "Task B");
    const requestA = await createRequest(tokens.staffA1, taskA.assignments[0]!.id);
    const requestB = await createRequest(tokens.staffB1, taskB.assignments[0]!.id);
    expect(requestA.status).toBe(201);
    expect(requestB.status).toBe(201);

    const unauthenticated = await request(app).get(
      "/api/v1/reassignment-requests",
    );
    expect(unauthenticated.status).toBe(401);

    const invalidQuery = await request(app)
      .get("/api/v1/reassignment-requests?status=bogus")
      .set("Authorization", bearer(tokens.superAdmin));
    expect(invalidQuery.status).toBe(400);
    expect(invalidQuery.body.error.code).toBe("VALIDATION_ERROR");

    const staffA1List = await request(app)
      .get("/api/v1/reassignment-requests")
      .set("Authorization", bearer(tokens.staffA1));
    expect(staffA1List.status).toBe(200);
    expect(staffA1List.body.data).toHaveLength(1);
    expect(staffA1List.body.data[0].id).toBe(requestA.body.data.id);

    const staffB1List = await request(app)
      .get("/api/v1/reassignment-requests")
      .set("Authorization", bearer(tokens.staffB1));
    expect(staffB1List.status).toBe(200);
    expect(staffB1List.body.data).toHaveLength(1);
    expect(staffB1List.body.data[0].id).toBe(requestB.body.data.id);

    const staffA2List = await request(app)
      .get("/api/v1/reassignment-requests")
      .set("Authorization", bearer(tokens.staffA2));
    expect(staffA2List.status).toBe(200);
    expect(staffA2List.body.data).toEqual([]);

    const supervisorAList = await request(app)
      .get("/api/v1/reassignment-requests")
      .set("Authorization", bearer(tokens.supervisorA));
    expect(supervisorAList.status).toBe(200);
    expect(supervisorAList.body.data.map((item: { id: string }) => item.id)).toEqual([
      requestA.body.data.id,
    ]);

    const supervisorBList = await request(app)
      .get("/api/v1/reassignment-requests")
      .set("Authorization", bearer(tokens.supervisorB));
    expect(supervisorBList.status).toBe(200);
    expect(supervisorBList.body.data.map((item: { id: string }) => item.id)).toEqual([
      requestB.body.data.id,
    ]);

    const superAdminList = await request(app)
      .get("/api/v1/reassignment-requests")
      .set("Authorization", bearer(tokens.superAdmin));
    expect(superAdminList.status).toBe(200);
    expect(superAdminList.body.data).toHaveLength(2);
    expect(superAdminList.body.meta.pagination).toEqual({
      page: 1,
      limit: 20,
      total: 2,
      totalPages: 1,
    });

    const paginated = await request(app)
      .get("/api/v1/reassignment-requests?page=1&limit=1")
      .set("Authorization", bearer(tokens.superAdmin));
    expect(paginated.status).toBe(200);
    expect(paginated.body.data).toHaveLength(1);
    expect(paginated.body.meta.pagination).toEqual({
      page: 1,
      limit: 1,
      total: 2,
      totalPages: 2,
    });

    const approved = await decideRequest(
      tokens.supervisorA,
      requestA.body.data.id,
      "approved",
      "Approved because of workload",
    );
    expect(approved.status).toBe(200);

    const approvedOnly = await request(app)
      .get("/api/v1/reassignment-requests?status=approved")
      .set("Authorization", bearer(tokens.superAdmin));
    expect(approvedOnly.status).toBe(200);
    expect(approvedOnly.body.data.map((item: { id: string }) => item.id)).toEqual([
      requestA.body.data.id,
    ]);

    const pendingOnly = await request(app)
      .get("/api/v1/reassignment-requests?status=pending")
      .set("Authorization", bearer(tokens.superAdmin));
    expect(pendingOnly.status).toBe(200);
    expect(pendingOnly.body.data.map((item: { id: string }) => item.id)).toEqual([
      requestB.body.data.id,
    ]);
  });
});

describe("PATCH /api/v1/reassignment-requests/:id", () => {
  it("allows the responsible supervisor to approve without auto-reassigning", async () => {
    const task = await createTask(tokens.supervisorA, staffA1.id);
    const assignmentId = task.assignments[0]!.id;
    const requestResponse = await createRequest(tokens.staffA1, assignmentId);
    const requestId = requestResponse.body.data.id;

    const unauthenticated = await request(app)
      .patch(`/api/v1/reassignment-requests/${requestId}`)
      .send({ status: "approved" });
    expect(unauthenticated.status).toBe(401);

    const selfApproval = await decideRequest(
      tokens.staffA1,
      requestId,
      "approved",
    );
    expect(selfApproval.status).toBe(403);

    const otherStaff = await decideRequest(tokens.staffA2, requestId, "approved");
    expect(otherStaff.status).toBe(403);

    const otherSupervisor = await decideRequest(
      tokens.supervisorB,
      requestId,
      "approved",
    );
    expect(otherSupervisor.status).toBe(403);

    const approved = await decideRequest(
      tokens.supervisorA,
      requestId,
      "approved",
      "Approved due to workload",
    );
    expect(approved.status).toBe(200);
    expect(approved.body.data).toMatchObject({
      id: requestId,
      status: "approved",
      reviewedBy: supervisorA.id,
      decisionNote: "Approved due to workload",
    });
    expect(approved.body.data.reviewedAt).toEqual(expect.any(String));

    const assignmentAfterApproval = (await db.select().from(taskAssignments))[0]!;
    expect(assignmentAfterApproval).toMatchObject({
      id: assignmentId,
      employeeId: staffA1.id,
      status: "assigned",
    });
    expect(await db.select().from(taskAssignments)).toHaveLength(1);

    const history = await db.select().from(taskHistory);
    expect(
      history.find((entry) => entry.action === "reassignment_request_approved"),
    ).toMatchObject({
      taskId: task.id,
      assignmentId,
      actorId: supervisorA.id,
      reason: "Approved due to workload",
      previousValues: { status: "pending" },
      newValues: { status: "approved", requestId },
    });

    const secondDecision = await decideRequest(
      tokens.supervisorA,
      requestId,
      "rejected",
    );
    expect(secondDecision.status).toBe(409);
    expect(secondDecision.body.error.code).toBe(
      "REASSIGNMENT_REQUEST_NOT_PENDING",
    );

    const reassigned = await request(app)
      .post(`/api/v1/assignments/${assignmentId}/reassign`)
      .set("Authorization", bearer(tokens.supervisorA))
      .send({
        employeeId: staffA2.id,
        reason: "Approved request actioned",
      });
    expect(reassigned.status).toBe(201);
    expect(reassigned.body.data.employeeId).toBe(staffA2.id);
  });

  it("supports rejection, requester withdrawal and super_admin intervention", async () => {
    const task = await createTask(tokens.supervisorA, staffA1.id);
    const assignmentId = task.assignments[0]!.id;

    const firstRequest = await createRequest(tokens.staffA1, assignmentId);
    const rejected = await decideRequest(
      tokens.supervisorA,
      firstRequest.body.data.id,
      "rejected",
      "Coverage can be arranged",
    );
    expect(rejected.status).toBe(200);
    expect(rejected.body.data).toMatchObject({
      status: "rejected",
      reviewedBy: supervisorA.id,
      decisionNote: "Coverage can be arranged",
    });
    const historyAfterReject = await db.select().from(taskHistory);
    expect(
      historyAfterReject.find(
        (entry) => entry.action === "reassignment_request_rejected",
      ),
    ).toMatchObject({
      assignmentId,
      actorId: supervisorA.id,
      reason: "Coverage can be arranged",
    });

    const secondRequest = await createRequest(tokens.staffA1, assignmentId);
    expect(secondRequest.status).toBe(201);

    const managedWithdraw = await decideRequest(
      tokens.supervisorA,
      secondRequest.body.data.id,
      "withdrawn",
    );
    expect(managedWithdraw.status).toBe(403);

    const otherStaffWithdraw = await decideRequest(
      tokens.staffA2,
      secondRequest.body.data.id,
      "withdrawn",
    );
    expect(otherStaffWithdraw.status).toBe(403);

    const withdrawn = await decideRequest(
      tokens.staffA1,
      secondRequest.body.data.id,
      "withdrawn",
    );
    expect(withdrawn.status).toBe(200);
    expect(withdrawn.body.data).toMatchObject({
      status: "withdrawn",
      reviewedBy: null,
      reviewedAt: null,
    });

    const thirdRequest = await createRequest(tokens.staffA1, assignmentId);
    expect(thirdRequest.status).toBe(201);
    const superAdminApproved = await decideRequest(
      tokens.superAdmin,
      thirdRequest.body.data.id,
      "approved",
      "Owner intervention",
    );
    expect(superAdminApproved.status).toBe(200);
    expect(superAdminApproved.body.data).toMatchObject({
      status: "approved",
      reviewedBy: superAdmin.id,
      decisionNote: "Owner intervention",
    });
  });

  it("rejects invalid decisions and approval of inactive assignments", async () => {
    const task = await createTask(tokens.supervisorA, staffA1.id);
    const assignmentId = task.assignments[0]!.id;
    const requestResponse = await createRequest(tokens.staffA1, assignmentId);
    const requestId = requestResponse.body.data.id;

    const unknown = await request(app)
      .patch("/api/v1/reassignment-requests/00000000-0000-4000-8000-000000000000")
      .set("Authorization", bearer(tokens.supervisorA))
      .send({ status: "approved" });
    expect(unknown.status).toBe(404);
    expect(unknown.body.error.code).toBe("REASSIGNMENT_REQUEST_NOT_FOUND");

    const invalidId = await request(app)
      .patch("/api/v1/reassignment-requests/not-a-uuid")
      .set("Authorization", bearer(tokens.supervisorA))
      .send({ status: "approved" });
    expect(invalidId.status).toBe(400);
    expect(invalidId.body.error.code).toBe("VALIDATION_ERROR");

    const invalidStatus = await decideRequest(
      tokens.supervisorA,
      requestId,
      "pending" as never,
    );
    expect(invalidStatus.status).toBe(400);
    expect(invalidStatus.body.error.code).toBe("VALIDATION_ERROR");

    await request(app)
      .post(`/api/v1/assignments/${assignmentId}/cancel`)
      .set("Authorization", bearer(tokens.supervisorA))
      .send({ reason: "Assignment cancelled" });

    const approveInactive = await decideRequest(
      tokens.supervisorA,
      requestId,
      "approved",
    );
    expect(approveInactive.status).toBe(409);
    expect(approveInactive.body.error.code).toBe("ASSIGNMENT_NOT_ACTIVE");

    const rejectInactive = await decideRequest(
      tokens.supervisorA,
      requestId,
      "rejected",
      "No longer needed",
    );
    expect(rejectInactive.status).toBe(200);

    const secondTask = await createTask(tokens.supervisorA, staffA1.id);
    const secondRequest = await createRequest(
      tokens.staffA1,
      secondTask.assignments[0]!.id,
    );
    await request(app)
      .post(`/api/v1/tasks/${secondTask.id}/cancel`)
      .set("Authorization", bearer(tokens.supervisorA))
      .send({ reason: "Task cancelled" });

    const approveCancelledTask = await decideRequest(
      tokens.supervisorA,
      secondRequest.body.data.id,
      "approved",
    );
    expect(approveCancelledTask.status).toBe(409);
    expect(approveCancelledTask.body.error.code).toBe("TASK_NOT_ACTIVE");
  });
});
