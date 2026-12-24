import { eq, sql } from "drizzle-orm";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../../src/app/app.js";
import { db, pool } from "../../src/db/index.js";
import {
  departments,
  notifications,
  performanceEvaluations,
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

let deptA: typeof departments.$inferSelect;
let deptB: typeof departments.$inferSelect;
let superAdmin: typeof users.$inferSelect;
let supervisorA: typeof users.$inferSelect;
let supervisorA2: typeof users.$inferSelect;
let supervisorB: typeof users.$inferSelect;
let staffA1: typeof users.$inferSelect;
let staffA2: typeof users.$inferSelect;
let staffB1: typeof users.$inferSelect;
let inactiveStaffA: typeof users.$inferSelect;
let demotedSupervisor: typeof users.$inferSelect;

let tokens: {
  superAdmin: string;
  supervisorA: string;
  supervisorA2: string;
  supervisorB: string;
  staffA1: string;
  staffA2: string;
  staffB1: string;
  demotedSupervisor: string;
};

function evaluationBody(overrides: Record<string, unknown> = {}) {
  return {
    employeeId: staffA1.id,
    periodStart: "2026-01-01",
    periodEnd: "2026-01-31",
    workQuality: 4,
    reliability: 3,
    communication: 5,
    initiative: 2,
    comments: "Reliable and thorough",
    ...overrides,
  };
}

function createEvaluation(
  token: string,
  overrides: Record<string, unknown> = {},
) {
  return request(app)
    .post("/api/v1/performance-evaluations")
    .set("Authorization", bearer(token))
    .send(evaluationBody(overrides));
}

async function createEvaluationId(
  token: string,
  overrides: Record<string, unknown> = {},
): Promise<string> {
  const response = await createEvaluation(token, overrides);
  expect(response.status).toBe(201);
  return response.body.data.id as string;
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
    email: "eval-superadmin@example.com",
    role: "super_admin",
    departmentId: null,
  });
  supervisorA = await createTestUser({
    passwordHash,
    firstName: "Supervisor",
    lastName: "Alpha",
    email: "eval-supervisor-a@example.com",
    role: "supervisor",
    departmentId: deptA.id,
  });
  supervisorA2 = await createTestUser({
    passwordHash,
    firstName: "Supervisor",
    lastName: "Alpha Two",
    email: "eval-supervisor-a2@example.com",
    role: "supervisor",
    departmentId: deptA.id,
  });
  supervisorB = await createTestUser({
    passwordHash,
    firstName: "Supervisor",
    lastName: "Bravo",
    email: "eval-supervisor-b@example.com",
    role: "supervisor",
    departmentId: deptB.id,
  });
  staffA1 = await createTestUser({
    passwordHash,
    firstName: "Staff",
    lastName: "Alpha One",
    email: "eval-staff-a1@example.com",
    role: "staff",
    departmentId: deptA.id,
  });
  staffA2 = await createTestUser({
    passwordHash,
    firstName: "Staff",
    lastName: "Alpha Two",
    email: "eval-staff-a2@example.com",
    role: "staff",
    departmentId: deptA.id,
  });
  staffB1 = await createTestUser({
    passwordHash,
    firstName: "Staff",
    lastName: "Bravo One",
    email: "eval-staff-b1@example.com",
    role: "staff",
    departmentId: deptB.id,
  });
  inactiveStaffA = await createTestUser({
    passwordHash,
    firstName: "Inactive",
    lastName: "Staff",
    email: "eval-inactive-a@example.com",
    role: "staff",
    departmentId: deptA.id,
    isActive: false,
  });
  demotedSupervisor = await createTestUser({
    passwordHash,
    firstName: "Demoted",
    lastName: "Supervisor",
    email: "eval-demoted-supervisor@example.com",
    role: "supervisor",
    departmentId: deptA.id,
  });

  tokens = {
    superAdmin: (await loginAs(app, superAdmin.email)).accessToken,
    supervisorA: (await loginAs(app, supervisorA.email)).accessToken,
    supervisorA2: (await loginAs(app, supervisorA2.email)).accessToken,
    supervisorB: (await loginAs(app, supervisorB.email)).accessToken,
    staffA1: (await loginAs(app, staffA1.email)).accessToken,
    staffA2: (await loginAs(app, staffA2.email)).accessToken,
    staffB1: (await loginAs(app, staffB1.email)).accessToken,
    demotedSupervisor: (await loginAs(app, demotedSupervisor.email))
      .accessToken,
  };
});

beforeEach(async () => {
  await pool.query(
    "TRUNCATE TABLE performance_evaluations, notifications RESTART IDENTITY CASCADE",
  );
});

afterAll(async () => {
  await truncateOrganizationTables();
  await pool.end();
});

describe("performance evaluation access and validation", () => {
  it("requires authentication", async () => {
    const response = await request(app).get(
      `/api/v1/performance-evaluations?employeeId=${staffA1.id}`,
    );
    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe("UNAUTHORIZED");
  });

  it("forbids staff from creating and requires employeeId for listing", async () => {
    const createAttempt = await createEvaluation(tokens.staffA1);
    expect(createAttempt.status).toBe(403);
    expect(createAttempt.body.error.code).toBe("FORBIDDEN");

    const missingEmployeeId = await request(app)
      .get("/api/v1/performance-evaluations")
      .set("Authorization", bearer(tokens.superAdmin));
    expect(missingEmployeeId.status).toBe(400);
    expect(missingEmployeeId.body.error.code).toBe("VALIDATION_ERROR");
  });

  it("validates ratings, dates, comments and required fields", async () => {
    const invalidBodies = [
      { workQuality: 0 },
      { reliability: 6 },
      { communication: 3.5 },
      { initiative: "4" },
      { periodStart: "2026-02-30" },
      { periodEnd: "2026-13-01" },
      { periodStart: "2026-02-01", periodEnd: "2026-01-01" },
      { comments: "x".repeat(4001) },
      { workQuality: undefined },
    ];

    for (const overrides of invalidBodies) {
      const response = await request(app)
        .post("/api/v1/performance-evaluations")
        .set("Authorization", bearer(tokens.supervisorA))
        .send(evaluationBody(overrides));
      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
      expect(response.body.error.code).toBe("VALIDATION_ERROR");
    }
  });
});

describe("POST /api/v1/performance-evaluations", () => {
  it("allows a supervisor to evaluate active staff in their department", async () => {
    const response = await createEvaluation(tokens.supervisorA, {
      comments: "  Reliable and thorough  ",
    });

    expect(response.status).toBe(201);
    expect(response.body.success).toBe(true);
    expect(response.body.data).toMatchObject({
      employeeId: staffA1.id,
      evaluatorId: supervisorA.id,
      evaluator: {
        id: supervisorA.id,
        firstName: "Supervisor",
        lastName: "Alpha",
        email: supervisorA.email,
        role: "supervisor",
      },
      periodStart: "2026-01-01",
      periodEnd: "2026-01-31",
      workQuality: 4,
      reliability: 3,
      communication: 5,
      initiative: 2,
      comments: "Reliable and thorough",
      ownerIntervention: false,
    });
    expect(typeof response.body.data.createdAt).toBe("string");
    expect(typeof response.body.data.updatedAt).toBe("string");

    const notificationCount = await db
      .select({ count: sql<number>`cast(count(*) as int)` })
      .from(notifications);
    expect(notificationCount[0]?.count).toBe(0);
  });

  it("rejects duplicate evaluator/employee/period tuples", async () => {
    const first = await createEvaluation(tokens.supervisorA);
    expect(first.status).toBe(201);

    const duplicate = await createEvaluation(tokens.supervisorA);
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.error.code).toBe("EVALUATION_EXISTS");
  });

  it("allows super_admin owner intervention on any active employee", async () => {
    const staffResponse = await createEvaluation(tokens.superAdmin, {
      employeeId: staffB1.id,
    });
    expect(staffResponse.status).toBe(201);
    expect(staffResponse.body.data.ownerIntervention).toBe(true);
    expect(staffResponse.body.data.evaluatorId).toBe(superAdmin.id);

    const supervisorResponse = await createEvaluation(tokens.superAdmin, {
      employeeId: supervisorA2.id,
    });
    expect(supervisorResponse.status).toBe(201);
    expect(supervisorResponse.body.data.ownerIntervention).toBe(true);
  });

  it("enforces evaluator scope, role, active status and self rules", async () => {
    const otherDepartment = await createEvaluation(tokens.supervisorA, {
      employeeId: staffB1.id,
    });
    expect(otherDepartment.status).toBe(403);
    expect(otherDepartment.body.error.code).toBe("FORBIDDEN");

    const peerSupervisor = await createEvaluation(tokens.supervisorA, {
      employeeId: supervisorA2.id,
    });
    expect(peerSupervisor.status).toBe(403);

    const selfBySupervisor = await createEvaluation(tokens.supervisorA, {
      employeeId: supervisorA.id,
    });
    expect(selfBySupervisor.status).toBe(403);

    const selfByOwner = await createEvaluation(tokens.superAdmin, {
      employeeId: superAdmin.id,
    });
    expect(selfByOwner.status).toBe(403);

    const inactiveBySupervisor = await createEvaluation(tokens.supervisorA, {
      employeeId: inactiveStaffA.id,
    });
    expect(inactiveBySupervisor.status).toBe(409);
    expect(inactiveBySupervisor.body.error.code).toBe("EMPLOYEE_INACTIVE");

    const inactiveByOwner = await createEvaluation(tokens.superAdmin, {
      employeeId: inactiveStaffA.id,
    });
    expect(inactiveByOwner.status).toBe(409);
    expect(inactiveByOwner.body.error.code).toBe("EMPLOYEE_INACTIVE");

    const missing = await createEvaluation(tokens.supervisorA, {
      employeeId: "00000000-0000-4000-8000-000000000000",
    });
    expect(missing.status).toBe(404);
    expect(missing.body.error.code).toBe("USER_NOT_FOUND");
  });
});

describe("GET /api/v1/performance-evaluations", () => {
  it("lists evaluations for an in-scope employee with ordering and pagination", async () => {
    const february = await createEvaluationId(tokens.supervisorA, {
      periodStart: "2026-02-01",
      periodEnd: "2026-02-28",
    });
    const januarySupervisor = await createEvaluationId(tokens.supervisorA, {
      periodStart: "2026-01-01",
      periodEnd: "2026-01-31",
    });
    const januaryOwner = await createEvaluationId(tokens.superAdmin, {
      periodStart: "2026-01-01",
      periodEnd: "2026-01-31",
    });

    await db
      .update(performanceEvaluations)
      .set({ createdAt: new Date("2026-03-01T00:00:00.000Z") })
      .where(eq(performanceEvaluations.id, januarySupervisor));
    await db
      .update(performanceEvaluations)
      .set({ createdAt: new Date("2026-03-02T00:00:00.000Z") })
      .where(eq(performanceEvaluations.id, januaryOwner));

    const response = await request(app)
      .get(`/api/v1/performance-evaluations?employeeId=${staffA1.id}`)
      .set("Authorization", bearer(tokens.supervisorA));

    expect(response.status).toBe(200);
    expect(
      response.body.data.evaluations.map((entry: { id: string }) => entry.id),
    ).toEqual([february, januaryOwner, januarySupervisor]);
    expect(response.body.meta.pagination).toEqual({
      page: 1,
      limit: 20,
      total: 3,
      totalPages: 1,
    });

    const pageOne = await request(app)
      .get(
        `/api/v1/performance-evaluations?employeeId=${staffA1.id}&page=1&limit=2`,
      )
      .set("Authorization", bearer(tokens.supervisorA));
    expect(
      pageOne.body.data.evaluations.map((entry: { id: string }) => entry.id),
    ).toEqual([february, januaryOwner]);
    expect(pageOne.body.meta.pagination).toEqual({
      page: 1,
      limit: 2,
      total: 3,
      totalPages: 2,
    });

    const pageTwo = await request(app)
      .get(
        `/api/v1/performance-evaluations?employeeId=${staffA1.id}&page=2&limit=2`,
      )
      .set("Authorization", bearer(tokens.supervisorA));
    expect(
      pageTwo.body.data.evaluations.map((entry: { id: string }) => entry.id),
    ).toEqual([januarySupervisor]);
  });

  it("applies view scope for list requests", async () => {
    await createEvaluationId(tokens.supervisorA);

    const ownStaff = await request(app)
      .get(`/api/v1/performance-evaluations?employeeId=${staffA1.id}`)
      .set("Authorization", bearer(tokens.staffA1));
    expect(ownStaff.status).toBe(200);
    expect(ownStaff.body.data.evaluations).toHaveLength(1);

    const otherStaff = await request(app)
      .get(`/api/v1/performance-evaluations?employeeId=${staffA1.id}`)
      .set("Authorization", bearer(tokens.staffA2));
    expect(otherStaff.status).toBe(403);

    const otherSupervisor = await request(app)
      .get(`/api/v1/performance-evaluations?employeeId=${staffA1.id}`)
      .set("Authorization", bearer(tokens.supervisorB));
    expect(otherSupervisor.status).toBe(403);

    const owner = await request(app)
      .get(`/api/v1/performance-evaluations?employeeId=${staffA1.id}`)
      .set("Authorization", bearer(tokens.superAdmin));
    expect(owner.status).toBe(200);

    const missing = await request(app)
      .get(
        "/api/v1/performance-evaluations?employeeId=00000000-0000-4000-8000-000000000000",
      )
      .set("Authorization", bearer(tokens.superAdmin));
    expect(missing.status).toBe(404);
    expect(missing.body.error.code).toBe("USER_NOT_FOUND");
  });
});

describe("GET /api/v1/performance-evaluations/:id", () => {
  it("returns a single evaluation to permitted viewers and 403 otherwise", async () => {
    const id = await createEvaluationId(tokens.supervisorA);

    for (const token of [
      tokens.superAdmin,
      tokens.supervisorA,
      tokens.staffA1,
    ]) {
      const response = await request(app)
        .get(`/api/v1/performance-evaluations/${id}`)
        .set("Authorization", bearer(token));
      expect(response.status).toBe(200);
      expect(response.body.data.id).toBe(id);
    }

    for (const token of [tokens.supervisorB, tokens.staffA2, tokens.staffB1]) {
      const response = await request(app)
        .get(`/api/v1/performance-evaluations/${id}`)
        .set("Authorization", bearer(token));
      expect(response.status).toBe(403);
      expect(response.body.error.code).toBe("FORBIDDEN");
    }
  });

  it("validates ids and returns 404 for missing evaluations", async () => {
    const invalid = await request(app)
      .get("/api/v1/performance-evaluations/not-a-uuid")
      .set("Authorization", bearer(tokens.superAdmin));
    expect(invalid.status).toBe(400);
    expect(invalid.body.error.code).toBe("VALIDATION_ERROR");

    const missing = await request(app)
      .get(
        "/api/v1/performance-evaluations/00000000-0000-4000-8000-000000000000",
      )
      .set("Authorization", bearer(tokens.superAdmin));
    expect(missing.status).toBe(404);
    expect(missing.body.error.code).toBe("EVALUATION_NOT_FOUND");
  });
});

describe("PATCH /api/v1/performance-evaluations/:id", () => {
  it("allows the original evaluator to update ratings, comments and period", async () => {
    const id = await createEvaluationId(tokens.supervisorA);

    const response = await request(app)
      .patch(`/api/v1/performance-evaluations/${id}`)
      .set("Authorization", bearer(tokens.supervisorA))
      .send({
        workQuality: 5,
        comments: null,
        periodStart: "2026-02-01",
        periodEnd: "2026-02-28",
      });

    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({
      id,
      workQuality: 5,
      reliability: 3,
      communication: 5,
      initiative: 2,
      comments: null,
      periodStart: "2026-02-01",
      periodEnd: "2026-02-28",
    });
  });

  it("validates update payloads", async () => {
    const id = await createEvaluationId(tokens.supervisorA);

    const invalidBodies = [
      {},
      { workQuality: 6 },
      { reliability: 0 },
      { periodStart: "2026-02-01" },
      { periodEnd: "2026-02-28" },
      { periodStart: "2026-03-01", periodEnd: "2026-02-01" },
      { comments: "x".repeat(4001) },
    ];

    for (const body of invalidBodies) {
      const response = await request(app)
        .patch(`/api/v1/performance-evaluations/${id}`)
        .set("Authorization", bearer(tokens.supervisorA))
        .send(body);
      expect(response.status).toBe(400);
      expect(response.body.error.code).toBe("VALIDATION_ERROR");
    }
  });

  it("rejects non-authors and duplicate periods", async () => {
    const january = await createEvaluationId(tokens.supervisorA);
    const february = await createEvaluationId(tokens.supervisorA, {
      periodStart: "2026-02-01",
      periodEnd: "2026-02-28",
    });

    const ownerAttempt = await request(app)
      .patch(`/api/v1/performance-evaluations/${january}`)
      .set("Authorization", bearer(tokens.superAdmin))
      .send({ workQuality: 1 });
    expect(ownerAttempt.status).toBe(403);
    expect(ownerAttempt.body.error.code).toBe("FORBIDDEN");

    const otherSupervisorAttempt = await request(app)
      .patch(`/api/v1/performance-evaluations/${january}`)
      .set("Authorization", bearer(tokens.supervisorB))
      .send({ workQuality: 1 });
    expect(otherSupervisorAttempt.status).toBe(403);

    const staffAttempt = await request(app)
      .patch(`/api/v1/performance-evaluations/${january}`)
      .set("Authorization", bearer(tokens.staffA1))
      .send({ workQuality: 1 });
    expect(staffAttempt.status).toBe(403);

    const conflict = await request(app)
      .patch(`/api/v1/performance-evaluations/${february}`)
      .set("Authorization", bearer(tokens.supervisorA))
      .send({ periodStart: "2026-01-01", periodEnd: "2026-01-31" });
    expect(conflict.status).toBe(409);
    expect(conflict.body.error.code).toBe("EVALUATION_EXISTS");
  });

  it("rejects a former evaluator who no longer holds evaluate permission", async () => {
    const id = await createEvaluationId(tokens.demotedSupervisor, {
      employeeId: staffA2.id,
    });

    await db
      .update(users)
      .set({ role: "staff" })
      .where(eq(users.id, demotedSupervisor.id));

    try {
      const patchAttempt = await request(app)
        .patch(`/api/v1/performance-evaluations/${id}`)
        .set("Authorization", bearer(tokens.demotedSupervisor))
        .send({ workQuality: 2 });
      expect(patchAttempt.status).toBe(403);
      expect(patchAttempt.body.error.code).toBe("FORBIDDEN");

      const deleteAttempt = await request(app)
        .delete(`/api/v1/performance-evaluations/${id}`)
        .set("Authorization", bearer(tokens.demotedSupervisor));
      expect(deleteAttempt.status).toBe(403);
      expect(deleteAttempt.body.error.code).toBe("FORBIDDEN");
    } finally {
      await db
        .update(users)
        .set({ role: "supervisor" })
        .where(eq(users.id, demotedSupervisor.id));
    }
  });

  it("returns 404 for a missing evaluation", async () => {
    const response = await request(app)
      .patch(
        "/api/v1/performance-evaluations/00000000-0000-4000-8000-000000000000",
      )
      .set("Authorization", bearer(tokens.supervisorA))
      .send({ workQuality: 3 });
    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe("EVALUATION_NOT_FOUND");
  });
});

describe("DELETE /api/v1/performance-evaluations/:id", () => {
  it("allows the original evaluator to delete and returns 204", async () => {
    const id = await createEvaluationId(tokens.supervisorA);

    const response = await request(app)
      .delete(`/api/v1/performance-evaluations/${id}`)
      .set("Authorization", bearer(tokens.supervisorA));
    expect(response.status).toBe(204);

    const getAfter = await request(app)
      .get(`/api/v1/performance-evaluations/${id}`)
      .set("Authorization", bearer(tokens.superAdmin));
    expect(getAfter.status).toBe(404);
    expect(getAfter.body.error.code).toBe("EVALUATION_NOT_FOUND");

    const list = await request(app)
      .get(`/api/v1/performance-evaluations?employeeId=${staffA1.id}`)
      .set("Authorization", bearer(tokens.supervisorA));
    expect(list.body.data.evaluations).toEqual([]);
  });

  it("rejects non-authors and staff", async () => {
    const id = await createEvaluationId(tokens.supervisorA);

    for (const token of [
      tokens.superAdmin,
      tokens.supervisorB,
      tokens.staffA1,
    ]) {
      const response = await request(app)
        .delete(`/api/v1/performance-evaluations/${id}`)
        .set("Authorization", bearer(token));
      expect(response.status).toBe(403);
      expect(response.body.error.code).toBe("FORBIDDEN");
    }

    const stillExists = await request(app)
      .get(`/api/v1/performance-evaluations/${id}`)
      .set("Authorization", bearer(tokens.supervisorA));
    expect(stillExists.status).toBe(200);
  });

  it("returns 404 for a missing evaluation", async () => {
    const response = await request(app)
      .delete(
        "/api/v1/performance-evaluations/00000000-0000-4000-8000-000000000000",
      )
      .set("Authorization", bearer(tokens.supervisorA));
    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe("EVALUATION_NOT_FOUND");
  });
});
