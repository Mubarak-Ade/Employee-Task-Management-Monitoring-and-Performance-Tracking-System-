import { sql } from "drizzle-orm";
import {
  check,
  index,
  pgTable,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import {
  assignmentStatus,
  assignmentType,
} from "../enums.js";
import { users } from "../identity/users.js";
import { tasks } from "./tasks.js";

export const taskAssignments = pgTable(
  "task_assignments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    taskId: uuid("task_id")
      .notNull()
      .references(() => tasks.id, { onDelete: "cascade" }),
    employeeId: uuid("employee_id")
      .notNull()
      .references(() => users.id),
    assignedBy: uuid("assigned_by")
      .notNull()
      .references(() => users.id),
    responsibilityTitle: varchar("responsibility_title", { length: 200 }),
    responsibilityDescription: text("responsibility_description"),
    assignmentType: assignmentType("assignment_type").notNull(),
    status: assignmentStatus("status").notNull().default("assigned"),
    progressPercent: smallint("progress_percent").notNull().default(0),
    assignedAt: timestamp("assigned_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    startedAt: timestamp("started_at", { withTimezone: true }),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    check(
      "task_assignments_progress_percent_check",
      sql`${table.progressPercent} >= 0 AND ${table.progressPercent} <= 100`,
    ),
    index("task_assignments_employee_status_idx").on(
      table.employeeId,
      table.status,
    ),
    index("task_assignments_task_employee_idx").on(
      table.taskId,
      table.employeeId,
    ),
    index("task_assignments_employee_assigned_at_idx").on(
      table.employeeId,
      table.assignedAt,
    ),
    index("task_assignments_assigned_at_idx").on(table.assignedAt),
    uniqueIndex("task_assignments_active_employee_idx")
      .on(table.taskId, table.employeeId)
      .where(
        sql`${table.status} in ('assigned', 'in_progress', 'paused', 'submitted')`,
      ),
  ],
);
