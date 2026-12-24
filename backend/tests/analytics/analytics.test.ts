import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../../src/app/app.js";
import { db, pool } from "../../src/db/index.js";
import type {
  AssignmentStatus,
  ReviewDecision,
  TaskPriority,
} from "../../src/db/schema/enums.js";
import {
  departments,
  reportReviews,
  taskAssignments,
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

let deptA: typeof departments.$inferSelect;
let deptB: typeof departments.$inferSelect;
let superAdmin: typeof users.$inferSelect;
let supervisorA: typeof users.$inferSelect;
let supervisorB: typeof users.$inferSelect;
let supervisorNoDept: typeof users.$inferSelect;
let staffA1: typeof users.$inferSelect;
let staffA2: typeof users.$inferSelect;
let staffB1: typeof users.$inferSelect;
let inactiveStaffA: typeof users.$inferSelect;

let tokens: {
  superAdmin: string;
  supervisorA: string;
  supervisorB: string;
  supervisorNoDept: string;
  staffA1: string;
  staffA2: string;
  staffB1: string;
};

async function seedAssignment(input: {
  employeeId: string;
  assignedBy: string;
  status: AssignmentStatus;
  priority: TaskPriority;
  deadline: string;
  assignedAt: string;
  completedAt?: string;
}) {
  const deadline = new Date(input.deadline);
  const [task] = await db
    .insert(tasks)
    .values({
      title: `Task ${input.priority} ${input.status}`,
      description: "Analytics fixture task",
      createdBy: input.assignedBy,
      priority: input.priority,
      status: "active",
      responsibilityMode: "individual",
      originalDeadline: deadline,
      currentDeadline: deadline,
    })
    .returning();

  if (!task) {
    throw new Error("Failed to seed task");
  }

  const [assignment] = await db
    .insert(taskAssignments)
    .values({
      taskId: task.id,
      employeeId: input.employeeId,
      assignedBy: input.assignedBy,
      assignmentType: "individual",
      status: input.status,
      progressPercent: input.status === "completed" ? 100 : 0,
      assignedAt: new Date(input.assignedAt),
      completedAt: input.completedAt ? new Date(input.completedAt) : null,
    })
    .returning();

  if (!assignment) {
    throw new Error("Failed to seed assignment");
  }

  return assignment;
}

async function seedTaskReport(input: {
  assignmentId: string;
  submittedBy: string;
  version: number;
  submittedAt: string;
  review?: {
    reviewerId: string;
    decision: ReviewDecision;
    reviewedAt: string;
  };
}) {
  const [report] = await db
    .insert(taskReports)
    .values({
      assignmentId: input.assignmentId,
      submittedBy: input.submittedBy,
      version: input.version,
      workPerformed: "Work performed",
      submittedAt: new Date(input.submittedAt),
    })
    .returning();

  if (!report) {
    throw new Error("Failed to seed task report");
  }

  if (input.review) {
    await db.insert(reportReviews).values({
      taskReportId: report.id,
      reviewerId: input.review.reviewerId,
      decision: input.review.decision,
      reviewedAt: new Date(input.review.reviewedAt),
    });
  }

  return report;
}

async function seedTimeEntry(input: {
  assignmentId: string;
  employeeId: string;
  startedAt: string;
  endedAt?: string;
}) {
  const [entry] = await db
    .insert(timeEntries)
    .values({
      assignmentId: input.assignmentId,
      employeeId: input.employeeId,
      startedAt: new Date(input.startedAt),
      endedAt: input.endedAt ? new Date(input.endedAt) : null,
      source: "timer",
    })
    .returning();

  if (!entry) {
    throw new Error("Failed to seed time entry");
  }

  return entry;
}

const PERIOD_QUERY = "from=2026-01-01&to=2026-01-31";

async function seedFixtures() {
  // Staff A1: completed on time, completed late, overdue in progress,
  // submitted future, cancelled (excluded) and pre-period (excluded).
  const a1CompletedOnTime = await seedAssignment({
    employeeId: staffA1.id,
    assignedBy: supervisorA.id,
    status: "completed",
    priority: "high",
    deadline: "2026-01-20T00:00:00.000Z",
    assignedAt: "2026-01-02T09:00:00.000Z",
    completedAt: "2026-01-18T10:00:00.000Z",
  });
  const a1CompletedLate = await seedAssignment({
    employeeId: staffA1.id,
    assignedBy: supervisorA.id,
    status: "completed",
    priority: "medium",
    deadline: "2026-01-10T00:00:00.000Z",
    assignedAt: "2026-01-03T09:00:00.000Z",
    completedAt: "2026-01-12T10:00:00.000Z",
  });
  const a1OverdueOpen = await seedAssignment({
    employeeId: staffA1.id,
    assignedBy: supervisorA.id,
    status: "in_progress",
    priority: "high",
    deadline: "2026-01-05T00:00:00.000Z",
    assignedAt: "2026-01-04T09:00:00.000Z",
  });
  await seedAssignment({
    employeeId: staffA1.id,
    assignedBy: supervisorA.id,
    status: "submitted",
    priority: "low",
    deadline: "2099-01-01T00:00:00.000Z",
    assignedAt: "2026-01-10T09:00:00.000Z",
  });
  await seedAssignment({
    employeeId: staffA1.id,
    assignedBy: supervisorA.id,
    status: "cancelled",
    priority: "critical",
    deadline: "2026-01-10T00:00:00.000Z",
    assignedAt: "2026-01-11T09:00:00.000Z",
  });
  const a1PrePeriod = await seedAssignment({
    employeeId: staffA1.id,
    assignedBy: supervisorA.id,
    status: "completed",
    priority: "medium",
    deadline: "2025-12-25T00:00:00.000Z",
    assignedAt: "2025-12-20T09:00:00.000Z",
    completedAt: "2025-12-24T10:00:00.000Z",
  });
  await seedAssignment({
    employeeId: staffA1.id,
    assignedBy: supervisorA.id,
    status: "assigned",
    priority: "low",
    deadline: "2099-01-01T00:00:00.000Z",
    assignedAt: "2026-02-01T00:00:00.000Z",
  });

  const a2Paused = await seedAssignment({
    employeeId: staffA2.id,
    assignedBy: supervisorA.id,
    status: "paused",
    priority: "medium",
    deadline: "2099-01-01T00:00:00.000Z",
    assignedAt: "2026-01-15T09:00:00.000Z",
  });

  const b1Completed = await seedAssignment({
    employeeId: staffB1.id,
    assignedBy: supervisorB.id,
    status: "completed",
    priority: "critical",
    deadline: "2026-01-25T00:00:00.000Z",
    assignedAt: "2026-01-16T09:00:00.000Z",
    completedAt: "2026-01-24T10:00:00.000Z",
  });

  // Staff A1 reports: three reviewed in period and one outside period.
  await seedTaskReport({
    assignmentId: a1CompletedOnTime.id,
    submittedBy: staffA1.id,
    version: 1,
    submittedAt: "2026-01-15T09:00:00.000Z",
    review: {
      reviewerId: supervisorA.id,
      decision: "approved",
      reviewedAt: "2026-01-17T09:00:00.000Z",
    },
  });
  await seedTaskReport({
    assignmentId: a1CompletedOnTime.id,
    submittedBy: staffA1.id,
    version: 2,
    submittedAt: "2026-01-16T09:00:00.000Z",
    review: {
      reviewerId: supervisorA.id,
      decision: "rejected",
      reviewedAt: "2026-01-18T09:00:00.000Z",
    },
  });
  await seedTaskReport({
    assignmentId: a1CompletedLate.id,
    submittedBy: staffA1.id,
    version: 1,
    submittedAt: "2026-01-17T09:00:00.000Z",
    review: {
      reviewerId: supervisorA.id,
      decision: "changes_requested",
      reviewedAt: "2026-01-19T09:00:00.000Z",
    },
  });
  await seedTaskReport({
    assignmentId: a1CompletedLate.id,
    submittedBy: staffA1.id,
    version: 2,
    submittedAt: "2025-12-20T09:00:00.000Z",
    review: {
      reviewerId: supervisorA.id,
      decision: "approved",
      reviewedAt: "2025-12-21T09:00:00.000Z",
    },
  });

  await seedTaskReport({
    assignmentId: a2Paused.id,
    submittedBy: staffA2.id,
    version: 1,
    submittedAt: "2026-01-22T09:00:00.000Z",
    review: {
      reviewerId: supervisorA.id,
      decision: "approved",
      reviewedAt: "2026-01-25T09:00:00.000Z",
    },
  });

  await seedTaskReport({
    assignmentId: b1Completed.id,
    submittedBy: staffB1.id,
    version: 1,
    submittedAt: "2026-01-20T09:00:00.000Z",
    review: {
      reviewerId: supervisorB.id,
      decision: "approved",
      reviewedAt: "2026-01-21T09:00:00.000Z",
    },
  });

  // Staff A1 time: 3600 + 1800 completed cohort, 1800 pre-period assignment
  // inside period, 3600 clipped at period start, 172800 open timer clipped at
  // period end. Boundary and pre-period entries are excluded.
  await seedTimeEntry({
    assignmentId: a1CompletedOnTime.id,
    employeeId: staffA1.id,
    startedAt: "2026-01-05T01:00:00.000Z",
    endedAt: "2026-01-05T02:00:00.000Z",
  });
  await seedTimeEntry({
    assignmentId: a1CompletedLate.id,
    employeeId: staffA1.id,
    startedAt: "2026-01-06T01:00:00.000Z",
    endedAt: "2026-01-06T01:30:00.000Z",
  });
  await seedTimeEntry({
    assignmentId: a1PrePeriod.id,
    employeeId: staffA1.id,
    startedAt: "2026-01-07T12:00:00.000Z",
    endedAt: "2026-01-07T12:30:00.000Z",
  });
  await seedTimeEntry({
    assignmentId: a1OverdueOpen.id,
    employeeId: staffA1.id,
    startedAt: "2025-12-31T23:00:00.000Z",
    endedAt: "2026-01-01T01:00:00.000Z",
  });
  await seedTimeEntry({
    assignmentId: a1OverdueOpen.id,
    employeeId: staffA1.id,
    startedAt: "2026-01-30T00:00:00.000Z",
  });
  await seedTimeEntry({
    assignmentId: a1OverdueOpen.id,
    employeeId: staffA1.id,
    startedAt: "2025-12-30T10:00:00.000Z",
    endedAt: "2025-12-30T11:00:00.000Z",
  });
  await seedTimeEntry({
    assignmentId: a1CompletedOnTime.id,
    employeeId: staffA1.id,
    startedAt: "2026-02-01T00:00:00.000Z",
    endedAt: "2026-02-01T02:00:00.000Z",
  });
  await seedTimeEntry({
    assignmentId: a2Paused.id,
    employeeId: staffA2.id,
    startedAt: "2026-01-10T09:00:00.000Z",
    endedAt: "2026-01-10T10:00:00.000Z",
  });
  await seedTimeEntry({
    assignmentId: b1Completed.id,
    employeeId: staffB1.id,
    startedAt: "2026-01-20T10:00:00.000Z",
    endedAt: "2026-01-20T12:00:00.000Z",
  });

  return {
    a1CompletedOnTime,
    a1CompletedLate,
    a1OverdueOpen,
    a2Paused,
    b1Completed,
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
    email: "analytics-superadmin@example.com",
    role: "super_admin",
    departmentId: null,
  });
  supervisorA = await createTestUser({
    passwordHash,
    firstName: "Supervisor",
    lastName: "Alpha",
    email: "analytics-supervisor-a@example.com",
    role: "supervisor",
    departmentId: deptA.id,
  });
  supervisorB = await createTestUser({
    passwordHash,
    firstName: "Supervisor",
    lastName: "Bravo",
    email: "analytics-supervisor-b@example.com",
    role: "supervisor",
    departmentId: deptB.id,
  });
  supervisorNoDept = await createTestUser({
    passwordHash,
    firstName: "Supervisor",
    lastName: "Unassigned",
    email: "analytics-supervisor-none@example.com",
    role: "supervisor",
    departmentId: null,
  });
  staffA1 = await createTestUser({
    passwordHash,
    firstName: "Staff",
    lastName: "Alpha One",
    email: "analytics-staff-a1@example.com",
    role: "staff",
    departmentId: deptA.id,
  });
  staffA2 = await createTestUser({
    passwordHash,
    firstName: "Staff",
    lastName: "Alpha Two",
    email: "analytics-staff-a2@example.com",
    role: "staff",
    departmentId: deptA.id,
  });
  staffB1 = await createTestUser({
    passwordHash,
    firstName: "Staff",
    lastName: "Bravo One",
    email: "analytics-staff-b1@example.com",
    role: "staff",
    departmentId: deptB.id,
  });
  inactiveStaffA = await createTestUser({
    passwordHash,
    firstName: "Inactive",
    lastName: "Staff",
    email: "analytics-inactive-a@example.com",
    role: "staff",
    departmentId: deptA.id,
    isActive: false,
  });

  tokens = {
    superAdmin: (await loginAs(app, superAdmin.email)).accessToken,
    supervisorA: (await loginAs(app, supervisorA.email)).accessToken,
    supervisorB: (await loginAs(app, supervisorB.email)).accessToken,
    supervisorNoDept: (await loginAs(app, supervisorNoDept.email)).accessToken,
    staffA1: (await loginAs(app, staffA1.email)).accessToken,
    staffA2: (await loginAs(app, staffA2.email)).accessToken,
    staffB1: (await loginAs(app, staffB1.email)).accessToken,
  };

  await seedFixtures();
});

afterAll(async () => {
  await truncateOrganizationTables();
  await pool.end();
});

describe("analytics access and validation", () => {
  it("requires authentication", async () => {
    const response = await request(app).get("/api/v1/analytics/overview");
    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe("UNAUTHORIZED");
  });

  it("rejects partial pairs, invalid dates and reversed ranges", async () => {
    const cases = [
      "from=2026-01-01",
      "to=2026-01-01",
      "from=2026-02-30&to=2026-03-01",
      "from=2026-02-01&to=2026-01-01",
    ];

    for (const query of cases) {
      const response = await request(app)
        .get(`/api/v1/analytics/overview?${query}`)
        .set("Authorization", bearer(tokens.staffA1));
      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
      expect(response.body.error.code).toBe("VALIDATION_ERROR");
    }
  });

  it("defaults to the last 30 days when the period is omitted", async () => {
    const response = await request(app)
      .get("/api/v1/analytics/overview")
      .set("Authorization", bearer(tokens.superAdmin));
    expect(response.status).toBe(200);
    const period = response.body.data.period;
    expect(period.timezone).toBe("UTC");
    expect(period.to).toBe(new Date().toISOString().slice(0, 10));
    const fromMs = Date.parse(`${period.from}T00:00:00.000Z`);
    const toMs = Date.parse(`${period.to}T00:00:00.000Z`);
    expect((toMs - fromMs) / (24 * 60 * 60 * 1000)).toBe(29);
  });
});

describe("GET /api/v1/analytics/overview", () => {
  it("returns company-wide metrics for super_admin", async () => {
    const response = await request(app)
      .get(`/api/v1/analytics/overview?${PERIOD_QUERY}`)
      .set("Authorization", bearer(tokens.superAdmin));

    expect(response.status).toBe(200);
    expect(response.body.data.scope).toEqual({
      type: "company",
      departmentId: null,
      employeeId: null,
    });
    expect(response.body.data.period).toEqual({
      from: "2026-01-01",
      to: "2026-01-31",
      timezone: "UTC",
    });
    expect(response.body.data.metrics).toEqual({
      tasksAssigned: 6,
      tasksCompleted: 3,
      tasksInProgress: 3,
      completionRate: 0.5,
      tasksOverdue: 2,
      taskReportsSubmitted: 5,
      reviews: {
        approved: 3,
        rejected: 1,
        changesRequested: 1,
        total: 5,
      },
      approvalRate: 0.6,
      timeLoggedSeconds: 194400,
      averageCompletedDurationSeconds: 6600,
    });
  });

  it("scopes metrics to the supervisor department", async () => {
    const response = await request(app)
      .get(`/api/v1/analytics/overview?${PERIOD_QUERY}`)
      .set("Authorization", bearer(tokens.supervisorA));

    expect(response.status).toBe(200);
    expect(response.body.data.scope).toEqual({
      type: "department",
      departmentId: deptA.id,
      employeeId: null,
    });
    expect(response.body.data.metrics).toEqual({
      tasksAssigned: 5,
      tasksCompleted: 2,
      tasksInProgress: 3,
      completionRate: 0.4,
      tasksOverdue: 2,
      taskReportsSubmitted: 4,
      reviews: {
        approved: 2,
        rejected: 1,
        changesRequested: 1,
        total: 4,
      },
      approvalRate: 0.5,
      timeLoggedSeconds: 187200,
      averageCompletedDurationSeconds: 6300,
    });
  });

  it("scopes staff to their own metrics", async () => {
    const response = await request(app)
      .get(`/api/v1/analytics/overview?${PERIOD_QUERY}`)
      .set("Authorization", bearer(tokens.staffA1));

    expect(response.status).toBe(200);
    expect(response.body.data.scope).toEqual({
      type: "self",
      departmentId: null,
      employeeId: staffA1.id,
    });
    expect(response.body.data.metrics).toEqual({
      tasksAssigned: 4,
      tasksCompleted: 2,
      tasksInProgress: 2,
      completionRate: 0.5,
      tasksOverdue: 2,
      taskReportsSubmitted: 3,
      reviews: {
        approved: 1,
        rejected: 1,
        changesRequested: 1,
        total: 3,
      },
      approvalRate: 0.3333,
      timeLoggedSeconds: 183600,
      averageCompletedDurationSeconds: 6300,
    });
  });

  it("returns empty metrics for a supervisor without a department", async () => {
    const response = await request(app)
      .get(`/api/v1/analytics/overview?${PERIOD_QUERY}`)
      .set("Authorization", bearer(tokens.supervisorNoDept));

    expect(response.status).toBe(200);
    expect(response.body.data.scope).toEqual({
      type: "department",
      departmentId: null,
      employeeId: null,
    });
    expect(response.body.data.metrics).toEqual({
      tasksAssigned: 0,
      tasksCompleted: 0,
      tasksInProgress: 0,
      completionRate: null,
      tasksOverdue: 0,
      taskReportsSubmitted: 0,
      reviews: {
        approved: 0,
        rejected: 0,
        changesRequested: 0,
        total: 0,
      },
      approvalRate: null,
      timeLoggedSeconds: 0,
      averageCompletedDurationSeconds: null,
    });
  });
});

describe("GET /api/v1/analytics/tasks", () => {
  it("returns priority and assignment status breakdowns for the scope", async () => {
    const response = await request(app)
      .get(`/api/v1/analytics/tasks?${PERIOD_QUERY}`)
      .set("Authorization", bearer(tokens.staffA1));

    expect(response.status).toBe(200);
    const data = response.body.data;
    expect(data.metrics.tasksAssigned).toBe(4);
    expect(data.byPriority).toEqual([
      {
        priority: "low",
        tasksAssigned: 1,
        tasksCompleted: 0,
        tasksInProgress: 1,
        tasksOverdue: 0,
        completionRate: 0,
      },
      {
        priority: "medium",
        tasksAssigned: 1,
        tasksCompleted: 1,
        tasksInProgress: 0,
        tasksOverdue: 1,
        completionRate: 1,
      },
      {
        priority: "high",
        tasksAssigned: 2,
        tasksCompleted: 1,
        tasksInProgress: 1,
        tasksOverdue: 1,
        completionRate: 0.5,
      },
      {
        priority: "critical",
        tasksAssigned: 0,
        tasksCompleted: 0,
        tasksInProgress: 0,
        tasksOverdue: 0,
        completionRate: null,
      },
    ]);
    expect(data.byAssignmentStatus).toEqual([
      { status: "assigned", count: 0 },
      { status: "in_progress", count: 1 },
      { status: "paused", count: 0 },
      { status: "submitted", count: 1 },
      { status: "completed", count: 2 },
    ]);
  });

  it("includes all fixed statuses for the company scope", async () => {
    const response = await request(app)
      .get(`/api/v1/analytics/tasks?${PERIOD_QUERY}`)
      .set("Authorization", bearer(tokens.superAdmin));

    expect(response.status).toBe(200);
    expect(response.body.data.byAssignmentStatus).toEqual([
      { status: "assigned", count: 0 },
      { status: "in_progress", count: 1 },
      { status: "paused", count: 1 },
      { status: "submitted", count: 1 },
      { status: "completed", count: 3 },
    ]);
  });
});

describe("GET /api/v1/analytics/employees/:id", () => {
  it("returns employee analytics and department for permitted viewers", async () => {
    const response = await request(app)
      .get(`/api/v1/analytics/employees/${staffA1.id}?${PERIOD_QUERY}`)
      .set("Authorization", bearer(tokens.supervisorA));

    expect(response.status).toBe(200);
    expect(response.body.data.employee).toEqual({
      id: staffA1.id,
      firstName: "Staff",
      lastName: "Alpha One",
      email: staffA1.email,
      role: "staff",
      departmentId: deptA.id,
      isActive: true,
    });
    expect(response.body.data.department).toEqual({
      id: deptA.id,
      name: "Department A",
      code: "DEPA",
    });
    expect(response.body.data.period).toEqual({
      from: "2026-01-01",
      to: "2026-01-31",
      timezone: "UTC",
    });
    expect(response.body.data.metrics.tasksAssigned).toBe(4);
    expect(response.body.data.metrics.timeLoggedSeconds).toBe(183600);
  });

  it("allows staff to view their own analytics", async () => {
    const response = await request(app)
      .get(`/api/v1/analytics/employees/${staffA1.id}?${PERIOD_QUERY}`)
      .set("Authorization", bearer(tokens.staffA1));
    expect(response.status).toBe(200);
    expect(response.body.data.employee.id).toBe(staffA1.id);
  });

  it("forbids out-of-scope and self role violations", async () => {
    const staffViewsPeer = await request(app)
      .get(`/api/v1/analytics/employees/${staffA2.id}?${PERIOD_QUERY}`)
      .set("Authorization", bearer(tokens.staffA1));
    expect(staffViewsPeer.status).toBe(403);
    expect(staffViewsPeer.body.error.code).toBe("FORBIDDEN");

    const supervisorViewsOtherDept = await request(app)
      .get(`/api/v1/analytics/employees/${staffB1.id}?${PERIOD_QUERY}`)
      .set("Authorization", bearer(tokens.supervisorA));
    expect(supervisorViewsOtherDept.status).toBe(403);

    const otherSupervisorViewsStaff = await request(app)
      .get(`/api/v1/analytics/employees/${staffA1.id}?${PERIOD_QUERY}`)
      .set("Authorization", bearer(tokens.supervisorB));
    expect(otherSupervisorViewsStaff.status).toBe(403);
  });

  it("validates ids and returns 404 for missing employees", async () => {
    const invalid = await request(app)
      .get(`/api/v1/analytics/employees/not-a-uuid?${PERIOD_QUERY}`)
      .set("Authorization", bearer(tokens.superAdmin));
    expect(invalid.status).toBe(400);
    expect(invalid.body.error.code).toBe("VALIDATION_ERROR");

    const missing = await request(app)
      .get(
        `/api/v1/analytics/employees/00000000-0000-4000-8000-000000000000?${PERIOD_QUERY}`,
      )
      .set("Authorization", bearer(tokens.superAdmin));
    expect(missing.status).toBe(404);
    expect(missing.body.error.code).toBe("USER_NOT_FOUND");
  });
});

describe("GET /api/v1/analytics/departments/:id", () => {
  it("returns department metrics and a paginated roster for super_admin", async () => {
    const response = await request(app)
      .get(
        `/api/v1/analytics/departments/${deptA.id}?${PERIOD_QUERY}&page=1&limit=1`,
      )
      .set("Authorization", bearer(tokens.superAdmin));

    expect(response.status).toBe(200);
    expect(response.body.data.department).toEqual({
      id: deptA.id,
      name: "Department A",
      code: "DEPA",
      description: null,
      isActive: true,
    });
    expect(response.body.data.metrics).toEqual({
      tasksAssigned: 5,
      tasksCompleted: 2,
      tasksInProgress: 3,
      completionRate: 0.4,
      tasksOverdue: 2,
      taskReportsSubmitted: 4,
      reviews: {
        approved: 2,
        rejected: 1,
        changesRequested: 1,
        total: 4,
      },
      approvalRate: 0.5,
      timeLoggedSeconds: 187200,
      averageCompletedDurationSeconds: 6300,
    });
    expect(response.body.meta.pagination).toEqual({
      page: 1,
      limit: 1,
      total: 4,
      totalPages: 4,
    });
    expect(response.body.data.employees).toHaveLength(1);
    expect(response.body.data.employees[0].employee.id).toBe(supervisorA.id);

    const secondPage = await request(app)
      .get(
        `/api/v1/analytics/departments/${deptA.id}?${PERIOD_QUERY}&page=2&limit=1`,
      )
      .set("Authorization", bearer(tokens.superAdmin));
    expect(secondPage.status).toBe(200);
    expect(secondPage.body.data.employees[0].employee.id).toBe(staffA1.id);
    expect(secondPage.body.data.employees[0].metrics.tasksAssigned).toBe(4);

    const thirdPage = await request(app)
      .get(
        `/api/v1/analytics/departments/${deptA.id}?${PERIOD_QUERY}&page=3&limit=1`,
      )
      .set("Authorization", bearer(tokens.superAdmin));
    expect(thirdPage.status).toBe(200);
    expect(thirdPage.body.data.employees[0].employee.id).toBe(staffA2.id);
    expect(thirdPage.body.data.employees[0].metrics.tasksAssigned).toBe(1);

    const fourthPage = await request(app)
      .get(
        `/api/v1/analytics/departments/${deptA.id}?${PERIOD_QUERY}&page=4&limit=1`,
      )
      .set("Authorization", bearer(tokens.superAdmin));
    expect(fourthPage.status).toBe(200);
    expect(fourthPage.body.data.employees[0].employee.id).toBe(
      inactiveStaffA.id,
    );
    expect(fourthPage.body.data.employees[0].metrics).toEqual({
      tasksAssigned: 0,
      tasksCompleted: 0,
      tasksInProgress: 0,
      completionRate: null,
      tasksOverdue: 0,
      taskReportsSubmitted: 0,
      reviews: {
        approved: 0,
        rejected: 0,
        changesRequested: 0,
        total: 0,
      },
      approvalRate: null,
      timeLoggedSeconds: 0,
      averageCompletedDurationSeconds: null,
    });
  });

  it("allows a supervisor to view only their own department", async () => {
    const own = await request(app)
      .get(`/api/v1/analytics/departments/${deptA.id}?${PERIOD_QUERY}`)
      .set("Authorization", bearer(tokens.supervisorA));
    expect(own.status).toBe(200);
    expect(own.body.meta.pagination).toEqual({
      page: 1,
      limit: 20,
      total: 4,
      totalPages: 1,
    });

    const other = await request(app)
      .get(`/api/v1/analytics/departments/${deptB.id}?${PERIOD_QUERY}`)
      .set("Authorization", bearer(tokens.supervisorA));
    expect(other.status).toBe(403);
    expect(other.body.error.code).toBe("FORBIDDEN");
  });

  it("forbids staff entirely", async () => {
    const response = await request(app)
      .get(`/api/v1/analytics/departments/${deptA.id}?${PERIOD_QUERY}`)
      .set("Authorization", bearer(tokens.staffA1));
    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe("FORBIDDEN");
  });

  it("returns 404 for a missing department and validates pagination", async () => {
    const missing = await request(app)
      .get(
        `/api/v1/analytics/departments/00000000-0000-4000-8000-000000000000?${PERIOD_QUERY}`,
      )
      .set("Authorization", bearer(tokens.superAdmin));
    expect(missing.status).toBe(404);
    expect(missing.body.error.code).toBe("DEPARTMENT_NOT_FOUND");

    const invalidLimit = await request(app)
      .get(
        `/api/v1/analytics/departments/${deptA.id}?${PERIOD_QUERY}&limit=101`,
      )
      .set("Authorization", bearer(tokens.superAdmin));
    expect(invalidLimit.status).toBe(400);
    expect(invalidLimit.body.error.code).toBe("VALIDATION_ERROR");
  });
});
