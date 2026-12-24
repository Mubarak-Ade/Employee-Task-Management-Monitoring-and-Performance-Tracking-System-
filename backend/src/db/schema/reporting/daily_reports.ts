import { sql } from "drizzle-orm";
import {
  check,
  date,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { dailyReportStatus } from "../enums.js";
import { users } from "../identity/users.js";
import { taskAssignments } from "../task_management/task_assignments.js";

export const dailyReports = pgTable(
  "daily_reports",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    employeeId: uuid("employee_id")
      .notNull()
      .references(() => users.id),
    reportDate: date("report_date", { mode: "string" }).notNull(),
    status: dailyReportStatus("status").notNull().default("draft"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("daily_reports_employee_date_unique_idx").on(
      table.employeeId,
      table.reportDate,
    ),
    index("daily_reports_employee_date_idx").on(
      table.employeeId,
      table.reportDate,
    ),
  ],
);

export const dailyReportVersions = pgTable(
  "daily_report_versions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    dailyReportId: uuid("daily_report_id")
      .notNull()
      .references(() => dailyReports.id, { onDelete: "cascade" }),
    version: integer("version").notNull(),
    accomplishments: text("accomplishments").notNull().default(""),
    challenges: text("challenges"),
    outstandingActivities: text("outstanding_activities"),
    remarks: text("remarks"),
    submittedAt: timestamp("submitted_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    check(
      "daily_report_versions_version_check",
      sql`${table.version} > 0`,
    ),
    uniqueIndex("daily_report_versions_report_version_idx").on(
      table.dailyReportId,
      table.version,
    ),
    uniqueIndex("daily_report_versions_draft_idx")
      .on(table.dailyReportId)
      .where(sql`${table.submittedAt} IS NULL`),
    index("daily_report_versions_report_submitted_at_idx").on(
      table.dailyReportId,
      table.submittedAt,
    ),
  ],
);

export const dailyReportEntries = pgTable(
  "daily_report_entries",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    dailyReportVersionId: uuid("daily_report_version_id")
      .notNull()
      .references(() => dailyReportVersions.id, { onDelete: "cascade" }),
    assignmentId: uuid("assignment_id")
      .notNull()
      .references(() => taskAssignments.id),
    activitySummary: text("activity_summary").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("daily_report_entries_version_assignment_idx").on(
      table.dailyReportVersionId,
      table.assignmentId,
    ),
    index("daily_report_entries_assignment_id_idx").on(table.assignmentId),
  ],
);
