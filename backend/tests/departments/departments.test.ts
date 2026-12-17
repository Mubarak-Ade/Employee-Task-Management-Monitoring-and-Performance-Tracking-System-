import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { createApp } from "../../src/app/app.js";
import { db, pool } from "../../src/db/index.js";
import { departments, users } from "../../src/db/schema/index.js";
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
let supervisorB: typeof users.$inferSelect;
let staffA: typeof users.$inferSelect;
let superAdminToken: string;
let supervisorAToken: string;
let staffAToken: string;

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
  staffA = await createTestUser({
    passwordHash,
    firstName: "Staff",
    lastName: "Alpha",
    email: "staff-a@example.com",
    role: "staff",
    departmentId: deptA.id,
  });

  superAdminToken = (await loginAs(app, superAdmin.email)).accessToken;
  supervisorAToken = (await loginAs(app, supervisorA.email)).accessToken;
  staffAToken = (await loginAs(app, staffA.email)).accessToken;
});

afterAll(async () => {
  await truncateOrganizationTables();
  await pool.end();
});

describe("GET /api/v1/departments", () => {
  it("requires authentication", async () => {
    const response = await request(app).get("/api/v1/departments");
    expect(response.status).toBe(401);
  });

  it("returns all departments to super_admin with filtering and pagination", async () => {
    const all = await request(app)
      .get("/api/v1/departments")
      .set("Authorization", bearer(superAdminToken));

    expect(all.status).toBe(200);
    expect(all.body.data).toHaveLength(2);
    expect(all.body.meta.pagination).toEqual({
      page: 1,
      limit: 20,
      total: 2,
      totalPages: 1,
    });

    const searched = await request(app)
      .get("/api/v1/departments?search=DEPB")
      .set("Authorization", bearer(superAdminToken));

    expect(searched.status).toBe(200);
    expect(searched.body.data).toHaveLength(1);
    expect(searched.body.data[0].id).toBe(deptB.id);
  });

  it("scopes supervisor listings to their own department", async () => {
    const response = await request(app)
      .get("/api/v1/departments")
      .set("Authorization", bearer(supervisorAToken));

    expect(response.status).toBe(200);
    expect(response.body.data).toHaveLength(1);
    expect(response.body.data[0].id).toBe(deptA.id);
    expect(response.body.meta.pagination.total).toBe(1);
  });

  it("forbids staff from listing departments", async () => {
    const response = await request(app)
      .get("/api/v1/departments")
      .set("Authorization", bearer(staffAToken));

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe("FORBIDDEN");
  });

  it("validates query parameters", async () => {
    const response = await request(app)
      .get("/api/v1/departments?page=0&isActive=maybe")
      .set("Authorization", bearer(superAdminToken));

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("VALIDATION_ERROR");
  });
});

describe("POST /api/v1/departments", () => {
  it("allows super_admin to create a department with a normalized code", async () => {
    const response = await request(app)
      .post("/api/v1/departments")
      .set("Authorization", bearer(superAdminToken))
      .send({
        name: "  New Department  ",
        code: " new1 ",
        description: "Handles new work",
      });

    expect(response.status).toBe(201);
    expect(response.body.data).toMatchObject({
      name: "New Department",
      code: "NEW1",
      description: "Handles new work",
      managerId: null,
      isActive: true,
    });
  });

  it("rejects duplicate names, codes and manager assignment at creation", async () => {
    const duplicateName = await request(app)
      .post("/api/v1/departments")
      .set("Authorization", bearer(superAdminToken))
      .send({ name: "Department A", code: "UNIQUE1" });

    expect(duplicateName.status).toBe(409);
    expect(duplicateName.body.error.code).toBe("DEPARTMENT_CONFLICT");

    const duplicateCode = await request(app)
      .post("/api/v1/departments")
      .set("Authorization", bearer(superAdminToken))
      .send({ name: "Unique Name", code: "DEPA" });

    expect(duplicateCode.status).toBe(409);
    expect(duplicateCode.body.error.code).toBe("DEPARTMENT_CONFLICT");

    const managerAtCreation = await request(app)
      .post("/api/v1/departments")
      .set("Authorization", bearer(superAdminToken))
      .send({
        name: "Managed Department",
        code: "MGD",
        managerId: supervisorA.id,
      });

    expect(managerAtCreation.status).toBe(400);
    expect(managerAtCreation.body.error.code).toBe("INVALID_MANAGER");
  });

  it("forbids non-super_admin users and validates request bodies", async () => {
    const supervisorAttempt = await request(app)
      .post("/api/v1/departments")
      .set("Authorization", bearer(supervisorAToken))
      .send({ name: "Forbidden Department", code: "FORBID" });

    expect(supervisorAttempt.status).toBe(403);

    const staffAttempt = await request(app)
      .post("/api/v1/departments")
      .set("Authorization", bearer(staffAToken))
      .send({ name: "Forbidden Department", code: "FORBID" });

    expect(staffAttempt.status).toBe(403);

    const invalid = await request(app)
      .post("/api/v1/departments")
      .set("Authorization", bearer(superAdminToken))
      .send({ name: "", code: "bad code!" });

    expect(invalid.status).toBe(400);
    expect(invalid.body.error.code).toBe("VALIDATION_ERROR");
  });
});

describe("PATCH /api/v1/departments/:id", () => {
  it("allows super_admin to update department details", async () => {
    const response = await request(app)
      .patch(`/api/v1/departments/${deptB.id}`)
      .set("Authorization", bearer(superAdminToken))
      .send({
        description: "Updated description",
        isActive: false,
      });

    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({
      id: deptB.id,
      description: "Updated description",
      isActive: false,
    });

    const reactivated = await request(app)
      .patch(`/api/v1/departments/${deptB.id}`)
      .set("Authorization", bearer(superAdminToken))
      .send({ isActive: true });
    expect(reactivated.status).toBe(200);
    expect(reactivated.body.data.isActive).toBe(true);
  });

  it("rejects conflicts, missing departments, invalid ids and empty bodies", async () => {
    const duplicateName = await request(app)
      .patch(`/api/v1/departments/${deptB.id}`)
      .set("Authorization", bearer(superAdminToken))
      .send({ name: "Department A" });

    expect(duplicateName.status).toBe(409);
    expect(duplicateName.body.error.code).toBe("DEPARTMENT_CONFLICT");

    const duplicateCode = await request(app)
      .patch(`/api/v1/departments/${deptB.id}`)
      .set("Authorization", bearer(superAdminToken))
      .send({ code: "DEPA" });

    expect(duplicateCode.status).toBe(409);
    expect(duplicateCode.body.error.code).toBe("DEPARTMENT_CONFLICT");

    const notFound = await request(app)
      .patch("/api/v1/departments/00000000-0000-4000-8000-000000000000")
      .set("Authorization", bearer(superAdminToken))
      .send({ name: "Missing" });

    expect(notFound.status).toBe(404);
    expect(notFound.body.error.code).toBe("DEPARTMENT_NOT_FOUND");

    const invalidId = await request(app)
      .patch("/api/v1/departments/not-a-uuid")
      .set("Authorization", bearer(superAdminToken))
      .send({ name: "Invalid" });

    expect(invalidId.status).toBe(400);
    expect(invalidId.body.error.code).toBe("VALIDATION_ERROR");

    const emptyBody = await request(app)
      .patch(`/api/v1/departments/${deptA.id}`)
      .set("Authorization", bearer(superAdminToken))
      .send({});
    expect(emptyBody.status).toBe(400);
    expect(emptyBody.body.error.code).toBe("VALIDATION_ERROR");

    const forbidden = await request(app)
      .patch(`/api/v1/departments/${deptA.id}`)
      .set("Authorization", bearer(supervisorAToken))
      .send({ description: "Not allowed" });
    expect(forbidden.status).toBe(403);
  });

  it("validates and manages the department manager relationship", async () => {
    const staffManager = await request(app)
      .patch(`/api/v1/departments/${deptA.id}`)
      .set("Authorization", bearer(superAdminToken))
      .send({ managerId: staffA.id });

    expect(staffManager.status).toBe(400);
    expect(staffManager.body.error.code).toBe("INVALID_MANAGER");

    const otherDepartmentSupervisor = await request(app)
      .patch(`/api/v1/departments/${deptA.id}`)
      .set("Authorization", bearer(superAdminToken))
      .send({ managerId: supervisorB.id });

    expect(otherDepartmentSupervisor.status).toBe(400);
    expect(otherDepartmentSupervisor.body.error.code).toBe("INVALID_MANAGER");

    const unknownManager = await request(app)
      .patch(`/api/v1/departments/${deptA.id}`)
      .set("Authorization", bearer(superAdminToken))
      .send({ managerId: "00000000-0000-4000-8000-000000000000" });

    expect(unknownManager.status).toBe(400);
    expect(unknownManager.body.error.code).toBe("INVALID_MANAGER");

    const assigned = await request(app)
      .patch(`/api/v1/departments/${deptA.id}`)
      .set("Authorization", bearer(superAdminToken))
      .send({ managerId: supervisorA.id });

    expect(assigned.status).toBe(200);
    expect(assigned.body.data.managerId).toBe(supervisorA.id);

    const cleared = await request(app)
      .patch(`/api/v1/departments/${deptA.id}`)
      .set("Authorization", bearer(superAdminToken))
      .send({ managerId: null });

    expect(cleared.status).toBe(200);
    expect(cleared.body.data.managerId).toBeNull();

    const inactiveSupervisor = await createTestUser({
      passwordHash: await hashPassword(TEST_PASSWORD),
      firstName: "Inactive",
      lastName: "Supervisor",
      email: "inactive-supervisor@example.com",
      role: "supervisor",
      departmentId: deptA.id,
      isActive: false,
    });

    const inactiveManager = await request(app)
      .patch(`/api/v1/departments/${deptA.id}`)
      .set("Authorization", bearer(superAdminToken))
      .send({ managerId: inactiveSupervisor.id });

    expect(inactiveManager.status).toBe(400);
    expect(inactiveManager.body.error.code).toBe("INVALID_MANAGER");
  });

  it("rejects assigning a supervisor who already manages another department", async () => {
    await db
      .update(departments)
      .set({ managerId: supervisorA.id })
      .where(eq(departments.id, deptB.id));

    const response = await request(app)
      .patch(`/api/v1/departments/${deptA.id}`)
      .set("Authorization", bearer(superAdminToken))
      .send({ managerId: supervisorA.id });

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe("MANAGER_ALREADY_ASSIGNED");

    await db
      .update(departments)
      .set({ managerId: null })
      .where(eq(departments.id, deptB.id));
  });
});
