import request from "supertest";
import { and, eq, isNull } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../../src/app/app.js";
import { db, pool } from "../../src/db/index.js";
import {
  dailyReports,
  departments,
  reportReviews,
  taskAssignments,
  taskHistory,
  taskReports,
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
      title: "Review independence task",
      description: "Task used to verify daily and task report independence",
      priority: "medium",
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

function submitTaskReport(token: string, assignmentId: string) {
  return request(app)
    .post(`/api/v1/assignments/${assignmentId}/reports`)
    .set("Authorization", bearer(token))
    .send({
      workPerformed: "Completed assigned task work",
      accomplishments: "Verified output",
    });
}

function reviewTaskReport(
  token: string,
  reportId: string,
  decision: "approved" | "rejected" | "changes_requested",
  feedback?: string,
) {
  return request(app)
    .post(`/api/v1/task-reports/${reportId}/reviews`)
    .set("Authorization", bearer(token))
    .send({ decision, ...(feedback !== undefined ? { feedback } : {}) });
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

function getDailyReportReviews(token: string, id: string) {
  return request(app)
    .get(`/api/v1/daily-reports/${id}/reviews`)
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

async function createAndSubmitDailyReport(
  token: string,
  reportDate: string,
  accomplishments = "Completed daily work",
): Promise<{ id: string; versionId: string }> {
  const created = await createDailyReport(token, {
    reportDate,
    accomplishments,
  });
  expect(created.status).toBe(201);
  const submitted = await submitDailyReport(token, created.body.data.id);
  expect(submitted.status).toBe(200);
  return {
    id: created.body.data.id as string,
    versionId: created.body.data.versions[0].id as string,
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
    email: "review-superadmin@example.com",
    role: "super_admin",
    departmentId: null,
  });
  supervisorA = await createTestUser({
    passwordHash,
    firstName: "Supervisor",
    lastName: "Alpha",
    email: "review-supervisor-a@example.com",
    role: "supervisor",
    departmentId: deptA.id,
  });
  supervisorB = await createTestUser({
    passwordHash,
    firstName: "Supervisor",
    lastName: "Bravo",
    email: "review-supervisor-b@example.com",
    role: "supervisor",
    departmentId: deptB.id,
  });
  supervisorNonManager = await createTestUser({
    passwordHash,
    firstName: "Supervisor",
    lastName: "NonManager",
    email: "review-supervisor-nm@example.com",
    role: "supervisor",
    departmentId: deptA.id,
  });
  staffA1 = await createTestUser({
    passwordHash,
    firstName: "Staff",
    lastName: "Alpha One",
    email: "review-staff-a1@example.com",
    role: "staff",
    departmentId: deptA.id,
  });
  staffA2 = await createTestUser({
    passwordHash,
    firstName: "Staff",
    lastName: "Alpha Two",
    email: "review-staff-a2@example.com",
    role: "staff",
    departmentId: deptA.id,
  });
  staffB1 = await createTestUser({
    passwordHash,
    firstName: "Staff",
    lastName: "Bravo One",
    email: "review-staff-b1@example.com",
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

describe("daily report reviews", () => {
  it("lets the designated manager approve and request changes with feedback rules", async () => {
    const report = await createAndSubmitDailyReport(
      tokens.staffA1,
      utcDate(-1),
      "Finished inventory reconciliation",
    );

    const feedbackMissing = await reviewDailyReport(
      tokens.supervisorA,
      report.id,
      "changes_requested",
    );
    expect(feedbackMissing.status).toBe(400);
    expect(feedbackMissing.body.error.code).toBe("REPORT_FEEDBACK_REQUIRED");

    const changes = await reviewDailyReport(
      tokens.supervisorA,
      report.id,
      "changes_requested",
      "Add follow-up details",
    );
    expect(changes.status).toBe(201);
    expect(changes.body.data.status).toBe("changes_requested");
    expect(changes.body.data.versions[0].reviewState).toBe("changes_requested");
    expect(changes.body.data.versions[0].reviews).toHaveLength(1);
    expect(changes.body.data.versions[0].reviews[0]).toMatchObject({
      dailyReportVersionId: report.versionId,
      version: 1,
      reviewerId: supervisorA.id,
      decision: "changes_requested",
      feedback: "Add follow-up details",
      reviewer: {
        id: supervisorA.id,
        email: supervisorA.email,
      },
    });

    const reviewAgainBeforeRevision = await reviewDailyReport(
      tokens.supervisorA,
      report.id,
      "rejected",
      "Second review without revision",
    );
    expect(reviewAgainBeforeRevision.status).toBe(409);
    expect(reviewAgainBeforeRevision.body.error.code).toBe(
      "REPORT_NOT_SUBMITTED",
    );

    const approvedReport = await createAndSubmitDailyReport(
      tokens.staffA2,
      utcDate(-1),
      "Completed stock count",
    );
    const approved = await reviewDailyReport(
      tokens.supervisorA,
      approvedReport.id,
      "approved",
      "Well done",
    );
    expect(approved.status).toBe(201);
    expect(approved.body.data.status).toBe("approved");
    expect(approved.body.data.versions[0].reviewState).toBe("approved");
    expect(approved.body.data.versions[0].reviews[0]).toMatchObject({
      decision: "approved",
      feedback: "Well done",
    });

    const reapprove = await reviewDailyReport(
      tokens.supervisorA,
      approvedReport.id,
      "approved",
    );
    expect(reapprove.status).toBe(409);
    expect(reapprove.body.error.code).toBe("DAILY_REPORT_ALREADY_APPROVED");

    const history = await getDailyReportReviews(tokens.staffA2, approvedReport.id);
    expect(history.status).toBe(200);
    expect(history.body.data).toHaveLength(1);
    expect(history.body.data[0]).toMatchObject({
      version: 1,
      decision: "approved",
      feedback: "Well done",
      reviewerId: supervisorA.id,
    });

    const [storedReport] = await db
      .select()
      .from(dailyReports)
      .where(eq(dailyReports.id, approvedReport.id));
    expect(storedReport?.status).toBe("approved");
  });

  it("rejects reviews from non-manager supervisors, other managers, staff and unauthenticated callers", async () => {
    const reportA = await createAndSubmitDailyReport(
      tokens.staffA1,
      utcDate(-1),
      "Alpha daily work",
    );
    const reportB = await createAndSubmitDailyReport(
      tokens.staffB1,
      utcDate(-1),
      "Bravo daily work",
    );

    const nonManager = await reviewDailyReport(
      tokens.supervisorNonManager,
      reportA.id,
      "approved",
    );
    expect(nonManager.status).toBe(403);

    const otherManager = await reviewDailyReport(
      tokens.supervisorB,
      reportA.id,
      "approved",
    );
    expect(otherManager.status).toBe(403);

    const crossDepartment = await reviewDailyReport(
      tokens.supervisorA,
      reportB.id,
      "approved",
    );
    expect(crossDepartment.status).toBe(403);

    const ownStaffReview = await reviewDailyReport(
      tokens.staffA1,
      reportA.id,
      "approved",
    );
    expect(ownStaffReview.status).toBe(403);

    const unauthenticated = await request(app)
      .post(`/api/v1/daily-reports/${reportA.id}/reviews`)
      .send({ decision: "approved" });
    expect(unauthenticated.status).toBe(401);

    const oversight = await reviewDailyReport(
      tokens.superAdmin,
      reportA.id,
      "approved",
    );
    expect(oversight.status).toBe(201);
    expect(oversight.body.data.status).toBe("approved");
    expect(oversight.body.data.versions[0].reviews[0].reviewerId).toBe(
      superAdmin.id,
    );

    const managerReviewB = await reviewDailyReport(
      tokens.supervisorB,
      reportB.id,
      "rejected",
      "Missing detail",
    );
    expect(managerReviewB.status).toBe(201);

    expect(
      (await getDailyReportReviews(tokens.staffB1, reportB.id)).status,
    ).toBe(200);
    expect(
      (await getDailyReportReviews(tokens.supervisorB, reportB.id)).status,
    ).toBe(200);
    expect(
      (await getDailyReportReviews(tokens.superAdmin, reportB.id)).status,
    ).toBe(200);
    expect(
      (await getDailyReportReviews(tokens.supervisorA, reportB.id)).status,
    ).toBe(403);
    expect(
      (await getDailyReportReviews(tokens.staffA1, reportB.id)).status,
    ).toBe(403);
    expect(
      (await getDailyReportReviews(tokens.supervisorNonManager, reportB.id))
        .status,
    ).toBe(403);
    expect(
      (
        await request(app)
          .get(`/api/v1/daily-reports/${reportB.id}/reviews`)
          .set("Authorization", bearer(tokens.superAdmin))
      ).status,
    ).toBe(200);
    expect(
      (
        await request(app)
          .get(`/api/v1/daily-reports/${reportB.id}/reviews`)
      ).status,
    ).toBe(401);

    const unknown = await reviewDailyReport(
      tokens.supervisorA,
      "00000000-0000-4000-8000-000000000000",
      "approved",
    );
    expect(unknown.status).toBe(404);
    expect(unknown.body.error.code).toBe("DAILY_REPORT_NOT_FOUND");
  });

  it("requires a submitted latest version and keeps previous versions immutable across revisions", async () => {
    const reportDate = utcDate(-2);
    const created = await createDailyReport(tokens.staffA1, {
      reportDate,
      accomplishments: "Initial accomplishments",
    });
    expect(created.status).toBe(201);
    const reportId = created.body.data.id as string;

    const draftReview = await reviewDailyReport(
      tokens.supervisorA,
      reportId,
      "approved",
    );
    expect(draftReview.status).toBe(409);
    expect(draftReview.body.error.code).toBe("REPORT_NOT_SUBMITTED");

    expect((await submitDailyReport(tokens.staffA1, reportId)).status).toBe(200);
    const rejected = await reviewDailyReport(
      tokens.supervisorA,
      reportId,
      "rejected",
      "Needs supporting detail",
    );
    expect(rejected.status).toBe(201);
    expect(rejected.body.data.versions[0].reviewState).toBe("rejected");
    const firstVersion = rejected.body.data.versions[0];

    const reopened = await createDailyReport(tokens.staffA1, { reportDate });
    expect(reopened.status).toBe(201);
    expect(reopened.body.data.versions).toHaveLength(2);

    const reviewDraftLatest = await reviewDailyReport(
      tokens.supervisorA,
      reportId,
      "approved",
    );
    expect(reviewDraftLatest.status).toBe(409);
    expect(reviewDraftLatest.body.error.code).toBe("REPORT_NOT_SUBMITTED");

    const updated = await updateDailyReport(tokens.staffA1, reportId, {
      accomplishments: "Initial accomplishments with supporting detail",
    });
    expect(updated.status).toBe(200);
    expect((await submitDailyReport(tokens.staffA1, reportId)).status).toBe(200);

    const approved = await reviewDailyReport(
      tokens.superAdmin,
      reportId,
      "approved",
    );
    expect(approved.status).toBe(201);
    expect(approved.body.data.status).toBe("approved");
    expect(approved.body.data.versions).toHaveLength(2);
    expect(approved.body.data.versions[0]).toMatchObject({
      id: firstVersion.id,
      version: 1,
      accomplishments: "Initial accomplishments",
      reviewState: "rejected",
    });
    expect(approved.body.data.versions[0].submittedAt).not.toBeNull();
    expect(approved.body.data.versions[1]).toMatchObject({
      version: 2,
      accomplishments: "Initial accomplishments with supporting detail",
      reviewState: "approved",
    });

    const reviews = await getDailyReportReviews(tokens.supervisorA, reportId);
    expect(reviews.status).toBe(200);
    expect(reviews.body.data).toHaveLength(2);
    expect(
      reviews.body.data.map((review: { version: number }) => review.version),
    ).toEqual([1, 2]);
    expect(
      reviews.body.data.map((review: { decision: string }) => review.decision),
    ).toEqual(["rejected", "approved"]);
  });

  it("keeps daily report approval independent from task reports, assignments and tasks", async () => {
    const assignment = await createAssignment(tokens.supervisorA, staffA1.id);
    expect(
      (await startAssignment(tokens.staffA1, assignment.assignmentId)).status,
    ).toBe(200);

    const taskReportResponse = await submitTaskReport(
      tokens.staffA1,
      assignment.assignmentId,
    );
    expect(taskReportResponse.status).toBe(201);
    const taskReportId = taskReportResponse.body.data.id as string;
    expect(taskReportResponse.body.data.reviewState).toBe("pending");

    const daily = await createDailyReport(tokens.staffA1, {
      reportDate: utcDate(-1),
      accomplishments: "Daily work while task report is pending",
    });
    expect(daily.status).toBe(201);
    expect((await submitDailyReport(tokens.staffA1, daily.body.data.id)).status).toBe(
      200,
    );

    const historyBefore = await db
      .select()
      .from(taskHistory)
      .where(eq(taskHistory.taskId, assignment.taskId));

    const dailyApproval = await reviewDailyReport(
      tokens.supervisorA,
      daily.body.data.id,
      "approved",
    );
    expect(dailyApproval.status).toBe(201);
    expect(dailyApproval.body.data.status).toBe("approved");

    const [taskAfterDaily] = await db
      .select()
      .from(tasks)
      .where(eq(tasks.id, assignment.taskId));
    expect(taskAfterDaily?.status).toBe("active");
    expect(taskAfterDaily?.completedAt).toBeNull();

    const [assignmentAfterDaily] = await db
      .select()
      .from(taskAssignments)
      .where(eq(taskAssignments.id, assignment.assignmentId));
    expect(assignmentAfterDaily?.status).toBe("in_progress");
    expect(assignmentAfterDaily?.progressPercent).toBe(0);

    const [taskReportAfterDaily] = await db
      .select()
      .from(taskReports)
      .where(eq(taskReports.id, taskReportId));
    expect(taskReportAfterDaily?.id).toBe(taskReportId);

    const taskReportReviewsAfterDaily = await db
      .select()
      .from(reportReviews)
      .where(eq(reportReviews.taskReportId, taskReportId));
    expect(taskReportReviewsAfterDaily).toEqual([]);

    const dailyReviewsAfterApproval = await db
      .select()
      .from(reportReviews)
      .where(eq(reportReviews.dailyReportVersionId, daily.body.data.versions[0].id));
    expect(dailyReviewsAfterApproval).toHaveLength(1);

    const historyAfterDaily = await db
      .select()
      .from(taskHistory)
      .where(eq(taskHistory.taskId, assignment.taskId));
    expect(historyAfterDaily).toHaveLength(historyBefore.length);

    const taskApproval = await reviewTaskReport(
      tokens.supervisorA,
      taskReportId,
      "approved",
    );
    expect(taskApproval.status).toBe(201);
    expect(taskApproval.body.data.task.status).toBe("completed");

    const [dailyAfterTaskApproval] = await db
      .select()
      .from(dailyReports)
      .where(eq(dailyReports.id, daily.body.data.id));
    expect(dailyAfterTaskApproval?.status).toBe("approved");

    const [dailyReviewAfterTaskApproval] = await db
      .select()
      .from(reportReviews)
      .where(
        and(
          eq(reportReviews.dailyReportVersionId, daily.body.data.versions[0].id),
          isNull(reportReviews.taskReportId),
        ),
      );
    expect(dailyReviewAfterTaskApproval?.decision).toBe("approved");
  });
});
