import { and, eq } from "drizzle-orm";
import request from "supertest";
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
} from "vitest";
import { createApp } from "../../src/app/app.js";
import { db, pool } from "../../src/db/index.js";
import {
  accountTokens,
  departments,
  emailDeliveries,
  users,
} from "../../src/db/schema/index.js";
import {
  hashPassword,
  verifyPassword,
} from "../../src/modules/auth/auth.password.js";
import {
  processEmailDeliveries,
} from "../../src/modules/notifications/email-delivery.service.js";
import type {
  EmailMessage,
  EmailProvider,
} from "../../src/modules/notifications/email-provider.js";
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
let staffA: typeof users.$inferSelect;
let passwordHash: string;
let superAdminToken: string;
let supervisorAToken: string;
let staffAToken: string;

function tokenFromUrl(url: string): string {
  const token = new URL(url).searchParams.get("token");
  if (!token) {
    throw new Error(`No token in URL: ${url}`);
  }
  return token;
}

function tokenFromMessage(message: string): string {
  const match = message.match(/https?:\/\/\S+/);
  if (!match) {
    throw new Error(`No URL in message: ${message}`);
  }
  return tokenFromUrl(match[0]);
}

function getRefreshCookie(response: request.Response): string {
  const header = response.headers["set-cookie"];
  const cookies = !header ? [] : Array.isArray(header) ? header : [header];
  const cookie = cookies.find((value) => value.startsWith("refresh_token="));
  expect(cookie, "expected a refresh_token Set-Cookie header").toBeDefined();
  return cookie!;
}

async function inviteStaff(
  input: {
    email: string;
    firstName?: string;
    lastName?: string;
    role?: "staff" | "supervisor" | "super_admin";
    departmentId?: string | null;
  },
) {
  return request(app)
    .post("/api/v1/users")
    .set("Authorization", bearer(superAdminToken))
    .send({
      firstName: input.firstName ?? "Invited",
      lastName: input.lastName ?? "Employee",
      email: input.email,
      role: input.role ?? "staff",
      departmentId:
        input.departmentId === undefined ? deptA.id : input.departmentId,
    });
}

async function createInvitedUser(email: string) {
  const response = await inviteStaff({ email });
  expect(response.status).toBe(201);
  return response.body.data as {
    id: string;
    email: string;
    hasPassword: boolean;
    invitationPending: boolean;
    invitationExpiresAt: string | null;
    activationUrl: string;
  };
}

async function deliveriesFor(recipient: string) {
  return db
    .select()
    .from(emailDeliveries)
    .where(eq(emailDeliveries.recipient, recipient));
}

beforeAll(async () => {
  passwordHash = await hashPassword(TEST_PASSWORD);
});

beforeEach(async () => {
  await truncateOrganizationTables();
  deptA = await createTestDepartment("Department A", "DEPA");
  deptB = await createTestDepartment("Department B", "DEPB");

  superAdmin = await createTestUser({
    firstName: "Super",
    lastName: "Admin",
    email: "superadmin@example.com",
    role: "super_admin",
    departmentId: null,
    passwordHash,
  });
  supervisorA = await createTestUser({
    firstName: "Supervisor",
    lastName: "Alpha",
    email: "supervisor-a@example.com",
    role: "supervisor",
    departmentId: deptA.id,
    passwordHash,
  });
  staffA = await createTestUser({
    firstName: "Staff",
    lastName: "Alpha",
    email: "staff-a@example.com",
    role: "staff",
    departmentId: deptA.id,
    passwordHash,
  });

  superAdminToken = (await loginAs(app, superAdmin.email)).accessToken;
  supervisorAToken = (await loginAs(app, supervisorA.email)).accessToken;
  staffAToken = (await loginAs(app, staffA.email)).accessToken;
});

afterAll(async () => {
  await truncateOrganizationTables();
  await pool.end();
});

describe("account invitation and activation", () => {
  it("creates an invited employee without a password and queues an activation email", async () => {
    const response = await inviteStaff({
      email: "invited@example.com",
      firstName: "Invited",
      lastName: "Person",
    });

    expect(response.status).toBe(201);
    expect(response.body.data).toMatchObject({
      email: "invited@example.com",
      role: "staff",
      departmentId: deptA.id,
      isActive: true,
      hasPassword: false,
      invitationPending: true,
    });
    expect(response.body.data).not.toHaveProperty("passwordHash");
    expect(response.body.data.invitationExpiresAt).toEqual(expect.any(String));
    expect(response.body.data.activationUrl).toMatch(
      /^http:\/\/localhost:5173\/activation\?token=/,
    );

    const stored = await findUserByEmail("invited@example.com");
    expect(stored?.passwordHash).toBeNull();
    expect(stored?.isActive).toBe(true);

    const tokens = await db
      .select()
      .from(accountTokens)
      .where(eq(accountTokens.userId, stored!.id));
    expect(tokens).toHaveLength(1);
    expect(tokens[0]).toMatchObject({ type: "invitation", createdBy: superAdmin.id });
    expect(tokens[0]?.tokenHash).not.toBe(
      tokenFromUrl(response.body.data.activationUrl),
    );

    const deliveries = await deliveriesFor("invited@example.com");
    expect(deliveries).toHaveLength(1);
    expect(deliveries[0]).toMatchObject({
      notificationId: null,
      recipient: "invited@example.com",
      subject: "Activate your empts account",
      status: "pending",
      attempts: 0,
    });
    expect(deliveries[0]?.message).toContain(response.body.data.activationUrl);

    const login = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: "invited@example.com", password: "anything123" });
    expect(login.status).toBe(401);
    expect(login.body.error.code).toBe("INVALID_CREDENTIALS");

    const info = await request(app).get(
      `/api/v1/auth/activation/${encodeURIComponent(tokenFromUrl(response.body.data.activationUrl))}`,
    );
    expect(info.status).toBe(200);
    expect(info.body.data).toMatchObject({
      firstName: "Invited",
      lastName: "Person",
      email: "invited@example.com",
    });
    expect(info.body.data.expiresAt).toEqual(expect.any(String));
  });

  it("activates an account, signs the user in, consumes the token and rejects reuse", async () => {
    const invited = await createInvitedUser("activate@example.com");
    const token = tokenFromUrl(invited.activationUrl);

    const weak = await request(app)
      .post("/api/v1/auth/activation")
      .send({ token, password: "short" });
    expect(weak.status).toBe(400);
    expect(weak.body.error.code).toBe("VALIDATION_ERROR");

    const activated = await request(app)
      .post("/api/v1/auth/activation")
      .send({ token, password: "ActivatedPass123!" });
    expect(activated.status).toBe(200);
    expect(activated.body.data.user).toMatchObject({
      email: "activate@example.com",
      role: "staff",
      departmentId: deptA.id,
    });
    expect(activated.body.data.accessToken).toEqual(expect.any(String));
    expect(activated.body.data.permissions).toContain("employees:view_self");
    expect(activated.body.data).not.toHaveProperty("refreshToken");
    getRefreshCookie(activated);

    const stored = await findUserByEmail("activate@example.com");
    expect(stored?.passwordHash).not.toBeNull();
    expect(
      await verifyPassword("ActivatedPass123!", stored!.passwordHash!),
    ).toBe(true);

    const me = await request(app)
      .get("/api/v1/auth/me")
      .set("Authorization", bearer(activated.body.data.accessToken));
    expect(me.status).toBe(200);
    expect(me.body.data.user.email).toBe("activate@example.com");

    const reuseInfo = await request(app).get(
      `/api/v1/auth/activation/${encodeURIComponent(token)}`,
    );
    expect(reuseInfo.status).toBe(400);
    expect(reuseInfo.body.error.code).toBe("ACCOUNT_TOKEN_INVALID");

    const reuse = await request(app)
      .post("/api/v1/auth/activation")
      .send({ token, password: "AnotherPass123!" });
    expect(reuse.status).toBe(400);
    expect(reuse.body.error.code).toBe("ACCOUNT_TOKEN_INVALID");

    const login = await loginAs(app, "activate@example.com", "ActivatedPass123!");
    expect(login.user.email).toBe("activate@example.com");
  });

  it("resends and revokes invitations and reports the right invitation errors", async () => {
    const invited = await createInvitedUser("resend@example.com");
    const oldToken = tokenFromUrl(invited.activationUrl);

    const resent = await request(app)
      .post(`/api/v1/users/${invited.id}/invitation`)
      .set("Authorization", bearer(superAdminToken));
    expect(resent.status).toBe(200);
    expect(resent.body.data.activationUrl).toMatch(
      /^http:\/\/localhost:5173\/activation\?token=/,
    );
    expect(resent.body.data.expiresAt).toEqual(expect.any(String));
    const newToken = tokenFromUrl(resent.body.data.activationUrl);
    expect(newToken).not.toBe(oldToken);

    const oldInfo = await request(app).get(
      `/api/v1/auth/activation/${encodeURIComponent(oldToken)}`,
    );
    expect(oldInfo.status).toBe(400);
    expect(oldInfo.body.error.code).toBe("ACCOUNT_TOKEN_INVALID");

    const newInfo = await request(app).get(
      `/api/v1/auth/activation/${encodeURIComponent(newToken)}`,
    );
    expect(newInfo.status).toBe(200);

    const revoked = await request(app)
      .delete(`/api/v1/users/${invited.id}/invitation`)
      .set("Authorization", bearer(superAdminToken));
    expect(revoked.status).toBe(204);

    const revokedInfo = await request(app).get(
      `/api/v1/auth/activation/${encodeURIComponent(newToken)}`,
    );
    expect(revokedInfo.status).toBe(400);
    expect(revokedInfo.body.error.code).toBe("ACCOUNT_TOKEN_INVALID");

    const revokeAgain = await request(app)
      .delete(`/api/v1/users/${invited.id}/invitation`)
      .set("Authorization", bearer(superAdminToken));
    expect(revokeAgain.status).toBe(404);
    expect(revokeAgain.body.error.code).toBe("INVITATION_NOT_FOUND");

    const resendActive = await request(app)
      .post(`/api/v1/users/${staffA.id}/invitation`)
      .set("Authorization", bearer(superAdminToken));
    expect(resendActive.status).toBe(409);
    expect(resendActive.body.error.code).toBe("ACCOUNT_ALREADY_ACTIVATED");

    const resetPending = await request(app)
      .post(`/api/v1/users/${invited.id}/password-reset`)
      .set("Authorization", bearer(superAdminToken));
    expect(resetPending.status).toBe(409);
    expect(resetPending.body.error.code).toBe("ACCOUNT_NOT_ACTIVATED");
  });

  it("rejects expired, deactivated and unknown activation tokens without consuming them", async () => {
    const expiredInvite = await createInvitedUser("expired@example.com");
    const expiredToken = tokenFromUrl(expiredInvite.activationUrl);
    const expiredUser = await findUserByEmail("expired@example.com");
    await db
      .update(accountTokens)
      .set({ expiresAt: new Date(Date.now() - 60_000) })
      .where(eq(accountTokens.userId, expiredUser!.id));

    const expiredInfo = await request(app).get(
      `/api/v1/auth/activation/${encodeURIComponent(expiredToken)}`,
    );
    expect(expiredInfo.status).toBe(400);
    expect(expiredInfo.body.error.code).toBe("ACCOUNT_TOKEN_EXPIRED");

    const expiredActivate = await request(app)
      .post("/api/v1/auth/activation")
      .send({ token: expiredToken, password: "ValidPass123!" });
    expect(expiredActivate.status).toBe(400);
    expect(expiredActivate.body.error.code).toBe("ACCOUNT_TOKEN_EXPIRED");

    const inactiveInvite = await createInvitedUser("inactive-invite@example.com");
    const inactiveToken = tokenFromUrl(inactiveInvite.activationUrl);
    const inactiveUser = await findUserByEmail("inactive-invite@example.com");
    await db
      .update(users)
      .set({ isActive: false })
      .where(eq(users.id, inactiveUser!.id));

    const inactiveInfo = await request(app).get(
      `/api/v1/auth/activation/${encodeURIComponent(inactiveToken)}`,
    );
    expect(inactiveInfo.status).toBe(403);
    expect(inactiveInfo.body.error.code).toBe("ACCOUNT_INACTIVE");

    const inactiveActivate = await request(app)
      .post("/api/v1/auth/activation")
      .send({ token: inactiveToken, password: "ValidPass123!" });
    expect(inactiveActivate.status).toBe(403);
    expect(inactiveActivate.body.error.code).toBe("ACCOUNT_INACTIVE");

    const [tokenRow] = await db
      .select()
      .from(accountTokens)
      .where(
        and(
          eq(accountTokens.userId, inactiveUser!.id),
          eq(accountTokens.type, "invitation"),
        ),
      );
    expect(tokenRow?.usedAt).toBeNull();
    expect(tokenRow?.revokedAt).toBeNull();

    const unknown = await request(app).get(
      "/api/v1/auth/activation/not-a-real-token",
    );
    expect(unknown.status).toBe(400);
    expect(unknown.body.error.code).toBe("ACCOUNT_TOKEN_INVALID");
  });

  it("enforces employee management permissions for invitation actions", async () => {
    const supervisorInvite = await request(app)
      .post("/api/v1/users")
      .set("Authorization", bearer(supervisorAToken))
      .send({
        firstName: "New",
        lastName: "Staff",
        email: "new-staff@example.com",
        role: "staff",
        departmentId: deptA.id,
      });
    expect(supervisorInvite.status).toBe(201);
    expect(supervisorInvite.body.data.activationUrl).toEqual(expect.any(String));

    const crossDepartment = await request(app)
      .post("/api/v1/users")
      .set("Authorization", bearer(supervisorAToken))
      .send({
        firstName: "New",
        lastName: "Other",
        email: "other-dept@example.com",
        role: "staff",
        departmentId: deptB.id,
      });
    expect(crossDepartment.status).toBe(403);

    const staffAttempt = await request(app)
      .post(`/api/v1/users/${supervisorInvite.body.data.id}/invitation`)
      .set("Authorization", bearer(staffAToken));
    expect(staffAttempt.status).toBe(403);

    const otherDeptUser = await createTestUser({
      firstName: "Other",
      lastName: "Staff",
      email: "other-staff@example.com",
      role: "staff",
      departmentId: deptB.id,
      passwordHash,
    });
    const supervisorManageOther = await request(app)
      .post(`/api/v1/users/${otherDeptUser.id}/password-reset`)
      .set("Authorization", bearer(supervisorAToken));
    expect(supervisorManageOther.status).toBe(403);

    const supervisorResend = await request(app)
      .post(`/api/v1/users/${supervisorInvite.body.data.id}/invitation`)
      .set("Authorization", bearer(supervisorAToken));
    expect(supervisorResend.status).toBe(200);

    const supervisorReset = await request(app)
      .post(`/api/v1/users/${staffA.id}/password-reset`)
      .set("Authorization", bearer(supervisorAToken));
    expect(supervisorReset.status).toBe(200);
  });

  it("supports admin password reset and revokes existing sessions", async () => {
    const staffLogin = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: staffA.email, password: TEST_PASSWORD });
    expect(staffLogin.status).toBe(200);
    const oldAccessToken = staffLogin.body.data.accessToken as string;

    const resetLink = await request(app)
      .post(`/api/v1/users/${staffA.id}/password-reset`)
      .set("Authorization", bearer(superAdminToken));
    expect(resetLink.status).toBe(200);
    expect(resetLink.body.data.resetUrl).toMatch(
      /^http:\/\/localhost:5173\/reset-password\?token=/,
    );
    const token = tokenFromUrl(resetLink.body.data.resetUrl);

    const deliveries = await deliveriesFor(staffA.email);
    const resetDelivery = deliveries.find(
      (delivery) => delivery.subject === "Reset your empts password",
    );
    expect(resetDelivery?.message).toContain(resetLink.body.data.resetUrl);

    const info = await request(app).get(
      `/api/v1/auth/password-reset/${encodeURIComponent(token)}`,
    );
    expect(info.status).toBe(200);
    expect(info.body.data.email).toBe(staffA.email);

    const reset = await request(app)
      .post("/api/v1/auth/password-reset")
      .send({ token, password: "NewStaffPass123!" });
    expect(reset.status).toBe(204);

    const oldSession = await request(app)
      .get("/api/v1/auth/me")
      .set("Authorization", bearer(oldAccessToken));
    expect(oldSession.status).toBe(401);

    const oldLogin = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: staffA.email, password: TEST_PASSWORD });
    expect(oldLogin.status).toBe(401);

    const newLogin = await loginAs(app, staffA.email, "NewStaffPass123!");
    expect(newLogin.user.email).toBe(staffA.email);

    const resetReuse = await request(app)
      .post("/api/v1/auth/password-reset")
      .send({ token, password: "AnotherPass123!" });
    expect(resetReuse.status).toBe(400);
    expect(resetReuse.body.error.code).toBe("ACCOUNT_TOKEN_INVALID");

    const secondReset = await request(app)
      .post(`/api/v1/users/${staffA.id}/password-reset`)
      .set("Authorization", bearer(superAdminToken));
    expect(secondReset.status).toBe(200);
    const secondToken = tokenFromUrl(secondReset.body.data.resetUrl);
    const firstInfoAfterSecond = await request(app).get(
      `/api/v1/auth/password-reset/${encodeURIComponent(token)}`,
    );
    expect(firstInfoAfterSecond.status).toBe(400);
    const secondInfo = await request(app).get(
      `/api/v1/auth/password-reset/${encodeURIComponent(secondToken)}`,
    );
    expect(secondInfo.status).toBe(200);
  });

  it("revokes pending account tokens when the employee is deactivated or password changes", async () => {
    const invited = await createInvitedUser("deactivate@example.com");
    const tokenBefore = tokenFromUrl(invited.activationUrl);

    const deactivated = await request(app)
      .patch(`/api/v1/users/${invited.id}`)
      .set("Authorization", bearer(superAdminToken))
      .send({ isActive: false });
    expect(deactivated.status).toBe(200);
    expect(deactivated.body.data).toMatchObject({
      isActive: false,
      invitationPending: false,
    });

    const tokenAfter = await request(app).get(
      `/api/v1/auth/activation/${encodeURIComponent(tokenBefore)}`,
    );
    expect(tokenAfter.status).toBe(400);
    expect(tokenAfter.body.error.code).toBe("ACCOUNT_TOKEN_INVALID");

    const invitedTwo = await createInvitedUser("password-change@example.com");
    const tokenTwo = tokenFromUrl(invitedTwo.activationUrl);
    const changed = await request(app)
      .patch(`/api/v1/users/${invitedTwo.id}`)
      .set("Authorization", bearer(superAdminToken))
      .send({ password: "DirectPassword123!" });
    expect(changed.status).toBe(200);
    expect(changed.body.data.hasPassword).toBe(true);
    expect(changed.body.data.invitationPending).toBe(false);

    const tokenTwoAfter = await request(app).get(
      `/api/v1/auth/activation/${encodeURIComponent(tokenTwo)}`,
    );
    expect(tokenTwoAfter.status).toBe(400);
    expect(tokenTwoAfter.body.error.code).toBe("ACCOUNT_TOKEN_INVALID");
  });

  it("handles forgot password generically, re-sends pending invitations, and enforces cooldown", async () => {
    const deliveriesBeforeUnknown = await db.select().from(emailDeliveries);
    const unknown = await request(app)
      .post("/api/v1/auth/forgot-password")
      .send({ email: "nobody@example.com" });
    expect(unknown.status).toBe(202);
    expect(unknown.body.data.message).toBe(
      "If an account exists for that email, a message has been sent.",
    );
    expect(await db.select().from(emailDeliveries)).toHaveLength(
      deliveriesBeforeUnknown.length,
    );

    const invited = await createInvitedUser("forgot-pending@example.com");
    const firstForgot = await request(app)
      .post("/api/v1/auth/forgot-password")
      .send({ email: "forgot-pending@example.com" });
    expect(firstForgot.status).toBe(202);

    const pendingDeliveries = await deliveriesFor("forgot-pending@example.com");
    expect(pendingDeliveries).toHaveLength(2);
    // The latest invitation replaces the admin-issued one.
    const oldToken = tokenFromUrl(invited.activationUrl);
    const emailedLink = pendingDeliveries
      .map((delivery) => delivery.message)
      .find((message) => !message.includes(oldToken));
    expect(emailedLink).toBeDefined();
    const reissuedToken = tokenFromMessage(emailedLink!);
    expect(reissuedToken).not.toBe(oldToken);

    const oldInfo = await request(app).get(
      `/api/v1/auth/activation/${encodeURIComponent(tokenFromUrl(invited.activationUrl))}`,
    );
    expect(oldInfo.status).toBe(400);
    expect(oldInfo.body.error.code).toBe("ACCOUNT_TOKEN_INVALID");

    const newInfo = await request(app).get(
      `/api/v1/auth/activation/${encodeURIComponent(reissuedToken)}`,
    );
    expect(newInfo.status).toBe(200);

    const secondForgot = await request(app)
      .post("/api/v1/auth/forgot-password")
      .send({ email: "forgot-pending@example.com" });
    expect(secondForgot.status).toBe(202);
    expect(await deliveriesFor("forgot-pending@example.com")).toHaveLength(2);

    const activeForgot = await request(app)
      .post("/api/v1/auth/forgot-password")
      .send({ email: staffA.email });
    expect(activeForgot.status).toBe(202);
    const activeDeliveries = await deliveriesFor(staffA.email);
    const resetDelivery = activeDeliveries.find(
      (delivery) => delivery.subject === "Reset your empts password",
    );
    expect(resetDelivery?.message).toContain("/reset-password?token=");

    const resetToken = tokenFromMessage(resetDelivery!.message);
    const reset = await request(app)
      .post("/api/v1/auth/password-reset")
      .send({ token: resetToken, password: "ForgotReset123!" });
    expect(reset.status).toBe(204);
    await loginAs(app, staffA.email, "ForgotReset123!");

    const inactiveUser = await createTestUser({
      firstName: "Inactive",
      lastName: "User",
      email: "inactive-forgot@example.com",
      role: "staff",
      departmentId: deptA.id,
      isActive: false,
      passwordHash,
    });
    const inactiveForgot = await request(app)
      .post("/api/v1/auth/forgot-password")
      .send({ email: inactiveUser.email });
    expect(inactiveForgot.status).toBe(202);
    expect(await deliveriesFor(inactiveUser.email)).toHaveLength(0);
  });

  it("delivers queued account emails with their stored subject and message", async () => {
    const invited = await createInvitedUser("email-worker@example.com");
    const sentMessages: EmailMessage[] = [];
    const provider: EmailProvider = {
      async send(message) {
        sentMessages.push(message);
        return { providerReference: "account-email-1" };
      },
    };

    const result = await processEmailDeliveries({
      now: new Date(Date.now() + 1000),
      provider,
    });
    expect(result.claimed).toBeGreaterThanOrEqual(1);
    const sent = sentMessages.find((message) => message.to === "email-worker@example.com");
    expect(sent).toBeDefined();
    expect(sent?.subject).toBe("Activate your empts account");
    expect(sent?.text).toContain(invited.activationUrl);

    const deliveries = await deliveriesFor("email-worker@example.com");
    expect(deliveries[0]).toMatchObject({
      status: "sent",
      attempts: 1,
      providerReference: "account-email-1",
      lastError: null,
    });
  });
});
