import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { db, pool } from "../../src/db/index.js";
import {
  taskAssignments,
  tasks,
  timeAdjustments,
  timeEntries,
  type departments,
  type users,
} from "../../src/db/schema/index.js";
import { hashPassword } from "../../src/modules/auth/auth.password.js";
import {
  getUniqueViolationConstraint,
  isUniqueViolation,
} from "../../src/shared/utils/postgres-errors.js";
import {
  createTestDepartment,
  createTestUser,
  TEST_PASSWORD,
  truncateOrganizationTables,
} from "../helpers/fixtures.js";

let department: typeof departments.$inferSelect;
let supervisor: typeof users.$inferSelect;
let staff: typeof users.$inferSelect;
let assignment: typeof taskAssignments.$inferSelect;

async function captureError(promise: Promise<unknown>): Promise<unknown> {
  try {
    await promise;
  } catch (err) {
    return err;
  }
  throw new Error("Expected database query to fail");
}

beforeAll(async () => {
  await truncateOrganizationTables();

  department = await createTestDepartment("Operations", "OPS");
  const passwordHash = await hashPassword(TEST_PASSWORD);
  supervisor = await createTestUser({
    email: "schema-supervisor@example.com",
    role: "supervisor",
    departmentId: department.id,
    passwordHash,
  });
  staff = await createTestUser({
    email: "schema-staff@example.com",
    role: "staff",
    departmentId: department.id,
    passwordHash,
  });

  const deadline = new Date(Date.now() + 24 * 60 * 60 * 1000);
  const [task] = await db
    .insert(tasks)
    .values({
      title: "Schema constraint test task",
      description: "Task used to verify time tracking constraints",
      createdBy: supervisor.id,
      priority: "medium",
      responsibilityMode: "individual",
      originalDeadline: deadline,
      currentDeadline: deadline,
    })
    .returning();

  if (!task) {
    throw new Error("Failed to create task for schema test");
  }

  const [createdAssignment] = await db
    .insert(taskAssignments)
    .values({
      taskId: task.id,
      employeeId: staff.id,
      assignedBy: supervisor.id,
      assignmentType: "individual",
    })
    .returning();

  if (!createdAssignment) {
    throw new Error("Failed to create assignment for schema test");
  }

  assignment = createdAssignment;
});

beforeEach(async () => {
  await pool.query(
    "TRUNCATE TABLE time_adjustments, time_entries RESTART IDENTITY CASCADE",
  );
});

afterAll(async () => {
  await truncateOrganizationTables();
  await pool.end();
});

describe("time tracking schema constraints", () => {
  it("defaults assignment progress to zero and rejects values outside 0-100", async () => {
    expect(assignment.progressPercent).toBe(0);

    const overLimit = await captureError(
      db
        .update(taskAssignments)
        .set({ progressPercent: 101 })
        .where(eq(taskAssignments.id, assignment.id)),
    );
    expect(overLimit).toBeInstanceOf(Error);

    const belowZero = await captureError(
      db
        .update(taskAssignments)
        .set({ progressPercent: -1 })
        .where(eq(taskAssignments.id, assignment.id)),
    );
    expect(belowZero).toBeInstanceOf(Error);
  });

  it("enforces valid time entries and a single open timer per employee", async () => {
    const startedAt = new Date("2026-12-18T09:00:00.000Z");
    const endedAt = new Date("2026-12-18T10:00:00.000Z");

    const openManual = await captureError(
      db.insert(timeEntries).values({
        assignmentId: assignment.id,
        employeeId: staff.id,
        startedAt,
        endedAt: null,
        source: "manual",
      }),
    );
    expect(openManual).toBeInstanceOf(Error);

    const invalidEndedAt = await captureError(
      db.insert(timeEntries).values({
        assignmentId: assignment.id,
        employeeId: staff.id,
        startedAt,
        endedAt: startedAt,
        source: "timer",
      }),
    );
    expect(invalidEndedAt).toBeInstanceOf(Error);

    const [openEntry] = await db
      .insert(timeEntries)
      .values({
        assignmentId: assignment.id,
        employeeId: staff.id,
        startedAt,
        endedAt: null,
        source: "timer",
      })
      .returning();
    expect(openEntry?.endedAt).toBeNull();

    const duplicateOpen = await captureError(
      db.insert(timeEntries).values({
        assignmentId: assignment.id,
        employeeId: staff.id,
        startedAt: new Date("2026-12-18T11:00:00.000Z"),
        endedAt: null,
        source: "timer",
      }),
    );
    expect(isUniqueViolation(duplicateOpen)).toBe(true);
    expect(getUniqueViolationConstraint(duplicateOpen)).toBe(
      "time_entries_open_employee_idx",
    );

    const [closedEntry] = await db
      .insert(timeEntries)
      .values({
        assignmentId: assignment.id,
        employeeId: staff.id,
        startedAt,
        endedAt,
        source: "manual",
      })
      .returning();
    expect(closedEntry?.endedAt?.toISOString()).toBe(endedAt.toISOString());
  });

  it("enforces one pending adjustment per time entry and valid new intervals", async () => {
    const startedAt = new Date("2026-12-18T09:00:00.000Z");
    const endedAt = new Date("2026-12-18T10:00:00.000Z");

    const [entry] = await db
      .insert(timeEntries)
      .values({
        assignmentId: assignment.id,
        employeeId: staff.id,
        startedAt,
        endedAt,
        source: "manual",
      })
      .returning();

    if (!entry) {
      throw new Error("Failed to create time entry for adjustment test");
    }

    const invalidNewInterval = await captureError(
      db.insert(timeAdjustments).values({
        timeEntryId: entry.id,
        requestedBy: staff.id,
        previousStartedAt: entry.startedAt,
        previousEndedAt: entry.endedAt,
        newStartedAt: startedAt,
        newEndedAt: startedAt,
        reason: "Invalid zero-length correction",
      }),
    );
    expect(invalidNewInterval).toBeInstanceOf(Error);

    const adjustmentValues = {
      timeEntryId: entry.id,
      requestedBy: staff.id,
      previousStartedAt: entry.startedAt,
      previousEndedAt: entry.endedAt,
      newStartedAt: new Date("2026-12-18T09:15:00.000Z"),
      newEndedAt: new Date("2026-12-18T10:15:00.000Z"),
      reason: "Correct start and end times",
    };

    const [pendingAdjustment] = await db
      .insert(timeAdjustments)
      .values(adjustmentValues)
      .returning();
    expect(pendingAdjustment?.status).toBe("pending");

    const duplicatePending = await captureError(
      db.insert(timeAdjustments).values({
        ...adjustmentValues,
        reason: "Second pending correction",
      }),
    );
    expect(isUniqueViolation(duplicatePending)).toBe(true);
    expect(getUniqueViolationConstraint(duplicatePending)).toBe(
      "time_adjustments_pending_entry_idx",
    );

    await db
      .update(timeAdjustments)
      .set({ status: "rejected" })
      .where(eq(timeAdjustments.id, pendingAdjustment!.id));

    const [nextPending] = await db
      .insert(timeAdjustments)
      .values({
        ...adjustmentValues,
        reason: "Correction after rejection",
      })
      .returning();
    expect(nextPending?.status).toBe("pending");
  });
});
