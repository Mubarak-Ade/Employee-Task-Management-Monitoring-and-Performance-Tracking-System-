import { sql } from "drizzle-orm";
import {
  check,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { users } from "../identity/users.js";
import { taskAssignments } from "../task_management/task_assignments.js";

export const taskReports = pgTable(
  "task_reports",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    assignmentId: uuid("assignment_id")
      .notNull()
      .references(() => taskAssignments.id),
    submittedBy: uuid("submitted_by")
      .notNull()
      .references(() => users.id),
    version: integer("version").notNull(),
    workPerformed: text("work_performed").notNull(),
    challenges: text("challenges"),
    accomplishments: text("accomplishments"),
    remarks: text("remarks"),
    submittedAt: timestamp("submitted_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    check("task_reports_version_check", sql`${table.version} > 0`),
    uniqueIndex("task_reports_assignment_version_idx").on(
      table.assignmentId,
      table.version,
    ),
    index("task_reports_assignment_submitted_at_idx").on(
      table.assignmentId,
      table.submittedAt,
    ),
    index("task_reports_submitted_by_idx").on(table.submittedBy),
    index("task_reports_submitted_at_idx").on(table.submittedAt),
  ],
);
