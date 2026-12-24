import { sql } from "drizzle-orm";
import {
  bigint,
  check,
  index,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { users } from "../identity/users.js";
import { dailyReportVersions } from "./daily_reports.js";
import { taskReports } from "./task_reports.js";

export const attachments = pgTable(
  "attachments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    uploadedBy: uuid("uploaded_by")
      .notNull()
      .references(() => users.id),
    taskReportId: uuid("task_report_id").references(() => taskReports.id),
    dailyReportVersionId: uuid("daily_report_version_id").references(
      () => dailyReportVersions.id,
    ),
    fileName: varchar("file_name", { length: 255 }).notNull(),
    storageKey: text("storage_key").notNull(),
    mimeType: varchar("mime_type", { length: 100 }).notNull(),
    fileSize: bigint("file_size", { mode: "number" }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    check("attachments_file_size_check", sql`${table.fileSize} > 0`),
    check(
      "attachments_single_target_check",
      sql`NOT (${table.taskReportId} IS NOT NULL AND ${table.dailyReportVersionId} IS NOT NULL)`,
    ),
    uniqueIndex("attachments_storage_key_idx").on(table.storageKey),
    index("attachments_task_report_idx").on(table.taskReportId),
    index("attachments_daily_report_version_idx").on(
      table.dailyReportVersionId,
    ),
    index("attachments_uploaded_by_idx").on(table.uploadedBy),
    index("attachments_created_at_idx").on(table.createdAt),
  ],
);
