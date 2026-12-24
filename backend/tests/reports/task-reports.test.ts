import request from "supertest";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../../src/app/app.js";
import { db, pool } from "../../src/db/index.js";
import {
  departments,
  taskAssignments,
  taskHistory,
  taskReports,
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
const HOUR_MS = 60 * 60 * 1000;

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

function taskPayload(
  employeeIds: string[],
  overrides: Record<string, unknown> = {},
) {
  return {
    title: "Prepare shipment documents",
    description: "Collect and verify shipping documents",
    priority: "high",
    responsibilityMode:
      employeeIds.length > 1 ? ("shared" as const) : ("individual" as const),
    deadline: futureDeadline(),
    assignments: employeeIds.map((employeeId) => ({
      employeeId,
      ...(employeeIds.length > 1
        ? { assignmentType: "shared" as const }
        : {}),
    })),
    ...overrides,
  };
}

async function createTaskData(
  token: string,
  employeeIds: string[],
  overrides: Record<string, unknown> = {},
) {
  const response = await request(app)
    .post("/api/v1/tasks")
    .set("Authorization", bearer(token))
    .send(taskPayload(employeeIds, overrides));
  expect(response.status).toBe(201);
  return response.body.data as {
    id: string;
    assignments: Array<{
      id: string;
      employeeId: string;
      status: string;
      progressPercent: number;
    }>;
  };
}

function startAssignment(token: string, assignmentId: string) {
  return request(app)
    .post(`/api/v1/assignments/${assignmentId}/start`)
    .set("Authorization", bearer(token));
}

function submitReport(
  token: string,
  assignmentId: string,
  body: Record<string, unknown> = {},
) {
  return request(app)
    .post(`/api/v1/assignments/${assignmentId}/reports`)
    .set("Authorization", bearer(token))
    .send({
      workPerformed: "Prepared and reviewed the shipment documentation",
      ...body,
    });
}

function reviewReport(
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

function listReports(token: string, assignmentId: string) {
  return request(app)
    .get(`/api/v1/assignments/${assignmentId}/reports`)
    .set("Authorization", bearer(token));
}

async function startAndSubmit(
  task: { assignments: Array<{ id: string }> },
  assignmentIndex = 0,
  token = tokens.staffA1,
) {
  const assignmentId = task.assignments[assignmentIndex]!.id;
  const started = await startAssignment(token, assignmentId);
  expect(started.status).toBe(200);
  const submitted = await submitReport(token, assignmentId);
  expect(submitted.status).toBe(201);
  return {
    assignmentId,
    reportId: submitted.body.data.id as string,
    report: submitted.body.data as {
      id: string;
      version: number;
      status: string;
      reviewState: string;
      reviews: unknown[];
      attachments: unknown[];
    },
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
    email: "reports-superadmin@example.com",
    role: "super_admin",
    departmentId: null,
  });
  supervisorA = await createTestUser({
    passwordHash,
    firstName: "Supervisor",
    lastName: "Alpha",
    email: "reports-supervisor-a@example.com",
    role: "supervisor",
    departmentId: deptA.id,
  });
  supervisorB = await createTestUser({
    passwordHash,
    firstName: "Supervisor",
    lastName: "Bravo",
    email: "reports-supervisor-b@example.com",
    role: "supervisor",
    departmentId: deptB.id,
  });
  staffA1 = await createTestUser({
    passwordHash,
    firstName: "Staff",
    lastName: "Alpha One",
    email: "reports-staff-a1@example.com",
    role: "staff",
    departmentId: deptA.id,
  });
  staffA2 = await createTestUser({
    passwordHash,
    firstName: "Staff",
    lastName: "Alpha Two",
    email: "reports-staff-a2@example.com",
    role: "staff",
    departmentId: deptA.id,
  });
  staffB1 = await createTestUser({
    passwordHash,
    firstName: "Staff",
    lastName: "Bravo One",
    email: "reports-staff-b1@example.com",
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
    "TRUNCATE TABLE attachments, report_reviews, daily_report_entries, daily_report_versions, daily_reports, task_reports, time_adjustments, time_entries, reassignment_requests, task_history, task_assignments, tasks RESTART IDENTITY CASCADE",
  );
});

afterAll(async () => {
  await truncateOrganizationTables();
  await pool.end();
});

describe("task report submission", () => {
  it("submits immutable versions, auto-closes timers and lists versions with reviews", async () => {
    const task = await createTaskData(tokens.supervisorA, [staffA1.id]);
    const assignmentId = task.assignments[0]!.id;
    const started = await startAssignment(tokens.staffA1, assignmentId);
    expect(started.status).toBe(200);

    const submit = await submitReport(tokens.staffA1, assignmentId, {
      workPerformed: "  Prepared and submitted documents  ",
      accomplishments: "Completed the checklist",
      remarks: "   ",
    });
    expect(submit.status).toBe(201);
    expect(submit.body.data.version).toBe(1);
    expect(submit.body.data.workPerformed).toBe("Prepared and submitted documents");
    expect(submit.body.data.accomplishments).toBe("Completed the checklist");
    expect(submit.body.data.challenges).toBeNull();
    expect(submit.body.data.remarks).toBeNull();
    expect(submit.body.data.status).toBe("pending_review");
    expect(submit.body.data.reviewState).toBe("pending");
    expect(submit.body.data.reviews).toEqual([]);
    expect(submit.body.data.attachments).toEqual([]);

    const [assignment] = await db
      .select()
      .from(taskAssignments)
      .where(eq(taskAssignments.id, assignmentId));
    expect(assignment?.status).toBe("in_progress");

    const entries = await db
      .select()
      .from(timeEntries)
      .where(eq(timeEntries.assignmentId, assignmentId));
    expect(entries).toHaveLength(1);
    expect(entries[0]?.endedAt).not.toBeNull();

    const duplicate = await submitReport(tokens.staffA1, assignmentId);
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.error.code).toBe("REPORT_PENDING_REVIEW");

    const changes = await reviewReport(
      tokens.supervisorA,
      submit.body.data.id,
      "changes_requested",
      "Add more detail about the final check",
    );
    expect(changes.status).toBe(201);
    expect(changes.body.data.reviewState).toBe("changes_requested");
    expect(changes.body.data.assignment.status).toBe("in_progress");
    expect(changes.body.data.task.status).toBe("active");

    const versionTwo = await submitReport(tokens.staffA1, assignmentId, {
      workPerformed: "Prepared, reviewed and submitted documents",
      challenges: "One customs field was missing",
    });
    expect(versionTwo.status).toBe(201);
    expect(versionTwo.body.data.version).toBe(2);
    expect(versionTwo.body.data.status).toBe("pending_review");

    const list = await listReports(tokens.staffA1, assignmentId);
    expect(list.status).toBe(200);
    expect(list.body.data).toHaveLength(2);
    expect(list.body.data[0]).toMatchObject({
      id: submit.body.data.id,
      version: 1,
      status: "changes_requested",
      reviewState: "changes_requested",
    });
    expect(list.body.data[0].reviews).toHaveLength(1);
    expect(list.body.data[0].reviews[0]).toMatchObject({
      decision: "changes_requested",
      feedback: "Add more detail about the final check",
      reviewer: {
        id: supervisorA.id,
        email: supervisorA.email,
      },
    });
    expect(list.body.data[1]).toMatchObject({
      id: versionTwo.body.data.id,
      version: 2,
      status: "pending_review",
      reviewState: "pending",
    });

    const history = await db
      .select()
      .from(taskHistory)
      .where(eq(taskHistory.assignmentId, assignmentId));
    expect(
      history.filter((entry) => entry.action === "task_report_submitted"),
    ).toHaveLength(2);
    expect(
      history.some(
        (entry) =>
          entry.action === "task_report_changes_requested" &&
          entry.reason === "Add more detail about the final check",
      ),
    ).toBe(true);
  });

  it("rejects invalid submissions and unauthorized actors", async () => {
    const task = await createTaskData(tokens.supervisorA, [staffA1.id]);
    const assignmentId = task.assignments[0]!.id;

    const missingWork = await submitReport(tokens.staffA1, assignmentId, {
      workPerformed: "   ",
    });
    expect(missingWork.status).toBe(400);
    expect(missingWork.body.error.code).toBe("VALIDATION_ERROR");

    const beforeStart = await submitReport(tokens.staffA1, assignmentId);
    expect(beforeStart.status).toBe(409);
    expect(beforeStart.body.error.code).toBe("INVALID_ASSIGNMENT_TRANSITION");

    expect((await startAssignment(tokens.staffA1, assignmentId)).status).toBe(200);

    const wrongStaff = await submitReport(tokens.staffA2, assignmentId);
    expect(wrongStaff.status).toBe(403);

    const otherSupervisor = await submitReport(tokens.supervisorB, assignmentId);
    expect(otherSupervisor.status).toBe(403);

    const superAdminAttempt = await submitReport(
      tokens.superAdmin,
      assignmentId,
    );
    expect(superAdminAttempt.status).toBe(403);

    const unauthenticated = await request(app).post(
      `/api/v1/assignments/${assignmentId}/reports`,
    );
    expect(unauthenticated.status).toBe(401);

    const unknownAssignment = await submitReport(
      tokens.staffA1,
      "00000000-0000-4000-8000-000000000000",
    );
    expect(unknownAssignment.status).toBe(404);
    expect(unknownAssignment.body.error.code).toBe("ASSIGNMENT_NOT_FOUND");
  });

  it("rejects submissions on cancelled assignments and tasks", async () => {
    const cancelledAssignmentTask = await createTaskData(
      tokens.supervisorA,
      [staffA1.id],
    );
    const assignmentId = cancelledAssignmentTask.assignments[0]!.id;
    expect((await startAssignment(tokens.staffA1, assignmentId)).status).toBe(200);

    const cancelAssignment = await request(app)
      .post(`/api/v1/assignments/${assignmentId}/cancel`)
      .set("Authorization", bearer(tokens.supervisorA))
      .send({ reason: "No longer required" });
    expect(cancelAssignment.status).toBe(200);

    const cancelledAssignmentSubmit = await submitReport(
      tokens.staffA1,
      assignmentId,
    );
    expect(cancelledAssignmentSubmit.status).toBe(409);
    expect(cancelledAssignmentSubmit.body.error.code).toBe(
      "ASSIGNMENT_NOT_ACTIVE",
    );

    const cancelledTaskData = await createTaskData(tokens.supervisorA, [
      staffA1.id,
    ]);
    const cancelledTaskAssignmentId = cancelledTaskData.assignments[0]!.id;
    expect(
      (await startAssignment(tokens.staffA1, cancelledTaskAssignmentId)).status,
    ).toBe(200);
    const cancelTask = await request(app)
      .post(`/api/v1/tasks/${cancelledTaskData.id}/cancel`)
      .set("Authorization", bearer(tokens.supervisorA))
      .send({ reason: "Client cancelled" });
    expect(cancelTask.status).toBe(200);

    const cancelledTaskSubmit = await submitReport(
      tokens.staffA1,
      cancelledTaskAssignmentId,
    );
    expect(cancelledTaskSubmit.status).toBe(409);
    expect(cancelledTaskSubmit.body.error.code).toBe("TASK_NOT_ACTIVE");
  });
});

describe("task report reviews and group completion", () => {
  it("approves, rejects and prevents reviewing old or already-reviewed versions", async () => {
    const task = await createTaskData(tokens.supervisorA, [staffA1.id]);
    const { assignmentId, reportId } = await startAndSubmit(task);

    const missingFeedback = await reviewReport(
      tokens.supervisorA,
      reportId,
      "rejected",
    );
    expect(missingFeedback.status).toBe(400);
    expect(missingFeedback.body.error.code).toBe("REPORT_FEEDBACK_REQUIRED");

    const rejected = await reviewReport(
      tokens.supervisorA,
      reportId,
      "rejected",
      "Missing supporting details",
    );
    expect(rejected.status).toBe(201);
    expect(rejected.body.data.reviewState).toBe("rejected");
    expect(rejected.body.data.assignment).toMatchObject({
      id: assignmentId,
      status: "in_progress",
      progressPercent: 0,
      completedAt: null,
    });
    expect(rejected.body.data.task.status).toBe("active");

    const v2 = await submitReport(tokens.staffA1, assignmentId, {
      workPerformed: "Resubmitted with supporting details",
    });
    expect(v2.status).toBe(201);
    expect(v2.body.data.version).toBe(2);

    const reviewOld = await reviewReport(
      tokens.supervisorA,
      reportId,
      "approved",
    );
    expect(reviewOld.status).toBe(409);
    expect(reviewOld.body.error.code).toBe("TASK_REPORT_NOT_CURRENT");

    const approved = await reviewReport(
      tokens.supervisorA,
      v2.body.data.id,
      "approved",
    );
    expect(approved.status).toBe(201);
    expect(approved.body.data.reviewState).toBe("approved");
    expect(approved.body.data.assignment).toMatchObject({
      id: assignmentId,
      status: "completed",
      progressPercent: 100,
    });
    expect(approved.body.data.assignment.completedAt).not.toBeNull();
    expect(approved.body.data.task.status).toBe("completed");

    const reviewAgain = await reviewReport(
      tokens.supervisorA,
      v2.body.data.id,
      "approved",
    );
    expect(reviewAgain.status).toBe(409);
    expect(reviewAgain.body.error.code).toBe("TASK_REPORT_ALREADY_REVIEWED");

    const history = await db
      .select()
      .from(taskHistory)
      .where(eq(taskHistory.taskId, task.id));
    expect(
      history.some((entry) => entry.action === "task_report_rejected"),
    ).toBe(true);
    expect(
      history.some((entry) => entry.action === "task_report_approved"),
    ).toBe(true);
    expect(
      history.some((entry) => entry.action === "assignment_completed"),
    ).toBe(true);
    expect(history.filter((entry) => entry.action === "task_completed")).toHaveLength(
      1,
    );
  });

  it("completes a task only when all non-cancelled assignments are approved", async () => {
    const task = await createTaskData(tokens.supervisorA, [
      staffA1.id,
      staffA2.id,
    ]);
    const first = await startAndSubmit(task, 0, tokens.staffA1);

    const firstApproval = await reviewReport(
      tokens.supervisorA,
      first.reportId,
      "approved",
    );
    expect(firstApproval.status).toBe(201);
    expect(firstApproval.body.data.assignment.status).toBe("completed");
    expect(firstApproval.body.data.task.status).toBe("active");

    const second = await startAndSubmit(task, 1, tokens.staffA2);
    const secondApproval = await reviewReport(
      tokens.supervisorA,
      second.reportId,
      "approved",
    );
    expect(secondApproval.status).toBe(201);
    expect(secondApproval.body.data.assignment.status).toBe("completed");
    expect(secondApproval.body.data.task.status).toBe("completed");

    const [taskRow] = await db
      .select()
      .from(tasks)
      .where(eq(tasks.id, task.id));
    expect(taskRow?.status).toBe("completed");
    expect(taskRow?.completedAt).not.toBeNull();
    expect(taskRow?.startedAt).not.toBeNull();
  });

  it("excludes cancelled and reassigned old assignments from group completion", async () => {
    const task = await createTaskData(tokens.supervisorA, [
      staffA1.id,
      staffA2.id,
    ]);
    const first = await startAndSubmit(task, 0, tokens.staffA1);

    const cancelSecond = await request(app)
      .post(`/api/v1/assignments/${task.assignments[1]!.id}/cancel`)
      .set("Authorization", bearer(tokens.supervisorA))
      .send({ reason: "Role removed" });
    expect(cancelSecond.status).toBe(200);

    const approval = await reviewReport(
      tokens.supervisorA,
      first.reportId,
      "approved",
    );
    expect(approval.status).toBe(201);
    expect(approval.body.data.task.status).toBe("completed");

    const reassignTask = await createTaskData(tokens.supervisorA, [
      staffA1.id,
      staffA2.id,
    ]);
    const kept = await startAndSubmit(reassignTask, 0, tokens.staffA1);

    const reassign = await request(app)
      .post(`/api/v1/assignments/${reassignTask.assignments[1]!.id}/reassign`)
      .set("Authorization", bearer(tokens.supervisorA))
      .send({
        employeeId: staffB1.id,
        reason: "Moved to another team member",
      });
    expect(reassign.status).toBe(201);

    const keptApproval = await reviewReport(
      tokens.supervisorA,
      kept.reportId,
      "approved",
    );
    expect(keptApproval.status).toBe(201);
    expect(keptApproval.body.data.task.status).toBe("active");

    const [oldAssignment] = await db
      .select()
      .from(taskAssignments)
      .where(eq(taskAssignments.id, reassignTask.assignments[1]!.id));
    expect(oldAssignment?.status).toBe("cancelled");
  });

  it("serializes concurrent approvals and records a single task completion", async () => {
    const task = await createTaskData(tokens.supervisorA, [
      staffA1.id,
      staffA2.id,
    ]);
    const first = await startAndSubmit(task, 0, tokens.staffA1);
    const second = await startAndSubmit(task, 1, tokens.staffA2);

    const [firstApproval, secondApproval] = await Promise.all([
      reviewReport(tokens.supervisorA, first.reportId, "approved"),
      reviewReport(tokens.supervisorA, second.reportId, "approved"),
    ]);

    expect(firstApproval.status).toBe(201);
    expect(secondApproval.status).toBe(201);

    const assignments = await db
      .select()
      .from(taskAssignments)
      .where(eq(taskAssignments.taskId, task.id));
    expect(assignments.every((assignment) => assignment.status === "completed")).toBe(
      true,
    );

    const [taskRow] = await db
      .select()
      .from(tasks)
      .where(eq(tasks.id, task.id));
    expect(taskRow?.status).toBe("completed");

    const completionEntries = await db
      .select()
      .from(taskHistory)
      .where(eq(taskHistory.taskId, task.id));
    expect(
      completionEntries.filter((entry) => entry.action === "task_completed"),
    ).toHaveLength(1);
  });

  it("enforces reviewer and viewer scopes", async () => {
    const task = await createTaskData(tokens.supervisorA, [staffA1.id]);
    const { assignmentId, reportId } = await startAndSubmit(task);

    const otherSupervisor = await reviewReport(
      tokens.supervisorB,
      reportId,
      "approved",
    );
    expect(otherSupervisor.status).toBe(403);

    const staffReview = await reviewReport(
      tokens.staffA1,
      reportId,
      "approved",
    );
    expect(staffReview.status).toBe(403);

    const unauthReview = await request(app)
      .post(`/api/v1/task-reports/${reportId}/reviews`)
      .send({ decision: "approved" });
    expect(unauthReview.status).toBe(401);

    expect((await listReports(tokens.staffA1, assignmentId)).status).toBe(200);
    expect(
      (await listReports(tokens.supervisorA, assignmentId)).status,
    ).toBe(200);
    expect(
      (await listReports(tokens.superAdmin, assignmentId)).status,
    ).toBe(200);
    expect(
      (await listReports(tokens.supervisorB, assignmentId)).status,
    ).toBe(403);
    expect((await listReports(tokens.staffB1, assignmentId)).status).toBe(403);

    const creatorReject = await reviewReport(
      tokens.supervisorA,
      reportId,
      "rejected",
      "Needs another pass",
    );
    expect(creatorReject.status).toBe(201);

    const resubmitted = await submitReport(tokens.staffA1, assignmentId);
    expect(resubmitted.status).toBe(201);

    const oversightApproval = await reviewReport(
      tokens.superAdmin,
      resubmitted.body.data.id,
      "approved",
    );
    expect(oversightApproval.status).toBe(201);

    const reviews = await request(app)
      .get(`/api/v1/task-reports/${resubmitted.body.data.id}/reviews`)
      .set("Authorization", bearer(tokens.superAdmin));
    expect(reviews.status).toBe(200);
    expect(reviews.body.data).toHaveLength(1);
    expect(reviews.body.data[0].reviewerId).toBe(superAdmin.id);

    const forbiddenReviews = await request(app)
      .get(`/api/v1/task-reports/${resubmitted.body.data.id}/reviews`)
      .set("Authorization", bearer(tokens.staffB1));
    expect(forbiddenReviews.status).toBe(403);
  });

  it("blocks review when the task or assignment was cancelled", async () => {
    const assignmentTask = await createTaskData(tokens.supervisorA, [
      staffA1.id,
    ]);
    const assignmentReport = await startAndSubmit(assignmentTask);
    const cancelAssignment = await request(app)
      .post(`/api/v1/assignments/${assignmentReport.assignmentId}/cancel`)
      .set("Authorization", bearer(tokens.supervisorA))
      .send({ reason: "Cancelled while pending review" });
    expect(cancelAssignment.status).toBe(200);

    const assignmentReview = await reviewReport(
      tokens.supervisorA,
      assignmentReport.reportId,
      "approved",
    );
    expect(assignmentReview.status).toBe(409);
    expect(assignmentReview.body.error.code).toBe("ASSIGNMENT_NOT_ACTIVE");

    const taskWithReport = await createTaskData(tokens.supervisorA, [
      staffA1.id,
    ]);
    const taskReport = await startAndSubmit(taskWithReport);
    const cancelTask = await request(app)
      .post(`/api/v1/tasks/${taskWithReport.id}/cancel`)
      .set("Authorization", bearer(tokens.supervisorA))
      .send({ reason: "Cancelled while pending review" });
    expect(cancelTask.status).toBe(200);

    const taskReview = await reviewReport(
      tokens.supervisorA,
      taskReport.reportId,
      "approved",
    );
    expect(taskReview.status).toBe(409);
    expect(taskReview.body.error.code).toBe("TASK_NOT_ACTIVE");
  });
});

describe("pending task report locks", () => {
  it("blocks execution, progress, manual time, reassignment and new reports until reviewed", async () => {
    const task = await createTaskData(tokens.supervisorA, [staffA1.id]);
    const { assignmentId, reportId } = await startAndSubmit(task);

    const start = await startAssignment(tokens.staffA1, assignmentId);
    expect(start.status).toBe(409);
    expect(start.body.error.code).toBe("REPORT_PENDING_REVIEW");

    for (const action of ["pause", "resume"] as const) {
      const response = await request(app)
        .post(`/api/v1/assignments/${assignmentId}/${action}`)
        .set("Authorization", bearer(tokens.staffA1));
      expect(response.status).toBe(409);
      expect(response.body.error.code).toBe("REPORT_PENDING_REVIEW");
    }

    const progress = await request(app)
      .patch(`/api/v1/assignments/${assignmentId}/progress`)
      .set("Authorization", bearer(tokens.staffA1))
      .send({ progressPercent: 50 });
    expect(progress.status).toBe(409);
    expect(progress.body.error.code).toBe("REPORT_PENDING_REVIEW");

    const now = Date.now();
    const manualEntry = await request(app)
      .post(`/api/v1/assignments/${assignmentId}/time-entries`)
      .set("Authorization", bearer(tokens.staffA1))
      .send({
        startedAt: new Date(now - 2 * HOUR_MS).toISOString(),
        endedAt: new Date(now - HOUR_MS).toISOString(),
      });
    expect(manualEntry.status).toBe(409);
    expect(manualEntry.body.error.code).toBe("REPORT_PENDING_REVIEW");

    const reassign = await request(app)
      .post(`/api/v1/assignments/${assignmentId}/reassign`)
      .set("Authorization", bearer(tokens.supervisorA))
      .send({
        employeeId: staffA2.id,
        reason: "Transfer while report pending",
      });
    expect(reassign.status).toBe(409);
    expect(reassign.body.error.code).toBe("REPORT_PENDING_REVIEW");

    const resubmit = await submitReport(tokens.staffA1, assignmentId);
    expect(resubmit.status).toBe(409);
    expect(resubmit.body.error.code).toBe("REPORT_PENDING_REVIEW");

    const reject = await reviewReport(
      tokens.supervisorA,
      reportId,
      "rejected",
      "Please retry",
    );
    expect(reject.status).toBe(201);

    const resumeAfterReject = await request(app)
      .post(`/api/v1/assignments/${assignmentId}/pause`)
      .set("Authorization", bearer(tokens.staffA1));
    expect(resumeAfterReject.status).toBe(200);
  });

  it("still allows cancellation while a report is pending", async () => {
    const task = await createTaskData(tokens.supervisorA, [staffA1.id]);
    const { assignmentId, reportId } = await startAndSubmit(task);

    const cancel = await request(app)
      .post(`/api/v1/assignments/${assignmentId}/cancel`)
      .set("Authorization", bearer(tokens.supervisorA))
      .send({ reason: "Cancel despite pending report" });
    expect(cancel.status).toBe(200);
    expect(cancel.body.data.status).toBe("cancelled");

    const review = await reviewReport(
      tokens.supervisorA,
      reportId,
      "approved",
    );
    expect(review.status).toBe(409);
    expect(review.body.error.code).toBe("ASSIGNMENT_NOT_ACTIVE");

    const [report] = await db
      .select()
      .from(taskReports)
      .where(eq(taskReports.id, reportId));
    expect(report).toBeDefined();
  });
});
