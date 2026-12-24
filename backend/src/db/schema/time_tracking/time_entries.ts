import { sql } from "drizzle-orm";
import {
  check,
  index,
  pgTable,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { timeEntrySource } from "../enums.js";
import { users } from "../identity/users.js";
import { taskAssignments } from "../task_management/task_assignments.js";

export const timeEntries = pgTable(
  "time_entries",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    assignmentId: uuid("assignment_id")
      .notNull()
      .references(() => taskAssignments.id, { onDelete: "cascade" }),
    employeeId: uuid("employee_id")
      .notNull()
      .references(() => users.id),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull(),
    endedAt: timestamp("ended_at", { withTimezone: true }),
    source: timeEntrySource("source").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    check(
      "time_entries_ended_after_started_check",
      sql`${table.endedAt} IS NULL OR ${table.endedAt} > ${table.startedAt}`,
    ),
    check(
      "time_entries_manual_closed_check",
      sql`${table.source} <> 'manual' OR ${table.endedAt} IS NOT NULL`,
    ),
    index("time_entries_assignment_started_at_idx").on(
      table.assignmentId,
      table.startedAt,
    ),
    index("time_entries_employee_started_at_idx").on(
      table.employeeId,
      table.startedAt,
    ),
    index("time_entries_started_at_idx").on(table.startedAt),
    uniqueIndex("time_entries_open_employee_idx")
      .on(table.employeeId)
      .where(sql`${table.endedAt} IS NULL`),
  ],
);
