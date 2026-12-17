import { eq } from "drizzle-orm";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../../src/app/app.js";
import { db, pool } from "../../src/db/index.js";
import { departments, users } from "../../src/db/schema/index.js";
import { hashPassword, verifyPassword } from "../../src/modules/auth/auth.password.js";
import {
  bearer,
  createTestDepartment,
  createTestUser,
  findUserByEmail,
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
let staffB: typeof users.$inferSelect;
let passwordHash: string;

let superAdminToken: string;
let supervisorAToken: string;
let supervisorBToken: string;
let staffAToken: string;

async function insertQuickUser(
  overrides: Partial<typeof users.$inferInsert>,
): Promise<typeof users.$inferSelect> {
  return createTestUser({ passwordHash, ...overrides });
}

beforeAll(async () => {
  await truncateOrganizationTables();

  deptA = await createTestDepartment("Department A", "DEPA");
  deptB = await createTestDepartment("Department B", "DEPB");

  passwordHash = await hashPassword(TEST_PASSWORD);

  superAdmin = await insertQuickUser({
    firstName: "Super",
    lastName: "Admin",
    email: "superadmin@example.com",
    role: "super_admin",
    departmentId: null,
  });
  supervisorA = await insertQuickUser({
    firstName: "Supervisor",
    lastName: "Alpha",
    email: "supervisor-a@example.com",
    role: "supervisor",
    departmentId: deptA.id,
  });
  supervisorB = await insertQuickUser({
    firstName: "Supervisor",
    lastName: "Bravo",
    email: "supervisor-b@example.com",
    role: "supervisor",
    departmentId: deptB.id,
  });
  staffA = await insertQuickUser({
    firstName: "Staff",
    lastName: "Alpha",
    email: "staff-a@example.com",
    role: "staff",
    departmentId: deptA.id,
  });
  staffB = await insertQuickUser({
    firstName: "Staff",
    lastName: "Bravo",
    email: "staff-b@example.com",
    role: "staff",
    departmentId: deptB.id,
  });

  superAdminToken = (await loginAs(app, superAdmin.email)).accessToken;
  supervisorAToken = (await loginAs(app, supervisorA.email)).accessToken;
  supervisorBToken = (await loginAs(app, supervisorB.email)).accessToken;
  staffAToken = (await loginAs(app, staffA.email)).accessToken;
});

afterAll(async () => {
  await truncateOrganizationTables();
  await pool.end();
});

describe("GET /api/v1/users", () => {
  it("requires authentication", async () => {
    const response = await request(app).get("/api/v1/users");
    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe("UNAUTHORIZED");
  });

  it("returns all non-deleted users to super_admin with pagination and filters", async () => {
    const all = await request(app)
      .get("/api/v1/users")
      .set("Authorization", bearer(superAdminToken));

    expect(all.status).toBe(200);
    expect(all.body.data).toHaveLength(5);
    expect(all.body.meta.pagination).toEqual({
      page: 1,
      limit: 20,
      total: 5,
      totalPages: 1,
    });
    for (const user of all.body.data) {
      expect(user).not.toHaveProperty("passwordHash");
      expect(user).not.toHaveProperty("deletedAt");
    }

    const filtered = await request(app)
      .get(`/api/v1/users?role=staff&departmentId=${deptB.id}`)
      .set("Authorization", bearer(superAdminToken));

    expect(filtered.status).toBe(200);
    expect(filtered.body.data).toHaveLength(1);
    expect(filtered.body.data[0].id).toBe(staffB.id);

    const searched = await request(app)
      .get("/api/v1/users?search=Bravo")
      .set("Authorization", bearer(superAdminToken));

    expect(searched.status).toBe(200);
    expect(searched.body.data.map((u: { id: string }) => u.id)).toEqual(
      expect.arrayContaining([supervisorB.id, staffB.id]),
    );
    expect(searched.body.data).toHaveLength(2);

    const pageTwo = await request(app)
      .get("/api/v1/users?page=2&limit=2")
      .set("Authorization", bearer(superAdminToken));

    expect(pageTwo.status).toBe(200);
    expect(pageTwo.body.data).toHaveLength(2);
    expect(pageTwo.body.meta.pagination).toEqual({
      page: 2,
      limit: 2,
      total: 5,
      totalPages: 3,
    });
  });

  it("scopes supervisor listings to their own department", async () => {
    const response = await request(app)
      .get("/api/v1/users")
      .set("Authorization", bearer(supervisorAToken));

    expect(response.status).toBe(200);
    expect(response.body.data).toHaveLength(2);
    expect(
      response.body.data.every(
        (u: { departmentId: string }) => u.departmentId === deptA.id,
      ),
    ).toBe(true);
    expect(response.body.data.map((u: { id: string }) => u.id)).toEqual(
      expect.arrayContaining([supervisorA.id, staffA.id]),
    );

    const otherDepartmentFilter = await request(app)
      .get(`/api/v1/users?departmentId=${deptB.id}`)
      .set("Authorization", bearer(supervisorAToken));

    expect(otherDepartmentFilter.status).toBe(200);
    expect(otherDepartmentFilter.body.data).toHaveLength(0);
    expect(otherDepartmentFilter.body.meta.pagination.total).toBe(0);
  });

  it("scopes staff listings to only themselves", async () => {
    const response = await request(app)
      .get("/api/v1/users")
      .set("Authorization", bearer(staffAToken));

    expect(response.status).toBe(200);
    expect(response.body.data).toHaveLength(1);
    expect(response.body.data[0].id).toBe(staffA.id);
  });

  it("validates query parameters", async () => {
    const response = await request(app)
      .get("/api/v1/users?page=0&limit=500&role=owner")
      .set("Authorization", bearer(superAdminToken));

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("VALIDATION_ERROR");
  });
});

describe("GET /api/v1/users/:id", () => {
  it("allows super_admin to view any employee", async () => {
    const response = await request(app)
      .get(`/api/v1/users/${staffB.id}`)
      .set("Authorization", bearer(superAdminToken));

    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({
      id: staffB.id,
      email: staffB.email,
      departmentId: deptB.id,
    });
    expect(response.body.data).not.toHaveProperty("passwordHash");
  });

  it("allows supervisor to view employees in their department only", async () => {
    const ownDepartment = await request(app)
      .get(`/api/v1/users/${staffA.id}`)
      .set("Authorization", bearer(supervisorAToken));
    expect(ownDepartment.status).toBe(200);
    expect(ownDepartment.body.data.id).toBe(staffA.id);

    const otherDepartment = await request(app)
      .get(`/api/v1/users/${staffB.id}`)
      .set("Authorization", bearer(supervisorAToken));
    expect(otherDepartment.status).toBe(403);
    expect(otherDepartment.body.error.code).toBe("FORBIDDEN");

    const superAdminTarget = await request(app)
      .get(`/api/v1/users/${superAdmin.id}`)
      .set("Authorization", bearer(supervisorAToken));
    expect(superAdminTarget.status).toBe(403);
  });

  it("allows staff to view only themselves", async () => {
    const self = await request(app)
      .get(`/api/v1/users/${staffA.id}`)
      .set("Authorization", bearer(staffAToken));
    expect(self.status).toBe(200);

    const otherStaff = await request(app)
      .get(`/api/v1/users/${staffB.id}`)
      .set("Authorization", bearer(staffAToken));
    expect(otherStaff.status).toBe(403);

    const supervisor = await request(app)
      .get(`/api/v1/users/${supervisorA.id}`)
      .set("Authorization", bearer(staffAToken));
    expect(supervisor.status).toBe(403);
  });

  it("returns 404 for unknown users and 400 for invalid ids", async () => {
    const notFound = await request(app)
      .get("/api/v1/users/00000000-0000-4000-8000-000000000000")
      .set("Authorization", bearer(superAdminToken));
    expect(notFound.status).toBe(404);
    expect(notFound.body.error.code).toBe("USER_NOT_FOUND");

    const invalid = await request(app)
      .get("/api/v1/users/not-a-uuid")
      .set("Authorization", bearer(superAdminToken));
    expect(invalid.status).toBe(400);
    expect(invalid.body.error.code).toBe("VALIDATION_ERROR");
  });
});

describe("POST /api/v1/users", () => {
  it("allows super_admin to create a staff account with a hashed password", async () => {
    const response = await request(app)
      .post("/api/v1/users")
      .set("Authorization", bearer(superAdminToken))
      .send({
        firstName: "New",
        lastName: "Employee",
        email: "  NEW.EMPLOYEE@Example.com ",
        password: "AnotherPass123!",
        role: "staff",
        departmentId: deptA.id,
      });

    expect(response.status).toBe(201);
    expect(response.body.data).toMatchObject({
      firstName: "New",
      lastName: "Employee",
      email: "new.employee@example.com",
      role: "staff",
      departmentId: deptA.id,
      isActive: true,
    });
    expect(response.body.data).not.toHaveProperty("passwordHash");

    const stored = await findUserByEmail("new.employee@example.com");
    expect(stored?.passwordHash).toBeDefined();
    expect(stored?.passwordHash).not.toBe("AnotherPass123!");
    expect(await verifyPassword("AnotherPass123!", stored!.passwordHash)).toBe(
      true,
    );
  });

  it("allows super_admin to create a super_admin only without a department", async () => {
    const created = await request(app)
      .post("/api/v1/users")
      .set("Authorization", bearer(superAdminToken))
      .send({
        firstName: "Second",
        lastName: "Admin",
        email: "second.admin@example.com",
        password: "AnotherPass123!",
        role: "super_admin",
      });

    expect(created.status).toBe(201);
    expect(created.body.data.departmentId).toBeNull();

    const invalid = await request(app)
      .post("/api/v1/users")
      .set("Authorization", bearer(superAdminToken))
      .send({
        firstName: "Third",
        lastName: "Admin",
        email: "third.admin@example.com",
        password: "AnotherPass123!",
        role: "super_admin",
        departmentId: deptA.id,
      });

    expect(invalid.status).toBe(400);
    expect(invalid.body.error.code).toBe("INVALID_DEPARTMENT_ASSIGNMENT");
  });

  it("requires an active department for supervisor and staff accounts", async () => {
    const missingDepartment = await request(app)
      .post("/api/v1/users")
      .set("Authorization", bearer(superAdminToken))
      .send({
        firstName: "No",
        lastName: "Department",
        email: "no.department@example.com",
        password: "AnotherPass123!",
        role: "staff",
      });

    expect(missingDepartment.status).toBe(400);
    expect(missingDepartment.body.error.code).toBe("DEPARTMENT_REQUIRED");

    const unknownDepartment = await request(app)
      .post("/api/v1/users")
      .set("Authorization", bearer(superAdminToken))
      .send({
        firstName: "Unknown",
        lastName: "Department",
        email: "unknown.department@example.com",
        password: "AnotherPass123!",
        role: "staff",
        departmentId: "00000000-0000-4000-8000-000000000000",
      });

    expect(unknownDepartment.status).toBe(400);
    expect(unknownDepartment.body.error.code).toBe("INVALID_DEPARTMENT");

    const inactiveDepartment = await createTestDepartment(
      "Inactive Department",
      "INACTIVE",
    );
    await db
      .update(departments)
      .set({ isActive: false })
      .where(eq(departments.id, inactiveDepartment.id));

    const inactive = await request(app)
      .post("/api/v1/users")
      .set("Authorization", bearer(superAdminToken))
      .send({
        firstName: "Inactive",
        lastName: "Department",
        email: "inactive.department@example.com",
        password: "AnotherPass123!",
        role: "staff",
        departmentId: inactiveDepartment.id,
      });

    expect(inactive.status).toBe(400);
    expect(inactive.body.error.code).toBe("INVALID_DEPARTMENT");
  });

  it("rejects duplicate emails", async () => {
    const response = await request(app)
      .post("/api/v1/users")
      .set("Authorization", bearer(superAdminToken))
      .send({
        firstName: "Duplicate",
        lastName: "Email",
        email: "STAFF-A@EXAMPLE.COM",
        password: "AnotherPass123!",
        role: "staff",
        departmentId: deptA.id,
      });

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe("EMAIL_IN_USE");
  });

  it("allows supervisors to create only staff in their own department", async () => {
    const omittedDepartment = await request(app)
      .post("/api/v1/users")
      .set("Authorization", bearer(supervisorAToken))
      .send({
        firstName: "Supervisor",
        lastName: "Created",
        email: "supervisor.created@example.com",
        password: "AnotherPass123!",
        role: "staff",
      });

    expect(omittedDepartment.status).toBe(201);
    expect(omittedDepartment.body.data.departmentId).toBe(deptA.id);
    expect(omittedDepartment.body.data.role).toBe("staff");

    const otherDepartment = await request(app)
      .post("/api/v1/users")
      .set("Authorization", bearer(supervisorAToken))
      .send({
        firstName: "Other",
        lastName: "Department",
        email: "other.department@example.com",
        password: "AnotherPass123!",
        role: "staff",
        departmentId: deptB.id,
      });

    expect(otherDepartment.status).toBe(403);
    expect(otherDepartment.body.error.code).toBe("FORBIDDEN");

    const elevatedRole = await request(app)
      .post("/api/v1/users")
      .set("Authorization", bearer(supervisorAToken))
      .send({
        firstName: "Elevated",
        lastName: "Role",
        email: "elevated.role@example.com",
        password: "AnotherPass123!",
        role: "supervisor",
      });

    expect(elevatedRole.status).toBe(403);
    expect(elevatedRole.body.error.code).toBe("FORBIDDEN");
  });

  it("forbids staff from creating users and validates request bodies", async () => {
    const staffAttempt = await request(app)
      .post("/api/v1/users")
      .set("Authorization", bearer(staffAToken))
      .send({
        firstName: "Blocked",
        lastName: "Staff",
        email: "blocked.staff@example.com",
        password: "AnotherPass123!",
        role: "staff",
        departmentId: deptA.id,
      });

    expect(staffAttempt.status).toBe(403);
    expect(staffAttempt.body.error.code).toBe("FORBIDDEN");

    const invalid = await request(app)
      .post("/api/v1/users")
      .set("Authorization", bearer(superAdminToken))
      .send({
        firstName: "",
        lastName: "Invalid",
        email: "not-an-email",
        password: "short",
        role: "owner",
      });

    expect(invalid.status).toBe(400);
    expect(invalid.body.error.code).toBe("VALIDATION_ERROR");
  });
});

describe("PATCH /api/v1/users/:id", () => {
  it("allows super_admin to update profile fields and move departments", async () => {
    const target = await insertQuickUser({
      firstName: "Movable",
      lastName: "Employee",
      email: "movable.employee@example.com",
      role: "staff",
      departmentId: deptA.id,
    });

    const response = await request(app)
      .patch(`/api/v1/users/${target.id}`)
      .set("Authorization", bearer(superAdminToken))
      .send({
        firstName: "Moved",
        lastName: "Employee",
        email: "moved.employee@example.com",
        departmentId: deptB.id,
      });

    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({
      id: target.id,
      firstName: "Moved",
      email: "moved.employee@example.com",
      departmentId: deptB.id,
    });
    expect(response.body.data).not.toHaveProperty("passwordHash");
  });

  it("allows super_admin to change roles with department invariants", async () => {
    const target = await insertQuickUser({
      firstName: "Promoted",
      lastName: "Employee",
      email: "promoted.employee@example.com",
      role: "staff",
      departmentId: deptA.id,
    });

    const invalidPromotion = await request(app)
      .patch(`/api/v1/users/${target.id}`)
      .set("Authorization", bearer(superAdminToken))
      .send({ role: "super_admin" });

    expect(invalidPromotion.status).toBe(400);
    expect(invalidPromotion.body.error.code).toBe("INVALID_DEPARTMENT_ASSIGNMENT");

    const validPromotion = await request(app)
      .patch(`/api/v1/users/${target.id}`)
      .set("Authorization", bearer(superAdminToken))
      .send({ role: "super_admin", departmentId: null });

    expect(validPromotion.status).toBe(200);
    expect(validPromotion.body.data.role).toBe("super_admin");
    expect(validPromotion.body.data.departmentId).toBeNull();
  });

  it("allows supervisors to manage staff in their department only", async () => {
    const target = await insertQuickUser({
      firstName: "Managed",
      lastName: "Staff",
      email: "managed.staff@example.com",
      role: "staff",
      departmentId: deptA.id,
    });

    const update = await request(app)
      .patch(`/api/v1/users/${target.id}`)
      .set("Authorization", bearer(supervisorAToken))
      .send({ firstName: "Updated", isActive: false });

    expect(update.status).toBe(200);
    expect(update.body.data.firstName).toBe("Updated");
    expect(update.body.data.isActive).toBe(false);

    const otherDepartment = await request(app)
      .patch(`/api/v1/users/${staffB.id}`)
      .set("Authorization", bearer(supervisorAToken))
      .send({ firstName: "Nope" });

    expect(otherDepartment.status).toBe(403);

    const superAdminTarget = await request(app)
      .patch(`/api/v1/users/${superAdmin.id}`)
      .set("Authorization", bearer(supervisorAToken))
      .send({ firstName: "Nope" });

    expect(superAdminTarget.status).toBe(403);

    const peerSupervisor = await request(app)
      .patch(`/api/v1/users/${supervisorA.id}`)
      .set("Authorization", bearer(supervisorAToken))
      .send({ firstName: "Nope" });

    expect(peerSupervisor.status).toBe(403);

    const roleChange = await request(app)
      .patch(`/api/v1/users/${staffA.id}`)
      .set("Authorization", bearer(supervisorAToken))
      .send({ role: "supervisor" });

    expect(roleChange.status).toBe(403);
    expect(roleChange.body.error.code).toBe("FORBIDDEN");

    const departmentChange = await request(app)
      .patch(`/api/v1/users/${staffA.id}`)
      .set("Authorization", bearer(supervisorAToken))
      .send({ departmentId: deptB.id });

    expect(departmentChange.status).toBe(403);
    expect(departmentChange.body.error.code).toBe("FORBIDDEN");
  });

  it("deactivating an employee and resetting their password revokes sessions", async () => {
    const target = await insertQuickUser({
      firstName: "Session",
      lastName: "User",
      email: "session.user@example.com",
      role: "staff",
      departmentId: deptA.id,
    });
    const tokens = await loginAs(app, target.email);

    const passwordReset = await request(app)
      .patch(`/api/v1/users/${target.id}`)
      .set("Authorization", bearer(supervisorAToken))
      .send({ password: "BrandNewPass123!" });

    expect(passwordReset.status).toBe(200);

    const oldToken = await request(app)
      .get("/api/v1/auth/me")
      .set("Authorization", bearer(tokens.accessToken));
    expect(oldToken.status).toBe(401);

    const oldPasswordLogin = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: target.email, password: TEST_PASSWORD });
    expect(oldPasswordLogin.status).toBe(401);

    const newPasswordLogin = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: target.email, password: "BrandNewPass123!" });
    expect(newPasswordLogin.status).toBe(200);

    const deactivated = await request(app)
      .patch(`/api/v1/users/${target.id}`)
      .set("Authorization", bearer(supervisorAToken))
      .send({ isActive: false });
    expect(deactivated.status).toBe(200);
    expect(deactivated.body.data.isActive).toBe(false);

    const revokedToken = await request(app)
      .get("/api/v1/auth/me")
      .set("Authorization", bearer(newPasswordLogin.body.data.accessToken));
    expect(revokedToken.status).toBe(401);

  });

  it("rejects duplicate emails, unknown users, invalid ids and empty bodies", async () => {
    const duplicateEmail = await request(app)
      .patch(`/api/v1/users/${staffA.id}`)
      .set("Authorization", bearer(superAdminToken))
      .send({ email: "staff-b@example.com" });

    expect(duplicateEmail.status).toBe(409);
    expect(duplicateEmail.body.error.code).toBe("EMAIL_IN_USE");

    const notFound = await request(app)
      .patch("/api/v1/users/00000000-0000-4000-8000-000000000000")
      .set("Authorization", bearer(superAdminToken))
      .send({ firstName: "Missing" });

    expect(notFound.status).toBe(404);
    expect(notFound.body.error.code).toBe("USER_NOT_FOUND");

    const invalidId = await request(app)
      .patch("/api/v1/users/not-a-uuid")
      .set("Authorization", bearer(superAdminToken))
      .send({ firstName: "Invalid" });

    expect(invalidId.status).toBe(400);
    expect(invalidId.body.error.code).toBe("VALIDATION_ERROR");

    const emptyBody = await request(app)
      .patch(`/api/v1/users/${staffA.id}`)
      .set("Authorization", bearer(superAdminToken))
      .send({});

    expect(emptyBody.status).toBe(400);
    expect(emptyBody.body.error.code).toBe("VALIDATION_ERROR");
  });

  it("protects department managers from deactivation, role changes and transfers", async () => {
    const assigned = await request(app)
      .patch(`/api/v1/departments/${deptA.id}`)
      .set("Authorization", bearer(superAdminToken))
      .send({ managerId: supervisorA.id });

    expect(assigned.status).toBe(200);
    expect(assigned.body.data.managerId).toBe(supervisorA.id);

    const rename = await request(app)
      .patch(`/api/v1/users/${supervisorA.id}`)
      .set("Authorization", bearer(superAdminToken))
      .send({ firstName: "Renamed" });
    expect(rename.status).toBe(200);

    const deactivate = await request(app)
      .patch(`/api/v1/users/${supervisorA.id}`)
      .set("Authorization", bearer(superAdminToken))
      .send({ isActive: false });
    expect(deactivate.status).toBe(409);
    expect(deactivate.body.error.code).toBe("EMPLOYEE_IS_DEPARTMENT_MANAGER");

    const demote = await request(app)
      .patch(`/api/v1/users/${supervisorA.id}`)
      .set("Authorization", bearer(superAdminToken))
      .send({ role: "staff" });
    expect(demote.status).toBe(409);
    expect(demote.body.error.code).toBe("EMPLOYEE_IS_DEPARTMENT_MANAGER");

    const transfer = await request(app)
      .patch(`/api/v1/users/${supervisorA.id}`)
      .set("Authorization", bearer(superAdminToken))
      .send({ departmentId: deptB.id });
    expect(transfer.status).toBe(409);
    expect(transfer.body.error.code).toBe("EMPLOYEE_IS_DEPARTMENT_MANAGER");

    const cleared = await request(app)
      .patch(`/api/v1/departments/${deptA.id}`)
      .set("Authorization", bearer(superAdminToken))
      .send({ managerId: null });
    expect(cleared.status).toBe(200);
    expect(cleared.body.data.managerId).toBeNull();
  });
});
