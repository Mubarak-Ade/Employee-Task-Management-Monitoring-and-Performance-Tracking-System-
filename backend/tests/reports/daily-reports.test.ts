import request from "supertest";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../../src/app/app.js";
import { db, pool } from "../../src/db/index.js";
import {
  dailyReports,
  departments,
  users,
} from "../../src/db/schema/index.js";
import { hashPassword } from "../../src/modules/auth/auth.password.js";
import { canReviewDailyReport } from "../../src/modules/auth/auth.policies.js";
import {
  isFutureDateInTimeZone,
  isValidCalendarDate,
  todayInTimeZone,
} from "../../src/modules/daily-reports/daily-report-dates.js";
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
let supervisorNonManager: typeof users.$inferSelect;
let staffA1: typeof users.$inferSelect;
let staffA2: typeof users.$inferSelect;
let staffB1: typeof users.$inferSelect;

let tokens: {
  superAdmin: string;
  supervisorA: string;
  supervisorB: string;
  supervisorNonManager: string;
  staffA1: string;
  staffA2: string;
  staffB1: string;
};

function utcDate(offsetDays = 0): string {
  const now = new Date();
  const date = new Date(
    Date.UTC(
      now.getUTCFullYear(),
      now.getUTCMonth(),
      now.getUTCDate() + offsetDays,
    ),
  );
  return date.toISOString().slice(0, 10);
}

function futureDeadline(days = 7): string {
  return new Date(Date.now() + days * DAY_MS).toISOString();
}

async function createAssignment(
  supervisorToken: string,
  employeeId: string,
): Promise<{ taskId: string; assignmentId: string }> {
  const response = await request(app)
    .post("/api/v1/tasks")
    .set("Authorization", bearer(supervisorToken))
    .send({
      title: "Warehouse stock count",
      description: "Count and reconcile warehouse stock",
      priority: "high",
      responsibilityMode: "individual",
      deadline: futureDeadline(),
      assignments: [{ employeeId }],
    });
  expect(response.status).toBe(201);
  return {
    taskId: response.body.data.id as string,
    assignmentId: response.body.data.assignments[0].id as string,
  };
}

function startAssignment(token: string, assignmentId: string) {
  return request(app)
    .post(`/api/v1/assignments/${assignmentId}/start`)
    .set("Authorization", bearer(token));
}

function createDailyReport(token: string, body: Record<string, unknown>) {
  return request(app)
    .post("/api/v1/daily-reports")
    .set("Authorization", bearer(token))
    .send(body);
}

function updateDailyReport(
  token: string,
  id: string,
  body: Record<string, unknown>,
) {
  return request(app)
    .patch(`/api/v1/daily-reports/${id}`)
    .set("Authorization", bearer(token))
    .send(body);
}

function submitDailyReport(token: string, id: string) {
  return request(app)
    .post(`/api/v1/daily-reports/${id}/submit`)
    .set("Authorization", bearer(token));
}

function getDailyReport(token: string, id: string) {
  return request(app)
    .get(`/api/v1/daily-reports/${id}`)
    .set("Authorization", bearer(token));
}

function listDailyReports(token: string, query: Record<string, unknown> = {}) {
  return request(app)
    .get("/api/v1/daily-reports")
    .query(query)
    .set("Authorization", bearer(token));
}

function reviewDailyReport(
  token: string,
  id: string,
  decision: "approved" | "rejected" | "changes_requested",
  feedback?: string,
) {
  return request(app)
    .post(`/api/v1/daily-reports/${id}/reviews`)
    .set("Authorization", bearer(token))
    .send({ decision, ...(feedback !== undefined ? { feedback } : {}) });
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
    email: "daily-superadmin@example.com",
    role: "super_admin",
    departmentId: null,
  });
  supervisorA = await createTestUser({
    passwordHash,
    firstName: "Supervisor",
    lastName: "Alpha",
    email: "daily-supervisor-a@example.com",
    role: "supervisor",
    departmentId: deptA.id,
  });
  supervisorB = await createTestUser({
    passwordHash,
    firstName: "Supervisor",
    lastName: "Bravo",
    email: "daily-supervisor-b@example.com",
    role: "supervisor",
    departmentId: deptB.id,
  });
  supervisorNonManager = await createTestUser({
    passwordHash,
    firstName: "Supervisor",
    lastName: "NonManager",
    email: "daily-supervisor-nm@example.com",
    role: "supervisor",
    departmentId: deptA.id,
  });
  staffA1 = await createTestUser({
    passwordHash,
    firstName: "Staff",
    lastName: "Alpha One",
    email: "daily-staff-a1@example.com",
    role: "staff",
    departmentId: deptA.id,
  });
  staffA2 = await createTestUser({
    passwordHash,
    firstName: "Staff",
    lastName: "Alpha Two",
    email: "daily-staff-a2@example.com",
    role: "staff",
    departmentId: deptA.id,
  });
  staffB1 = await createTestUser({
    passwordHash,
    firstName: "Staff",
    lastName: "Bravo One",
    email: "daily-staff-b1@example.com",
    role: "staff",
    departmentId: deptB.id,
  });

  await db
    .update(departments)
    .set({ managerId: supervisorA.id })
    .where(eq(departments.id, deptA.id));
  await db
    .update(departments)
    .set({ managerId: supervisorB.id })
    .where(eq(departments.id, deptB.id));

  tokens = {
    superAdmin: (await loginAs(app, superAdmin.email)).accessToken,
    supervisorA: (await loginAs(app, supervisorA.email)).accessToken,
    supervisorB: (await loginAs(app, supervisorB.email)).accessToken,
    supervisorNonManager: (await loginAs(app, supervisorNonManager.email))
      .accessToken,
    staffA1: (await loginAs(app, staffA1.email)).accessToken,
    staffA2: (await loginAs(app, staffA2.email)).accessToken,
    staffB1: (await loginAs(app, staffB1.email)).accessToken,
  };
});

beforeEach(async () => {
  await pool.query(
    "TRUNCATE TABLE attachments, report_reviews, daily_report_entries, daily_report_versions, daily_reports, task_reports, time_adjustments, time_entries, reassignment_requests, task_history, task_assignments, tasks RESTART IDENTITY CASCADE",
  );
});

afterAll(async () => {
  await truncateOrganizationTables();
  await pool.end();
});

describe("daily report date rules", () => {
  it("validates calendar dates and applies the configured timezone", () => {
    expect(isValidCalendarDate("2026-12-18")).toBe(true);
    expect(isValidCalendarDate("2028-02-29")).toBe(true);
    expect(isValidCalendarDate("2026-02-29")).toBe(false);
    expect(isValidCalendarDate("2026-13-01")).toBe(false);
    expect(isValidCalendarDate("2026-12-1")).toBe(false);
    expect(isValidCalendarDate("not-a-date")).toBe(false);

    const instant = new Date("2026-12-19T23:30:00.000Z");
    expect(todayInTimeZone("UTC", instant)).toBe("2026-12-19");
    expect(todayInTimeZone("Pacific/Kiritimati", instant)).toBe("2026-12-20");
    expect(todayInTimeZone("America/Los_Angeles", instant)).toBe("2026-12-19");
    expect(isFutureDateInTimeZone("2026-12-20", "UTC", instant)).toBe(true);
    expect(
      isFutureDateInTimeZone("2026-12-20", "Pacific/Kiritimati", instant),
    ).toBe(false);
  });
});

describe("daily report drafts", () => {
  it("creates and updates a draft, validates entries ownership and rejects duplicates", async () => {
    const ownAssignment = await createAssignment(tokens.supervisorA, staffA1.id);
    const otherAssignment = await createAssignment(
      tokens.supervisorA,
      staffA2.id,
    );
    expect(
      (await startAssignment(tokens.staffA1, ownAssignment.assignmentId))
        .status,
    ).toBe(200);
    expect(
      (await startAssignment(tokens.staffA2, otherAssignment.assignmentId))
        .status,
    ).toBe(200);

    const reportDate = utcDate(-1);
    const created = await createDailyReport(tokens.staffA1, {
      reportDate,
      accomplishments: "  Received inbound stock  ",
      challenges: "  ",
      entries: [
        {
          assignmentId: ownAssignment.assignmentId,
          activitySummary: "  Counted shelves  ",
        },
      ],
    });
    expect(created.status).toBe(201);
    expect(created.body.data).toMatchObject({
      employeeId: staffA1.id,
      reportDate,
      status: "draft",
      employee: {
        id: staffA1.id,
        email: staffA1.email,
        departmentId: deptA.id,
      },
    });
    expect(created.body.data.versions).toHaveLength(1);
    expect(created.body.data.versions[0]).toMatchObject({
      version: 1,
      accomplishments: "Received inbound stock",
      challenges: null,
      outstandingActivities: null,
      remarks: null,
      submittedAt: null,
      reviewState: "draft",
      reviews: [],
      attachments: [],
    });
    expect(created.body.data.versions[0].entries).toHaveLength(1);
    expect(created.body.data.versions[0].entries[0]).toMatchObject({
      assignmentId: ownAssignment.assignmentId,
      activitySummary: "Counted shelves",
    });

    const reportId = created.body.data.id as string;
    const duplicate = await createDailyReport(tokens.staffA1, { reportDate });
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.error.code).toBe("DAILY_REPORT_DRAFT_EXISTS");

    const updated = await updateDailyReport(tokens.staffA1, reportId, {
      accomplishments: "Finished stock count",
      outstandingActivities: "Reconcile two SKUs",
      entries: [
        {
          assignmentId: ownAssignment.assignmentId,
          activitySummary: "Recounted aisle four",
        },
      ],
    });
    expect(updated.status).toBe(200);
    expect(updated.body.data.versions).toHaveLength(1);
    expect(updated.body.data.versions[0]).toMatchObject({
      accomplishments: "Finished stock count",
      outstandingActivities: "Reconcile two SKUs",
    });
    expect(updated.body.data.versions[0].entries).toHaveLength(1);
    expect(updated.body.data.versions[0].entries[0].activitySummary).toBe(
      "Recounted aisle four",
    );

    const contentOnly = await updateDailyReport(tokens.staffA1, reportId, {
      remarks: "All good",
    });
    expect(contentOnly.status).toBe(200);
    expect(contentOnly.body.data.versions[0].entries).toHaveLength(1);
    expect(contentOnly.body.data.versions[0].remarks).toBe("All good");

    const clearEntries = await updateDailyReport(tokens.staffA1, reportId, {
      entries: [],
    });
    expect(clearEntries.status).toBe(200);
    expect(clearEntries.body.data.versions[0].entries).toEqual([]);

    const otherEmployeeEntry = await updateDailyReport(tokens.staffA1, reportId, {
      entries: [
        {
          assignmentId: otherAssignment.assignmentId,
          activitySummary: "Not my assignment",
        },
      ],
    });
    expect(otherEmployeeEntry.status).toBe(400);
    expect(otherEmployeeEntry.body.error.code).toBe(
      "INVALID_DAILY_REPORT_ASSIGNMENT",
    );

    const duplicateEntries = await updateDailyReport(tokens.staffA1, reportId, {
      entries: [
        {
          assignmentId: ownAssignment.assignmentId,
          activitySummary: "First",
        },
        {
          assignmentId: ownAssignment.assignmentId,
          activitySummary: "Second",
        },
      ],
    });
    expect(duplicateEntries.status).toBe(400);
    expect(duplicateEntries.body.error.code).toBe("VALIDATION_ERROR");

    const cancelAssignment = await request(app)
      .post(`/api/v1/assignments/${ownAssignment.assignmentId}/cancel`)
      .set("Authorization", bearer(tokens.supervisorA))
      .send({ reason: "Assignment cancelled" });
    expect(cancelAssignment.status).toBe(200);

    const cancelledEntry = await updateDailyReport(tokens.staffA1, reportId, {
      entries: [
        {
          assignmentId: ownAssignment.assignmentId,
          activitySummary: "Cancelled assignment",
        },
      ],
    });
    expect(cancelledEntry.status).toBe(400);
    expect(cancelledEntry.body.error.code).toBe(
      "INVALID_DAILY_REPORT_ASSIGNMENT",
    );

    const unknownEntry = await updateDailyReport(tokens.staffA1, reportId, {
      entries: [
        {
          assignmentId: "00000000-0000-4000-8000-000000000000",
          activitySummary: "Missing assignment",
        },
      ],
    });
    expect(unknownEntry.status).toBe(400);
    expect(unknownEntry.body.error.code).toBe(
      "INVALID_DAILY_REPORT_ASSIGNMENT",
    );
  });

  it("rejects invalid dates, future dates and unauthorized callers", async () => {
    const today = utcDate(0);
    const tomorrow = utcDate(1);

    const valid = await createDailyReport(tokens.staffA1, {
      reportDate: today,
    });
    expect(valid.status).toBe(201);

    const invalidCalendar = await createDailyReport(tokens.staffA1, {
      reportDate: "2026-02-30",
    });
    expect(invalidCalendar.status).toBe(400);
    expect(invalidCalendar.body.error.code).toBe("VALIDATION_ERROR");

    const future = await createDailyReport(tokens.staffA1, {
      reportDate: tomorrow,
    });
    expect(future.status).toBe(400);
    expect(future.body.error.code).toBe("DAILY_REPORT_FUTURE_DATE");

    const supervisorCreate = await createDailyReport(tokens.supervisorA, {
      reportDate: today,
    });
    expect(supervisorCreate.status).toBe(403);

    const superAdminCreate = await createDailyReport(tokens.superAdmin, {
      reportDate: today,
    });
    expect(superAdminCreate.status).toBe(403);

    const otherStaffUpdate = await updateDailyReport(
      tokens.staffA2,
      valid.body.data.id,
      { accomplishments: "Hijacked" },
    );
    expect(otherStaffUpdate.status).toBe(403);

    const supervisorUpdate = await updateDailyReport(
      tokens.supervisorA,
      valid.body.data.id,
      { accomplishments: "Not allowed" },
    );
    expect(supervisorUpdate.status).toBe(403);

    const unauthenticated = await request(app).post("/api/v1/daily-reports").send({
      reportDate: today,
    });
    expect(unauthenticated.status).toBe(401);

    const unknownUpdate = await updateDailyReport(
      tokens.staffA1,
      "00000000-0000-4000-8000-000000000000",
      { accomplishments: "Unknown" },
    );
    expect(unknownUpdate.status).toBe(404);
    expect(unknownUpdate.body.error.code).toBe("DAILY_REPORT_NOT_FOUND");
  });

  it("rejects empty update payloads and validates query date ranges", async () => {
    const reportDate = utcDate(-1);
    const created = await createDailyReport(tokens.staffA1, {
      reportDate,
      accomplishments: "Worked",
    });
    expect(created.status).toBe(201);

    const emptyUpdate = await updateDailyReport(
      tokens.staffA1,
      created.body.data.id,
      {},
    );
    expect(emptyUpdate.status).toBe(400);
    expect(emptyUpdate.body.error.code).toBe("VALIDATION_ERROR");

    const badQuery = await listDailyReports(tokens.supervisorA, {
      reportDateFrom: utcDate(0),
      reportDateTo: utcDate(-2),
    });
    expect(badQuery.status).toBe(400);
    expect(badQuery.body.error.code).toBe("VALIDATION_ERROR");
  });
});

describe("daily report submission and revision cycle", () => {
  it("submits drafts, blocks pending edits and creates immutable revisions after rejection", async () => {
    const assignment = await createAssignment(tokens.supervisorA, staffA1.id);
    expect(
      (await startAssignment(tokens.staffA1, assignment.assignmentId)).status,
    ).toBe(200);

    const reportDate = utcDate(-1);
    const created = await createDailyReport(tokens.staffA1, {
      reportDate,
      entries: [
        {
          assignmentId: assignment.assignmentId,
          activitySummary: "Completed first pass",
        },
      ],
    });
    expect(created.status).toBe(201);
    const reportId = created.body.data.id as string;
    const versionOneId = created.body.data.versions[0].id as string;

    const emptySubmit = await submitDailyReport(tokens.staffA1, reportId);
    expect(emptySubmit.status).toBe(400);
    expect(emptySubmit.body.error.code).toBe("VALIDATION_ERROR");

    const updated = await updateDailyReport(tokens.staffA1, reportId, {
      accomplishments: "Completed first pass",
      challenges: "Waiting on supplier",
    });
    expect(updated.status).toBe(200);

    const submitted = await submitDailyReport(tokens.staffA1, reportId);
    expect(submitted.status).toBe(200);
    expect(submitted.body.data.status).toBe("submitted");
    expect(submitted.body.data.versions[0].submittedAt).not.toBeNull();
    expect(submitted.body.data.versions[0].reviewState).toBe("pending");

    const editAfterSubmit = await updateDailyReport(tokens.staffA1, reportId, {
      accomplishments: "Changed after submit",
    });
    expect(editAfterSubmit.status).toBe(400);
    expect(editAfterSubmit.body.error.code).toBe("DAILY_REPORT_NOT_DRAFT");

    const createWhilePending = await createDailyReport(tokens.staffA1, {
      reportDate,
    });
    expect(createWhilePending.status).toBe(409);
    expect(createWhilePending.body.error.code).toBe("REPORT_PENDING_REVIEW");

    const submitAgain = await submitDailyReport(tokens.staffA1, reportId);
    expect(submitAgain.status).toBe(409);
    expect(submitAgain.body.error.code).toBe("REPORT_PENDING_REVIEW");

    const feedbackRequired = await reviewDailyReport(
      tokens.supervisorA,
      reportId,
      "rejected",
    );
    expect(feedbackRequired.status).toBe(400);
    expect(feedbackRequired.body.error.code).toBe("REPORT_FEEDBACK_REQUIRED");

    const rejected = await reviewDailyReport(
      tokens.supervisorA,
      reportId,
      "rejected",
      "Add supplier follow-up details",
    );
    expect(rejected.status).toBe(201);
    expect(rejected.body.data.status).toBe("rejected");
    expect(rejected.body.data.versions[0]).toMatchObject({
      id: versionOneId,
      reviewState: "rejected",
    });
    expect(rejected.body.data.versions[0].reviews).toHaveLength(1);
    expect(rejected.body.data.versions[0].reviews[0]).toMatchObject({
      version: 1,
      decision: "rejected",
      feedback: "Add supplier follow-up details",
      reviewerId: supervisorA.id,
    });

    const reopened = await createDailyReport(tokens.staffA1, {
      reportDate,
    });
    expect(reopened.status).toBe(201);
    expect(reopened.body.data.status).toBe("draft");
    expect(reopened.body.data.versions).toHaveLength(2);
    expect(reopened.body.data.versions[0]).toMatchObject({
      id: versionOneId,
      accomplishments: "Completed first pass",
      reviewState: "rejected",
    });
    expect(reopened.body.data.versions[0].submittedAt).not.toBeNull();
    expect(reopened.body.data.versions[1]).toMatchObject({
      version: 2,
      accomplishments: "Completed first pass",
      challenges: "Waiting on supplier",
      submittedAt: null,
      reviewState: "draft",
      reviews: [],
    });
    expect(reopened.body.data.versions[1].entries).toHaveLength(1);
    expect(reopened.body.data.versions[1].entries[0]).toMatchObject({
      assignmentId: assignment.assignmentId,
      activitySummary: "Completed first pass",
    });

    const versionTwoUpdate = await updateDailyReport(tokens.staffA1, reportId, {
      accomplishments: "Completed first pass and followed up with supplier",
    });
    expect(versionTwoUpdate.status).toBe(200);
    expect(versionTwoUpdate.body.data.versions[0].accomplishments).toBe(
      "Completed first pass",
    );

    const versionTwoSubmit = await submitDailyReport(tokens.staffA1, reportId);
    expect(versionTwoSubmit.status).toBe(200);
    expect(versionTwoSubmit.body.data.status).toBe("submitted");
    expect(versionTwoSubmit.body.data.versions[0].submittedAt).not.toBeNull();
    expect(versionTwoSubmit.body.data.versions[1].submittedAt).not.toBeNull();

    const approved = await reviewDailyReport(
      tokens.supervisorA,
      reportId,
      "approved",
    );
    expect(approved.status).toBe(201);
    expect(approved.body.data.status).toBe("approved");
    expect(approved.body.data.versions[1].reviewState).toBe("approved");

    const createAfterApproved = await createDailyReport(tokens.staffA1, {
      reportDate,
    });
    expect(createAfterApproved.status).toBe(409);
    expect(createAfterApproved.body.error.code).toBe(
      "DAILY_REPORT_ALREADY_APPROVED",
    );

    const submitAfterApproved = await submitDailyReport(tokens.staffA1, reportId);
    expect(submitAfterApproved.status).toBe(409);
    expect(submitAfterApproved.body.error.code).toBe(
      "DAILY_REPORT_ALREADY_APPROVED",
    );

    const [reportRow] = await db
      .select()
      .from(dailyReports)
      .where(eq(dailyReports.id, reportId));
    expect(reportRow?.status).toBe("approved");
  });

  it("allows reopening a changes_requested report with content overrides", async () => {
    const reportDate = utcDate(-2);
    const created = await createDailyReport(tokens.staffA1, {
      reportDate,
      accomplishments: "Initial work",
      challenges: "Original challenge",
    });
    expect(created.status).toBe(201);
    const reportId = created.body.data.id as string;

    expect((await submitDailyReport(tokens.staffA1, reportId)).status).toBe(200);
    const changes = await reviewDailyReport(
      tokens.supervisorA,
      reportId,
      "changes_requested",
      "Please add outstanding items",
    );
    expect(changes.status).toBe(201);
    expect(changes.body.data.status).toBe("changes_requested");

    const reopened = await createDailyReport(tokens.staffA1, {
      reportDate,
      challenges: "Updated challenge",
      outstandingActivities: "Follow up tomorrow",
    });
    expect(reopened.status).toBe(201);
    expect(reopened.body.data.status).toBe("draft");
    expect(reopened.body.data.versions).toHaveLength(2);
    expect(reopened.body.data.versions[1]).toMatchObject({
      version: 2,
      accomplishments: "Initial work",
      challenges: "Updated challenge",
      outstandingActivities: "Follow up tomorrow",
      submittedAt: null,
    });

    const stillDraftSubmitCheck = await getDailyReport(tokens.staffA1, reportId);
    expect(stillDraftSubmitCheck.body.data.status).toBe("draft");
  });
});

describe("daily report listing and visibility", () => {
  it("scopes lists and details by role and supports filters and pagination", async () => {
    const createFor = async (
      token: string,
      reportDate: string,
      accomplishments: string,
    ): Promise<string> => {
      const created = await createDailyReport(token, {
        reportDate,
        accomplishments,
      });
      expect(created.status).toBe(201);
      return created.body.data.id as string;
    };

    const date1 = utcDate(-1);
    const date2 = utcDate(-2);
    const date3 = utcDate(-3);

    const a1Date1 = await createFor(tokens.staffA1, date1, "A1 day 1");
    const a1Date2 = await createFor(tokens.staffA1, date2, "A1 day 2");
    const a2Date1 = await createFor(tokens.staffA2, date1, "A2 day 1");
    const b1Date1 = await createFor(tokens.staffB1, date1, "B1 day 1");

    const staffList = await listDailyReports(tokens.staffA1);
    expect(staffList.status).toBe(200);
    expect(staffList.body.meta.pagination).toEqual({
      page: 1,
      limit: 20,
      total: 2,
      totalPages: 1,
    });
    expect(staffList.body.data.map((item: { id: string }) => item.id)).toEqual(
      [a1Date1, a1Date2],
    );
    expect(staffList.body.data[0].employee.email).toBe(staffA1.email);
    expect(staffList.body.data[0].latestVersion).toMatchObject({
      version: 1,
      accomplishments: "A1 day 1",
    });
    expect(staffList.body.data[0].latestReview).toBeNull();

    const staffOtherFilter = await listDailyReports(tokens.staffA1, {
      employeeId: staffA2.id,
    });
    expect(staffOtherFilter.status).toBe(403);

    const staffSelfFilter = await listDailyReports(tokens.staffA1, {
      employeeId: staffA1.id,
    });
    expect(staffSelfFilter.status).toBe(200);
    expect(staffSelfFilter.body.data).toHaveLength(2);

    const managerList = await listDailyReports(tokens.supervisorA);
    expect(managerList.status).toBe(200);
    expect(managerList.body.meta.pagination.total).toBe(3);
    expect(
      new Set(
        managerList.body.data.map(
          (item: { employeeId: string }) => item.employeeId,
        ),
      ),
    ).toEqual(new Set([staffA1.id, staffA2.id]));

    const nonManagerList = await listDailyReports(tokens.supervisorNonManager);
    expect(nonManagerList.status).toBe(200);
    expect(nonManagerList.body.data).toEqual([]);

    const managerBList = await listDailyReports(tokens.supervisorB);
    expect(managerBList.status).toBe(200);
    expect(managerBList.body.data).toHaveLength(1);
    expect(managerBList.body.data[0].id).toBe(b1Date1);

    const superAdminList = await listDailyReports(tokens.superAdmin);
    expect(superAdminList.status).toBe(200);
    expect(superAdminList.body.meta.pagination.total).toBe(4);

    const dateFilter = await listDailyReports(tokens.supervisorA, {
      reportDateFrom: date2,
      reportDateTo: date1,
    });
    expect(dateFilter.status).toBe(200);
    expect(dateFilter.body.data).toHaveLength(3);
    expect(
      dateFilter.body.data.every(
        (item: { reportDate: string }) =>
          item.reportDate >= date2 && item.reportDate <= date1,
      ),
    ).toBe(true);

    const employeeFilter = await listDailyReports(tokens.supervisorA, {
      employeeId: staffA2.id,
    });
    expect(employeeFilter.status).toBe(200);
    expect(employeeFilter.body.data).toHaveLength(1);
    expect(employeeFilter.body.data[0].id).toBe(a2Date1);

    const statusFilter = await listDailyReports(tokens.staffA1, {
      status: "submitted",
    });
    expect(statusFilter.status).toBe(200);
    expect(statusFilter.body.data).toEqual([]);

    const paginated = await listDailyReports(tokens.staffA1, {
      page: 2,
      limit: 1,
    });
    expect(paginated.status).toBe(200);
    expect(paginated.body.data).toHaveLength(1);
    expect(paginated.body.data[0].id).toBe(a1Date2);
    expect(paginated.body.meta.pagination).toEqual({
      page: 2,
      limit: 1,
      total: 2,
      totalPages: 2,
    });

    expect((await getDailyReport(tokens.staffA1, a1Date1)).status).toBe(200);
    expect((await getDailyReport(tokens.staffA2, a1Date1)).status).toBe(403);
    expect((await getDailyReport(tokens.supervisorA, a1Date1)).status).toBe(
      200,
    );
    expect((await getDailyReport(tokens.supervisorA, b1Date1)).status).toBe(
      403,
    );
    expect(
      (await getDailyReport(tokens.supervisorNonManager, a1Date1)).status,
    ).toBe(403);
    expect((await getDailyReport(tokens.supervisorB, b1Date1)).status).toBe(
      200,
    );
    expect((await getDailyReport(tokens.superAdmin, a1Date2)).status).toBe(200);
    expect(
      (
        await getDailyReport(
          tokens.superAdmin,
          "00000000-0000-4000-8000-000000000000",
        )
      ).status,
    ).toBe(404);

    expect((await submitDailyReport(tokens.staffA1, a1Date1)).status).toBe(200);
    expect(
      (
        await reviewDailyReport(
          tokens.supervisorA,
          a1Date1,
          "approved",
        )
      ).status,
    ).toBe(201);

    const reviewedList = await listDailyReports(tokens.staffA1, {
      status: "approved",
    });
    expect(reviewedList.status).toBe(200);
    expect(reviewedList.body.data).toHaveLength(1);
    expect(reviewedList.body.data[0]).toMatchObject({
      id: a1Date1,
      status: "approved",
      latestReview: {
        version: 1,
        decision: "approved",
        reviewerId: supervisorA.id,
      },
    });

    const remaining = await listDailyReports(tokens.supervisorA, {
      reportDateFrom: date3,
      reportDateTo: date3,
    });
    expect(remaining.body.data).toEqual([]);
  });

  it("returns forbidden for detail when the user has no daily report permission", () => {
    const staff = { ...staffA1, role: "staff" as const };
    expect(
      canReviewDailyReport(staff, {
        employeeId: staffA1.id,
        employeeDepartmentId: deptA.id,
        departmentManagerId: supervisorA.id,
      }),
    ).toBe(false);
  });
});
