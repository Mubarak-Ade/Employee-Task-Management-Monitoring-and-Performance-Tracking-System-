import { sql } from "drizzle-orm";
import {
  check,
  index,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { reviewDecision } from "../enums.js";
import { users } from "../identity/users.js";
import { dailyReportVersions } from "./daily_reports.js";
import { taskReports } from "./task_reports.js";

export const reportReviews = pgTable(
  "report_reviews",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    taskReportId: uuid("task_report_id").references(() => taskReports.id),
    dailyReportVersionId: uuid("daily_report_version_id").references(
      () => dailyReportVersions.id,
    ),
    reviewerId: uuid("reviewer_id")
      .notNull()
      .references(() => users.id),
    decision: reviewDecision("decision").notNull(),
    feedback: text("feedback"),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    check(
      "report_reviews_target_check",
      sql`(${table.taskReportId} IS NOT NULL AND ${table.dailyReportVersionId} IS NULL) OR (${table.taskReportId} IS NULL AND ${table.dailyReportVersionId} IS NOT NULL)`,
    ),
    uniqueIndex("report_reviews_task_report_idx")
      .on(table.taskReportId)
      .where(sql`${table.taskReportId} IS NOT NULL`),
    uniqueIndex("report_reviews_daily_report_version_idx")
      .on(table.dailyReportVersionId)
      .where(sql`${table.dailyReportVersionId} IS NOT NULL`),
    index("report_reviews_reviewer_reviewed_at_idx").on(
      table.reviewerId,
      table.reviewedAt,
    ),
    index("report_reviews_reviewed_at_idx").on(table.reviewedAt),
  ],
);
